#!/usr/bin/env bash
# Usage: MYSQL_USER=<admin> MYSQL_PWD=<password> MYSQL_HOST=127.0.0.1 scripts/backup/pitr-drill.sh      (as a normal user; the backups go to ~/souqly-backups
#   unless BACKUP_ROOT is set; sudo only if you run it as root with the socket login)
#   Point-in-time recovery drill (see pitr-drill.md), every step timed. Needs GTID mode and the binary log on
#   (scripts/backup/enable-binlog-gtid.sh). Steps: full backup -> normal activity (orders) -> deliberate mistake
#   (UPDATE shopdb.products SET price = 0 WHERE store_id = 7) -> find the bad transaction with mysqlbinlog ->
#   restore the backup of products/orders into a scratch database -> replay the binary logs, skipping the bad
#   transaction -> copy the fixed prices back -> verify prices are back AND the orders made after the backup exist.
#   Options: STORE=7 (store hit by the mistake), KEEP_SCRATCH=1 keeps the scratch database, KEEP_ORDERS=1 keeps the
#   drill orders, EVIDENCE_DIR (docs/evidence/final/t07). The scratch database is shopdb_pitr.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

STORE="${STORE:-7}"
EVIDENCE_DIR="${EVIDENCE_DIR:-$REPO_ROOT/docs/evidence/final/t07}"
mkdir -p "$EVIDENCE_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
EV="$EVIDENCE_DIR/pitr-drill-$STAMP.txt"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
declare -a STEP_NAMES STEP_SECS
step_start() { STEP_T0="$(now)"; STEP_NAME="$1"; echo; echo "=== $1"; }
step_end()   { local s; s="$(elapsed "$STEP_T0")"; STEP_NAMES+=("$STEP_NAME"); STEP_SECS+=("$s"); echo "--- step time: ${s} s"; }
checksum() { my1 "SELECT CONCAT('products=', COUNT(*), ' sum_price=', COALESCE(SUM(price),0), ' zero_price=', SUM(price = 0), ' crc=', COALESCE(SUM(CRC32(CONCAT(id, ':', price))),0)) FROM shopdb.products WHERE store_id = $STORE"; }

main() {
  machine_header "Point-in-time recovery drill" "scripts/backup/pitr-drill.sh (STORE=$STORE)"
  [ "$(my1 'SELECT @@gtid_mode')" = "ON" ] || { echo "error: gtid_mode is not ON"; exit 1; }
  local drill_t0; drill_t0="$(now)"

  step_start "1. full backup (shopdb + souqly_app)"
  bash "$LIB_DIR/full-backup.sh"
  BK="$(ls -1t "$BACKUP_ROOT"/full/full-*.sql.gz | head -1)"
  INFO="${BK%.sql.gz}.info"
  BK_FILE="$(grep -oE "(SOURCE|MASTER)_LOG_FILE='[^']+'" "$INFO" | cut -d"'" -f2)"
  BK_POS="$(grep -oE "(SOURCE|MASTER)_LOG_POS=[0-9]+" "$INFO" | cut -d= -f2)"
  echo "backup: $BK ($(du -h "$BK" | cut -f1)); binlog position at backup: $BK_FILE:$BK_POS"
  step_end

  step_start "2. normal activity after the backup: 5 new orders"
  RUN="$(date +%m%d%H%M%S)"
  my -e "INSERT INTO shopdb.orders (tenant_id, store_id, customer_id, order_number, status, channel, currency, subtotal, shipping_fee, discount, total, item_count, shipping_city, shipping_country, created_at, updated_at)
         SELECT tenant_id, store_id, customer_id, CONCAT('D$RUN', '-', id), status, channel, currency, subtotal, shipping_fee, discount, total, item_count, shipping_city, shipping_country, NOW(), NOW()
         FROM shopdb.orders WHERE store_id = 3 ORDER BY id LIMIT 5"
  echo "orders created after the backup: $(my1 "SELECT COUNT(*) FROM shopdb.orders WHERE order_number LIKE 'D$RUN-%'")"
  step_end

  step_start "3. state before the mistake (store $STORE products)"
  BEFORE="$(checksum)"; echo "$BEFORE"
  step_end

  step_start "4. the mistake: UPDATE shopdb.products SET price = 0 WHERE store_id = $STORE"
  MISTAKE_AT="$(date '+%Y-%m-%d %H:%M:%S')"
  my -e "UPDATE shopdb.products SET price = 0 WHERE store_id = $STORE"
  echo "mistake executed at $MISTAKE_AT"
  # a legitimate order made after the mistake: it must survive too
  my -e "INSERT INTO shopdb.orders (tenant_id, store_id, customer_id, order_number, status, channel, currency, subtotal, shipping_fee, discount, total, item_count, shipping_city, shipping_country, created_at, updated_at)
         SELECT tenant_id, store_id, customer_id, CONCAT('D$RUN', '-LATE'), status, channel, currency, subtotal, shipping_fee, discount, total, item_count, shipping_city, shipping_country, NOW(), NOW()
         FROM shopdb.orders WHERE store_id = 3 ORDER BY id LIMIT 1"
  echo "order made after the mistake: D$RUN-LATE"
  step_end

  step_start "5. show the damage"
  AFTER_MISTAKE="$(checksum)"; echo "$AFTER_MISTAKE"
  my -t -e "SELECT id, sku, title, price FROM shopdb.products WHERE store_id = $STORE ORDER BY id LIMIT 5"
  step_end

  step_start "6. archive the binary logs and find the bad transaction with mysqlbinlog"
  bash "$LIB_DIR/binlog-archive.sh"
  mapfile -t LOGS < <(ls -1 "$BACKUP_ROOT"/binlog/binlog.* | sort | awk -v f="$BK_FILE" -F/ '$NF >= f')
  echo "binary logs to read: ${LOGS[*]##*/}"
  mysqlbinlog --base64-output=DECODE-ROWS -vv --start-position="$BK_POS" "${LOGS[@]}" > "$WORK/decoded.txt"
  # one line per transaction: log position of its GTID event, the GTID, and the number of changed rows per statement type and table
  awk '
    /^# at / { at=$3 }
    /^SET @@SESSION.GTID_NEXT=/ { g=$3; gsub(/\x27|\/\*!\*\/;/, "", g); cur=g; pos[cur]=at }
    /^### (UPDATE|INSERT INTO|DELETE FROM) / { t=$0; sub(/^### /, "", t); n[cur "\t" t]++ }
    END { for (k in n) { split(k, a, "\t"); print pos[a[1]] "\t" k "\t" n[k] } }' "$WORK/decoded.txt" | sort -n > "$WORK/txns.tsv"
  echo "transactions after the backup (position, GTID, statement, rows):"; cat "$WORK/txns.tsv"
  BAD_LINE="$(grep -P "\tUPDATE \`shopdb\`\.\`products\`\t" "$WORK/txns.tsv" | sort -t"$(printf "\t")" -k4 -n | tail -1)"
  BAD_POS="$(echo "$BAD_LINE" | cut -f1)"; BAD_GTID="$(echo "$BAD_LINE" | cut -f2)"
  [ -n "$BAD_GTID" ] || { echo "error: bad transaction not found"; exit 1; }
  echo
  echo "BAD TRANSACTION: GTID=$BAD_GTID  start position=$BAD_POS  ($(echo "$BAD_LINE" | cut -f4) rows updated in products)"
  echo "first lines of the bad transaction:"
  awk -v g="$BAD_GTID" '$0 ~ "GTID_NEXT=.*" g { p=1 } p { print; if (++c > 14) exit }' "$WORK/decoded.txt"
  step_end

  step_start "7. restore the backup of products and orders into scratch database shopdb_pitr"
  my -e "DROP DATABASE IF EXISTS shopdb_pitr; CREATE DATABASE shopdb_pitr"
  {
    echo "SET FOREIGN_KEY_CHECKS=0; SET UNIQUE_CHECKS=0; SET sql_log_bin=0; USE shopdb_pitr;"
    zcat "$BK" | awk '
      /^-- Current Database: `/ { db=($0 ~ /`shopdb`/); next }
      db && /^-- Table structure for table `/ { t=$0; sub(/^-- Table structure for table `/, "", t); sub(/`$/, "", t); on=(t=="products" || t=="orders") }
      db && /^-- Dumping routines for database/ { on=0 }
      db && on { print }'
  } | my
  # the scratch copy holds only two tables: drop the foreign keys, otherwise the replay fails on missing parent tables
  my -N -e "SELECT CONCAT('ALTER TABLE shopdb_pitr.', table_name, ' DROP FOREIGN KEY ', constraint_name) FROM information_schema.table_constraints WHERE constraint_schema = 'shopdb_pitr' AND constraint_type = 'FOREIGN KEY'" | while read -r stmt; do my -e "$stmt"; done
  echo "restored rows: products=$(my1 'SELECT COUNT(*) FROM shopdb_pitr.products') orders=$(my1 'SELECT COUNT(*) FROM shopdb_pitr.orders')"
  step_end

  step_start "8. replay the binary logs on the scratch copy, skipping the bad transaction (--exclude-gtids=$BAD_GTID)"
  mysqlbinlog --start-position="$BK_POS" --exclude-gtids="$BAD_GTID" --skip-gtids --rewrite-db='shopdb->shopdb_pitr' \
    --database=shopdb_pitr --disable-log-bin "${LOGS[@]}" | my shopdb_pitr
  echo "(alternative: --stop-position=$BAD_POS on the log that holds the bad transaction replays only up to just before it)"
  step_end

  step_start "9. verify the scratch copy"
  SCRATCH="$(my1 "SELECT CONCAT('products=', COUNT(*), ' sum_price=', COALESCE(SUM(price),0), ' zero_price=', SUM(price = 0), ' crc=', COALESCE(SUM(CRC32(CONCAT(id, ':', price))),0)) FROM shopdb_pitr.products WHERE store_id = $STORE")"
  echo "before the mistake: $BEFORE"; echo "scratch copy:       $SCRATCH"
  [ "$BEFORE" = "$SCRATCH" ] && echo "RESULT scratch copy equals the state before the mistake: YES" || { echo "RESULT scratch copy equals the state before the mistake: NO"; exit 1; }
  echo "drill orders replayed into the scratch copy: $(my1 "SELECT COUNT(*) FROM shopdb_pitr.orders WHERE order_number LIKE 'D$RUN-%'") (5 before the mistake + 1 after it)"
  step_end

  step_start "10. copy the fixed prices back (only price, only store $STORE, only rows that differ)"
  my -e "UPDATE shopdb.products p JOIN shopdb_pitr.products s ON s.id = p.id SET p.price = s.price WHERE p.store_id = $STORE AND p.price <> s.price; SELECT ROW_COUNT() AS rows_fixed"
  step_end

  step_start "11. prove it: prices are back and the orders made after the backup still exist"
  FIXED="$(checksum)"
  echo "before the mistake: $BEFORE"; echo "after the fix:      $FIXED"
  [ "$BEFORE" = "$FIXED" ] && echo "RESULT prices restored exactly: YES" || echo "RESULT prices restored exactly: NO"
  ORD="$(my1 "SELECT COUNT(*) FROM shopdb.orders WHERE order_number LIKE 'D$RUN-%'")"
  echo "orders made after the backup still in shopdb.orders: $ORD of 6 (5 before the mistake, 1 after it)"
  my -t -e "SELECT order_number, store_id, status, total, created_at FROM shopdb.orders WHERE order_number LIKE 'D$RUN-%' ORDER BY id"
  step_end

  local total; total="$(elapsed "$drill_t0")"
  echo
  echo "================ TIMINGS ================"
  local i; for i in "${!STEP_NAMES[@]}"; do printf '%8s s  %s\n' "${STEP_SECS[$i]}" "${STEP_NAMES[$i]}"; done
  printf '%8s s  TOTAL\n' "$total"
  local rto; rto="$(awk -v a="${STEP_SECS[6]}" -v b="${STEP_SECS[7]}" -v c="${STEP_SECS[9]}" 'BEGIN { printf "%.1f", a + b + c }')"
  echo "RTO of this drill (restore 7 + replay 8 + copy back 10) = ${rto} s; RPO = 0 transactions lost (every committed transaction is in the binary log, sync_binlog=1)"

  if [ "${KEEP_ORDERS:-0}" != "1" ]; then
    my -e "DELETE FROM shopdb.orders WHERE order_number LIKE 'D$RUN-%'"
    echo "cleanup: drill orders deleted"
  fi
  [ "${KEEP_SCRATCH:-0}" = "1" ] || { my -e "DROP DATABASE shopdb_pitr"; echo "cleanup: shopdb_pitr dropped"; }
  echo "evidence: ${EV#$REPO_ROOT/}"
}

main 2>&1 | scrub | tee "$EV"
rc="${PIPESTATUS[0]}"
fix_owner "$EV"
exit "$rc"

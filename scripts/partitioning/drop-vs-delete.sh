#!/usr/bin/env bash
# Usage: MYSQL_PWD=<password> scripts/partitioning/drop-vs-delete.sh
#   T06: removing one month of `events`, DELETE on a table without partitions vs ALTER TABLE ... DROP PARTITION.
#   Works on a scratch database (t06_scratch) filled with the same three months (2026-01 .. 2026-03, about 4.3M rows)
#   copied from shopdb.events (production data is only read, never changed). The scratch database is dropped at the end.
#   Needs migration 007 applied to shopdb (the copy reads PARTITION (p202601, p202602, p202603)).
#   Evidence: docs/evidence/final/t06/drop-vs-delete-<UTC time>.txt
set -euo pipefail

: "${MYSQL_PWD:?set MYSQL_PWD for the database account}"
export MYSQL_PWD
MYSQL_USER="${MYSQL_USER:-db102}"
MYSQL_HOST="${MYSQL_HOST:-127.0.0.1}"
MYSQL_PORT="${MYSQL_PORT:-3306}"
SCRATCH="t06_scratch"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUT_DIR="docs/evidence/final/t06"
mkdir -p "$ROOT/$OUT_DIR"
EV="$OUT_DIR/drop-vs-delete-$(date -u +%Y%m%dT%H%M%SZ).txt"

my() { mysql --protocol=TCP -h "$MYSQL_HOST" -P "$MYSQL_PORT" -u "$MYSQL_USER" "$@"; }
now() { date +%s.%N; }
secs() { awk -v a="$1" -v b="$2" 'BEGIN { printf "%.3f", b - a }'; }
cleanup() { my -e "DROP DATABASE IF EXISTS $SCRATCH" >/dev/null 2>&1 || true; }
trap cleanup EXIT

main() {
  local t0 t1 del_s drop_s
  echo "T06: DELETE of one month vs DROP PARTITION (scratch copy of 2026-01 .. 2026-03)"
  echo "command: MYSQL_PWD=*** scripts/partitioning/drop-vs-delete.sh"
  echo "date: $(date -u +%FT%TZ)"
  echo "machine: $(lscpu | sed -n 's/^Model name: *//p'), $(nproc) logical CPUs, $(free -g | awk '/Mem:/{print $2}') GB RAM visible to WSL"
  my -N -B -e "SELECT CONCAT('mysql: ', VERSION(), ', innodb_buffer_pool_size=', ROUND(@@innodb_buffer_pool_size/1073741824, 1), ' GB')"
  echo

  cleanup
  my -e "CREATE DATABASE $SCRATCH"
  # same structure as shopdb.events before migration 007: PRIMARY KEY (id) and the three indexes of migration 004
  my "$SCRATCH" -e "CREATE TABLE events_flat (
    id bigint unsigned NOT NULL AUTO_INCREMENT,
    tenant_id int unsigned NOT NULL,
    store_id int unsigned NOT NULL,
    customer_id bigint unsigned DEFAULT NULL,
    session_id char(32) NOT NULL,
    event_type enum('page_view','product_view','search','add_to_cart','remove_from_cart','checkout_started','order_placed') NOT NULL,
    product_id bigint unsigned DEFAULT NULL,
    order_id bigint unsigned DEFAULT NULL,
    device enum('desktop','mobile','tablet','app') NOT NULL,
    country_code char(2) NOT NULL,
    properties json DEFAULT NULL,
    occurred_at datetime(3) NOT NULL,
    PRIMARY KEY (id),
    KEY ix_events_session (session_id, occurred_at),
    KEY ix_events_store_time (store_id, occurred_at, event_type),
    KEY ix_events_product (product_id, event_type, session_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci"
  my "$SCRATCH" -e "CREATE TABLE events_part LIKE events_flat"
  # the partitioned copy gets exactly migration 007 (only the database and the table name are changed)
  sed -e "s/^USE shopdb;/USE $SCRATCH;/" -e 's/^ALTER TABLE events$/ALTER TABLE events_part/' \
    "$ROOT/db/migrations/007_partition_events.sql" | my

  echo "== loading the three months into both tables (read from shopdb.events)"
  t0="$(now)"
  my -e "INSERT INTO $SCRATCH.events_flat SELECT * FROM shopdb.events PARTITION (p202601, p202602, p202603)"
  my -e "INSERT INTO $SCRATCH.events_part SELECT * FROM shopdb.events PARTITION (p202601, p202602, p202603)"
  t1="$(now)"
  echo "load seconds (both tables): $(secs "$t0" "$t1")"
  echo
  echo "== rows per month before"
  my -t -e "SELECT 'events_flat' AS tbl, DATE_FORMAT(occurred_at,'%Y-%m') AS ym, COUNT(*) AS n FROM $SCRATCH.events_flat GROUP BY ym UNION ALL SELECT 'events_part', DATE_FORMAT(occurred_at,'%Y-%m'), COUNT(*) FROM $SCRATCH.events_part GROUP BY 2 ORDER BY 1, 2"
  echo
  echo "== plan of the DELETE on the table without partitions (no index starts with occurred_at)"
  my -t -e "EXPLAIN DELETE FROM $SCRATCH.events_flat WHERE occurred_at >= '2026-01-01' AND occurred_at < '2026-02-01'"
  echo
  echo "== A) DELETE one month (2026-01)"
  t0="$(now)"
  my -t -e "DELETE FROM $SCRATCH.events_flat WHERE occurred_at >= '2026-01-01' AND occurred_at < '2026-02-01'; SELECT ROW_COUNT() AS deleted_rows"
  t1="$(now)"
  del_s="$(secs "$t0" "$t1")"
  echo "DELETE seconds: $del_s"
  echo
  echo "== B) DROP PARTITION p202601 (the same month)"
  t0="$(now)"
  my -e "ALTER TABLE $SCRATCH.events_part DROP PARTITION p202601"
  t1="$(now)"
  drop_s="$(secs "$t0" "$t1")"
  echo "DROP PARTITION seconds: $drop_s"
  echo
  echo "== rows per month after (must be identical)"
  my -t -e "SELECT 'events_flat' AS tbl, DATE_FORMAT(occurred_at,'%Y-%m') AS ym, COUNT(*) AS n FROM $SCRATCH.events_flat GROUP BY ym UNION ALL SELECT 'events_part', DATE_FORMAT(occurred_at,'%Y-%m'), COUNT(*) FROM $SCRATCH.events_part GROUP BY 2 ORDER BY 1, 2"
  my -t -e "SELECT (SELECT COUNT(*) FROM $SCRATCH.events_flat) AS flat_rows, (SELECT COUNT(*) FROM $SCRATCH.events_part) AS part_rows, (SELECT COUNT(*) FROM $SCRATCH.events_flat) = (SELECT COUNT(*) FROM $SCRATCH.events_part) AS identical"
  echo
  echo "================ SUMMARY ================"
  echo "DELETE            : $del_s s"
  echo "DROP PARTITION    : $drop_s s"
  awk -v a="$del_s" -v b="$drop_s" 'BEGIN { if (b > 0) printf "DROP PARTITION is %.0fx faster on this copy.\n", a / b }'
  echo "(on the full 30.8M-row table the DELETE also has to scan the whole index, so the gap is larger)"
  echo
  echo "evidence: $EV"
}

cd "$ROOT"
main 2>&1 | tee "$EV"
exit "${PIPESTATUS[0]}"

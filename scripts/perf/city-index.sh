#!/usr/bin/env bash
# Usage: MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/perf/city-index.sh [label]
#   T02 round 2: the query order_search_by_city
#     SELECT id, order_number, total, created_at FROM orders
#     WHERE store_id = ? AND shipping_city = ? ORDER BY created_at DESC LIMIT 50
#   is measured before and after db/migrations/008_orders_city.sql, which this script applies in between:
#   EXPLAIN ANALYZE (1 warm-up + RUNS=3, median) for the most frequent and the rarest city of the store,
#   rows examined, build time, index size, write cost of a rolled-back 20,000-row INSERT into orders,
#   redundant-index check. Needs migration 004 applied and 008 not applied yet
#   (to repeat the measurement run db/migrations/008_orders_city_down.sql first, or set REVERT=1 to undo it at the end).
#   Settings: STORE (default 1, the largest store), ROWS (20000), RUNS (3), REVERT (0), ROW_COUNTS=estimate.
#   Evidence: docs/evidence/final/t02/<label>-city-<UTC time>.txt   (label default: round2)
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

LABEL="${1:-round2}"
STORE="${STORE:-1}"
ROWS="${ROWS:-20000}"
RUNS="${RUNS:-3}"
INDEX="ix_orders_store_city_time"
MIG_DIR="$REPO_ROOT/db/migrations"
EV="$(evidence_file t02 "$LABEL" city)"
LAST_MED="NA"

OR_COLS="tenant_id, store_id, customer_id, order_number, status, channel, currency, subtotal, shipping_fee, discount, total, item_count, shipping_city, shipping_country, created_at, updated_at"

has_index() { q1 "SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics WHERE table_schema = '$MYSQL_DB' AND table_name = 'orders' AND index_name = '$1'"; }

city_query() { # city -> the workload query with literal values
  local c
  c="$(printf '%s' "$1" | sed "s/'/''/g")"
  echo "SELECT id, order_number, total, created_at FROM orders WHERE store_id = $STORE AND shipping_city = '$c' ORDER BY created_at DESC LIMIT 50"
}

# EXPLAIN ANALYZE of the query: 1 warm-up + RUNS runs, median of the top-node time. Sets LAST_MED.
measure_plan() { # title city
  local qry out t r rows times=()
  qry="$(city_query "$2")"
  echo "-- $1: city '$2'"
  sql -r -N -B "$MYSQL_DB" -e "EXPLAIN ANALYZE $qry" > /dev/null
  for r in $(seq 1 "$RUNS"); do
    out="$(sql -r -N -B "$MYSQL_DB" -e "EXPLAIN ANALYZE $qry")"
    t="$(printf '%s\n' "$out" | grep -o 'actual time=[0-9.e+-]*\.\.[0-9.e+-]*' | head -1 | sed 's/.*\.\.//' || true)"
    echo "   run $r: ${t:-NA} ms"
    times+=("${t:-NA}")
  done
  echo "   plan (last run):"
  printf '%s\n' "$out" | cut -c1-230 | sed 's/^/   /'
  rows="$(sql -N -B "$MYSQL_DB" -e "$qry; SELECT CONCAT('examined=', ROWS_EXAMINED, ' sent=', ROWS_SENT) FROM performance_schema.events_statements_history WHERE THREAD_ID = PS_CURRENT_THREAD_ID() AND SQL_TEXT LIKE 'SELECT id, order_number, total, created_at FROM orders WHERE store_id%' ORDER BY EVENT_ID DESC LIMIT 1" | tail -1)"
  echo "   rows (real run, performance_schema): ${rows:-n/a}"
  LAST_MED="$(median "${times[@]}")"
  echo "median_ms[$1 / $2]: $LAST_MED   (runs: ${times[*]})"
  echo
}

# 20,000-row INSERT ... SELECT into orders inside a transaction that is rolled back. Sets LAST_MED.
write_cost() { # title
  local lo stmt ins r times=()
  lo="$(q1 "SELECT MIN(id) + 100000 FROM orders")"
  stmt="INSERT INTO orders ($OR_COLS) SELECT tenant_id, store_id, customer_id, CONCAT('R2', id), status, channel, currency, subtotal, shipping_fee, discount, total, item_count, shipping_city, shipping_country, created_at, updated_at FROM orders WHERE id BETWEEN $lo AND $((lo + ROWS - 1))"
  echo "-- $1: source rows orders id $lo..$((lo + ROWS - 1))"
  for r in $(seq 0 "$RUNS"); do
    ins="$(sql -N -B "$MYSQL_DB" -e "START TRANSACTION; SET @t0 = NOW(6); $stmt; SET @t1 = NOW(6); ROLLBACK; SELECT ROUND(TIMESTAMPDIFF(MICROSECOND, @t0, @t1) / 1000)")"
    if [ "$r" -eq 0 ]; then echo "   warm-up (not counted): $ins ms"; else echo "   run $r: $ins ms"; times+=("$ins"); fi
  done
  LAST_MED="$(median "${times[@]}")"
  echo "median_insert_ms[$1]: $LAST_MED   (runs: ${times[*]})"
  echo
}

ratio() { awk -v a="$1" -v b="$2" 'BEGIN { if (a ~ /^[0-9.]+$/ && b ~ /^[0-9.]+$/ && b > 0) printf "%.1fx", a / b; else print "NA" }'; }

main() {
  local city_top city_rare n_top n_rare t0 t1 build size
  local b_top b_rare a_top a_rare w_before w_after

  machine_header "T02 round 2: order_search_by_city, before and after 008_orders_city ($LABEL)" \
    "$(shown_command scripts/perf/city-index.sh "$LABEL" "(STORE=$STORE ROWS=$ROWS RUNS=$RUNS)")"

  if [ "$(has_index ix_orders_store_time)" -lt 1 ]; then
    echo "error: migration 004 is not applied (ix_orders_store_time is missing); apply db/migrations/004_indexes.sql first" >&2
    exit 2
  fi
  if [ "$(has_index "$INDEX")" -ge 1 ]; then
    echo "error: $INDEX already exists; run db/migrations/008_orders_city_down.sql first to repeat the measurement" >&2
    exit 2
  fi

  city_top="$(q1 "SELECT shipping_city FROM orders WHERE store_id = $STORE AND shipping_city IS NOT NULL GROUP BY shipping_city ORDER BY COUNT(*) DESC, shipping_city LIMIT 1")"
  city_rare="$(q1 "SELECT shipping_city FROM orders WHERE store_id = $STORE AND shipping_city IS NOT NULL GROUP BY shipping_city ORDER BY COUNT(*) ASC, shipping_city LIMIT 1")"
  n_top="$(q1 "SELECT COUNT(*) FROM orders WHERE store_id = $STORE AND shipping_city = '$(printf '%s' "$city_top" | sed "s/'/''/g")'")"
  n_rare="$(q1 "SELECT COUNT(*) FROM orders WHERE store_id = $STORE AND shipping_city = '$(printf '%s' "$city_rare" | sed "s/'/''/g")'")"
  echo "store $STORE: orders $(q1 "SELECT COUNT(*) FROM orders WHERE store_id = $STORE"), most frequent city '$city_top' ($n_top orders), rarest city '$city_rare' ($n_rare orders)"
  echo
  echo "indexes on orders now:"
  sql -t "$MYSQL_DB" -e "SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns_ FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'orders' GROUP BY index_name ORDER BY index_name"
  echo

  echo "===== BEFORE (migration 004 only) ====="
  measure_plan before "$city_top";  b_top="$LAST_MED"
  measure_plan before "$city_rare"; b_rare="$LAST_MED"
  write_cost before;                w_before="$LAST_MED"

  echo "===== APPLY db/migrations/008_orders_city.sql ====="
  t0="$(date +%s.%N)"
  sql < "$MIG_DIR/008_orders_city.sql"
  t1="$(date +%s.%N)"
  build="$(awk -v a="$t0" -v b="$t1" 'BEGIN { printf "%.1f", b - a }')"
  size="$(q1 "SELECT ROUND(stat_value * @@innodb_page_size / 1048576, 1) FROM mysql.innodb_index_stats WHERE database_name = '$MYSQL_DB' AND table_name = 'orders' AND index_name = '$INDEX' AND stat_name = 'size'")"
  echo "build_time_s: $build"
  echo "index_size_mb[$INDEX]: ${size:-NA}"
  echo "foreign key index check (fk_orders_store must still exist or another index must start with store_id): fk_orders_store=$(has_index fk_orders_store) ix_orders_store_time=$(has_index ix_orders_store_time)"
  echo

  echo "===== AFTER ====="
  measure_plan after "$city_top";  a_top="$LAST_MED"
  measure_plan after "$city_rare"; a_rare="$LAST_MED"
  write_cost after;                w_after="$LAST_MED"

  echo "redundant indexes on orders (sys.schema_redundant_indexes):"
  sql -t "$MYSQL_DB" -e "SELECT table_name, redundant_index_name, dominant_index_name FROM sys.schema_redundant_indexes WHERE table_schema = DATABASE() AND table_name = 'orders'"
  echo "check: leftover test rows (must be 0): $(q1 "SELECT COUNT(*) FROM orders WHERE order_number LIKE 'R2%'")"
  echo

  echo "===== SUMMARY ====="
  echo "query order_search_by_city, store $STORE"
  echo "  city '$city_top' ($n_top orders): $b_top ms -> $a_top ms ($(ratio "$b_top" "$a_top") faster)"
  echo "  city '$city_rare' ($n_rare orders): $b_rare ms -> $a_rare ms ($(ratio "$b_rare" "$a_rare") faster)"
  echo "  index $INDEX (store_id, shipping_city, created_at): build ${build} s, size ${size:-NA} MB"
  echo "  write cost, $ROWS rows into orders: $w_before ms -> $w_after ms"

  if [ "${REVERT:-0}" = "1" ]; then
    sql < "$MIG_DIR/008_orders_city_down.sql"
    echo "REVERT=1: 008 undone (index dropped)"
  else
    echo "index left applied; undo with: mysql -u <admin> -p < db/migrations/008_orders_city_down.sql"
  fi
  echo "evidence: ${EV#"$REPO_ROOT"/}"
}

main 2>&1 | tee "$EV"
exit "${PIPESTATUS[0]}"

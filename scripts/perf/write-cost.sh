#!/usr/bin/env bash
# Usage: MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/perf/write-cost.sh <t01|t02> [label]
#   Write cost of the current indexes: INSERT ... SELECT of ROWS=20000 rows into events and into orders inside a
#   transaction that is rolled back (nothing is kept), 1 warm-up run + RUNS=3 measured runs, median of the insert time.
#   (The rolled-back inserts use up auto-increment values, so ids have gaps afterwards.)
#   Evidence: docs/evidence/final/<area>/<label>-write-cost-<UTC time>.txt
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

AREA="${1:?usage: write-cost.sh <t01|t02> [label]}"
LABEL="${2:-write-cost}"
ROWS="${ROWS:-20000}"
RUNS="${RUNS:-3}"
EV="$(evidence_file "$AREA" "$LABEL" write-cost)"

EV_COLS="tenant_id, store_id, customer_id, session_id, event_type, product_id, order_id, device, country_code, properties, occurred_at"
OR_COLS="tenant_id, store_id, customer_id, order_number, status, channel, currency, subtotal, shipping_fee, discount, total, item_count, shipping_city, shipping_country, created_at, updated_at"

# one measured run: prints "<rows> <insert_ms> <rollback_ms>"
one_run() { # statement
  sql -N -B "$MYSQL_DB" -e "START TRANSACTION; SET @t0 = NOW(6); $1; SET @n = ROW_COUNT(); SET @t1 = NOW(6); ROLLBACK; SET @t2 = NOW(6);
    SELECT @n, ROUND(TIMESTAMPDIFF(MICROSECOND, @t0, @t1) / 1000), ROUND(TIMESTAMPDIFF(MICROSECOND, @t1, @t2) / 1000)" |
    tr '\t' ' '
}

measure() { # table statement
  local r ins times=()
  echo "-- $1: warm-up run (not counted)"
  echo "   rows insert_ms rollback_ms: $(one_run "$2")"
  for r in $(seq 1 "$RUNS"); do
    ins="$(one_run "$2")"
    echo "-- $1: run $r  (rows insert_ms rollback_ms): $ins"
    times+=("$(echo "$ins" | awk '{print $2}')")
  done
  echo "median_insert_ms[$1]: $(median "${times[@]}")   (runs: ${times[*]})"
  echo
}

main() {
  local lo_e lo_o
  machine_header "Write cost: $ROWS-row INSERT ... SELECT, rolled back ($LABEL)" \
    "$(shown_command scripts/perf/write-cost.sh "$AREA" "$LABEL" "(ROWS=$ROWS RUNS=$RUNS)")"
  echo "indexes now on orders/events:"
  sql -t "$MYSQL_DB" -e "SELECT table_name, index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns_ FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name IN ('orders','events') GROUP BY table_name, index_name ORDER BY table_name, index_name"
  echo

  lo_e="$(q1 "SELECT MIN(id) + 100000 FROM events")"
  lo_o="$(q1 "SELECT MIN(id) + 100000 FROM orders")"
  echo "source rows: events id $lo_e..$((lo_e + ROWS - 1)), orders id $lo_o..$((lo_o + ROWS - 1))"
  echo

  measure events "INSERT INTO events ($EV_COLS) SELECT $EV_COLS FROM events WHERE id BETWEEN $lo_e AND $((lo_e + ROWS - 1))"
  measure orders "INSERT INTO orders ($OR_COLS) SELECT tenant_id, store_id, customer_id, CONCAT('W', id), status, channel, currency, subtotal, shipping_fee, discount, total, item_count, shipping_city, shipping_country, created_at, updated_at FROM orders WHERE id BETWEEN $lo_o AND $((lo_o + ROWS - 1))"

  echo "check: leftover test rows (must be 0): $(q1 "SELECT COUNT(*) FROM orders WHERE order_number LIKE 'W%'")"
  echo "evidence: ${EV#"$REPO_ROOT"/}"
}

main 2>&1 | tee "$EV"
exit "${PIPESTATUS[0]}"

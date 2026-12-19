#!/usr/bin/env bash
# Usage: MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/perf/explain-top10.sh <t01|t02> [label]
#   EXPLAIN and EXPLAIN ANALYZE (RUNS=3, median) of the ten slowest workload queries, with the plans saved.
#   Parameters come from the live data (first session/order found by primary key); STORE_ID=1 (largest store),
#   PRODUCT_ID=1, ANCHOR_DATE=2026-09-13 (end of the generated data), LIMIT_S=60 per run.
#   Evidence: docs/evidence/final/<area>/<label>-explain-<UTC time>.txt
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

AREA="${1:?usage: explain-top10.sh <t01|t02> [label]}"
LABEL="${2:-explain}"
RUNS="${RUNS:-3}"
LIMIT_S="${LIMIT_S:-60}"
STORE_ID="${STORE_ID:-1}"
PRODUCT_ID="${PRODUCT_ID:-1}"
ANCHOR_DATE="${ANCHOR_DATE:-2026-09-13}"
EV="$(evidence_file "$AREA" "$LABEL" explain)"

# The ten queries of the ranking (same text as the workload). @...@ marks the parameters.
NAMES=(events_for_session events_by_type_store product_view_funnel order_by_number abandoned_checkouts
       recent_orders_store store_orders_by_status daily_revenue_platform store_dashboard_kpis top_products_store)
QUERIES=(
"SELECT id, event_type, product_id, occurred_at FROM events WHERE session_id = '@SESSION@' ORDER BY occurred_at"
"SELECT event_type, COUNT(*) FROM events WHERE store_id = @STORE@ AND occurred_at >= DATE_SUB('@ANCHOR@', INTERVAL 7 DAY) GROUP BY event_type"
"SELECT COUNT(DISTINCT session_id) FROM events WHERE product_id = @PRODUCT@ AND event_type = 'product_view'"
"SELECT id, store_id, status, total, created_at FROM orders WHERE order_number = '@ORDNO@'"
"SELECT COUNT(*) FROM events e WHERE e.store_id = @STORE@ AND e.event_type = 'checkout_started' AND e.occurred_at >= DATE_SUB('@ANCHOR@', INTERVAL 7 DAY) AND NOT EXISTS (SELECT 1 FROM events x WHERE x.session_id = e.session_id AND x.event_type = 'order_placed')"
"SELECT id, order_number, status, total, currency, created_at FROM orders WHERE store_id = @STORE@ ORDER BY created_at DESC LIMIT 20"
"SELECT id, order_number, total, created_at FROM orders WHERE store_id = @STORE@ AND status = 'paid' AND created_at >= DATE_SUB('@ANCHOR@', INTERVAL 30 DAY) ORDER BY created_at DESC LIMIT 50"
"SELECT DATE(created_at) AS d, COUNT(*) AS orders_, SUM(total) AS revenue FROM orders WHERE created_at >= DATE_SUB('@ANCHOR@', INTERVAL 30 DAY) AND status IN ('paid','fulfilled','shipped','delivered') GROUP BY d ORDER BY d"
"SELECT COUNT(*), SUM(total), AVG(total) FROM orders WHERE store_id = @STORE@ AND created_at >= DATE_SUB('@ANCHOR@', INTERVAL 30 DAY)"
"SELECT p.id, p.title, SUM(oi.quantity) AS qty FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.store_id = @STORE@ AND o.created_at >= DATE_SUB('@ANCHOR@', INTERVAL 30 DAY) GROUP BY p.id, p.title ORDER BY qty DESC LIMIT 10"
)

# time (ms) of the top node of an EXPLAIN ANALYZE output on stdin: "actual time=<first>..<last>" -> last
top_time_ms() {
  local m
  m="$(grep -m1 -oE 'actual time=[0-9.e+-]+\.\.[0-9.e+-]+' | head -1)" || true
  [ -n "$m" ] || { echo NA; return; }
  awk -v v="${m##*..}" 'BEGIN { printf "%.4f\n", v + 0 }'
}

main() {
  local session ordno i q n r out t times med
  machine_header "EXPLAIN ANALYZE of the top-10 queries: $LABEL" \
    "$(shown_command scripts/perf/explain-top10.sh "$AREA" "$LABEL" "(RUNS=$RUNS)")"

  session="$(q1 "SELECT session_id FROM events ORDER BY id LIMIT 1 OFFSET 5000")"
  ordno="$(q1 "SELECT order_number FROM orders ORDER BY id LIMIT 1 OFFSET 5000")"
  echo "parameters: store_id=$STORE_ID product_id=$PRODUCT_ID anchor_date=$ANCHOR_DATE session_id=$session order_number=$ordno"
  echo "indexes now on orders/events:"
  sql -t "$MYSQL_DB" -e "SELECT table_name, index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns_ FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name IN ('orders','events') GROUP BY table_name, index_name ORDER BY table_name, index_name"
  echo

  local summary=""
  for i in "${!QUERIES[@]}"; do
    n=$((i + 1))
    q="${QUERIES[$i]}"
    q="${q//@SESSION@/$session}"; q="${q//@ORDNO@/$ordno}"; q="${q//@STORE@/$STORE_ID}"
    q="${q//@PRODUCT@/$PRODUCT_ID}"; q="${q//@ANCHOR@/$ANCHOR_DATE}"
    echo "================ Q$n ${NAMES[$i]} ================"
    echo "$q"
    echo
    echo "-- EXPLAIN (type / key / rows / Extra: look for filesort and temporary)"
    sql -t "$MYSQL_DB" -e "EXPLAIN $q"
    times=()
    for r in $(seq 1 "$RUNS"); do
      echo
      echo "-- EXPLAIN ANALYZE run $r"
      set +e
      out="$(printf '%s\n' "SET SESSION max_execution_time=$((LIMIT_S * 1000));" "EXPLAIN ANALYZE $q\\G" |
             timeout $((LIMIT_S + 30)) mysql --protocol=TCP -h "$MYSQL_HOST" -P "$MYSQL_TCP_PORT" -u "$MYSQL_USER" "$MYSQL_DB" 2>&1)"
      set -e
      echo "$out"
      t="$(printf '%s\n' "$out" | top_time_ms)"
      times+=("$t")
      echo "run $r time_ms: $t"
    done
    med="$(median "${times[@]}")"
    echo "median_ms: $med   (runs: ${times[*]})"
    echo
    summary+="$(printf 'Q%-2s %-24s median_ms=%-12s runs_ms=%s' "$n" "${NAMES[$i]}" "$med" "${times[*]}")"$'\n'
  done

  echo "================ SUMMARY (median of $RUNS runs; NA = no time, e.g. over the ${LIMIT_S}s limit) ================"
  printf '%s' "$summary"
  echo
  echo "evidence: ${EV#"$REPO_ROOT"/}"
}

main 2>&1 | tee "$EV"
exit "${PIPESTATUS[0]}"

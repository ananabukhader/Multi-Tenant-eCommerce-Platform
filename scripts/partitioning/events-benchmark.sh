#!/usr/bin/env bash
# Usage: MYSQL_PWD=<password> scripts/partitioning/events-benchmark.sh <before|after|after-rebuild>
#   T06 (migration 007): EXPLAIN and EXPLAIN ANALYZE of the queries that read `events`
#   (1 warm-up run that is not counted, then RUNS=3 timed runs, median), plus an integrity
#   snapshot (counts, sums, per-month counts) to compare before and after partitioning.
#   Parameters are the same as scripts/perf/explain-top10.sh: STORE_ID=1, PRODUCT_ID=1,
#   ANCHOR_DATE=2026-09-13, session = the 5001st event by id. Run it while nothing else uses the database.
#   Evidence: docs/evidence/final/t06/<label>-explain-<UTC time>.txt
set -euo pipefail

LABEL="${1:?usage: events-benchmark.sh <before|after|after-rebuild>}"
case "$LABEL" in before | after | after-rebuild) ;; *) echo "label must be before, after or after-rebuild" >&2; exit 2 ;; esac
: "${MYSQL_PWD:?set MYSQL_PWD for the database account}"
export MYSQL_PWD
MYSQL_USER="${MYSQL_USER:-db102}"
MYSQL_HOST="${MYSQL_HOST:-127.0.0.1}"
MYSQL_PORT="${MYSQL_PORT:-3306}"
DB="${MYSQL_DB:-shopdb}"
RUNS="${RUNS:-3}"
LIMIT_S="${LIMIT_S:-120}"
STORE_ID=1
PRODUCT_ID=1
ANCHOR_DATE="2026-09-13"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUT_DIR="docs/evidence/final/t06"
mkdir -p "$ROOT/$OUT_DIR"
EV="$OUT_DIR/$LABEL-explain-$(date -u +%Y%m%dT%H%M%SZ).txt"

my() { mysql --protocol=TCP -h "$MYSQL_HOST" -P "$MYSQL_PORT" -u "$MYSQL_USER" "$DB" "$@"; }
scalar() { my -N -B -e "$1"; }

# median of the numeric arguments (NA values are ignored); NA if there is none
median() {
  printf '%s\n' "$@" | grep -E '^[0-9.]+$' | sort -n | awk '
    { a[NR] = $1 }
    END { if (NR == 0) print "NA"; else if (NR % 2) printf "%.4f\n", a[(NR + 1) / 2]; else printf "%.4f\n", (a[NR / 2] + a[NR / 2 + 1]) / 2 }'
}

# time (ms) of the top node of an EXPLAIN ANALYZE output on stdin: "actual time=<first>..<last>" -> last
top_time_ms() {
  local m
  m="$(grep -m1 -oE 'actual time=[0-9.e+-]+\.\.[0-9.e+-]+' | head -1)" || true
  [ -n "$m" ] || { echo NA; return; }
  awk -v v="${m##*..}" 'BEGIN { printf "%.4f\n", v + 0 }'
}

analyze() { # one EXPLAIN ANALYZE of query $1, printed in full
  printf '%s\n' "SET SESSION max_execution_time=$((LIMIT_S * 1000));" "EXPLAIN ANALYZE $1\\G" |
    timeout $((LIMIT_S + 30)) mysql --protocol=TCP -h "$MYSQL_HOST" -P "$MYSQL_PORT" -u "$MYSQL_USER" "$DB" 2>&1 || true
}

NAMES=(events_for_session events_by_type_store product_view_funnel abandoned_checkouts daily_events_30d month_event_counts)
QUERIES=(
"SELECT id, event_type, product_id, occurred_at FROM events WHERE session_id = '@SESSION@' ORDER BY occurred_at"
"SELECT event_type, COUNT(*) FROM events WHERE store_id = @STORE@ AND occurred_at >= DATE_SUB('@ANCHOR@', INTERVAL 7 DAY) GROUP BY event_type"
"SELECT COUNT(DISTINCT session_id) FROM events WHERE product_id = @PRODUCT@ AND event_type = 'product_view'"
"SELECT COUNT(*) FROM events e WHERE e.store_id = @STORE@ AND e.event_type = 'checkout_started' AND e.occurred_at >= DATE_SUB('@ANCHOR@', INTERVAL 7 DAY) AND NOT EXISTS (SELECT 1 FROM events x WHERE x.session_id = e.session_id AND x.event_type = 'order_placed')"
"SELECT DATE(occurred_at) AS d, event_type, COUNT(*) AS n FROM events WHERE occurred_at >= DATE_SUB('@ANCHOR@', INTERVAL 30 DAY) AND occurred_at < '@ANCHOR@' GROUP BY d, event_type ORDER BY d, event_type"
"SELECT event_type, COUNT(*) FROM events WHERE occurred_at >= '2026-03-01' AND occurred_at < '2026-04-01' GROUP BY event_type"
)

main() {
  local session i n q r out t times med summary=""
  echo "T06 events benchmark: $LABEL migration 007 (partitioning of events)"
  echo "command: MYSQL_PWD=*** scripts/partitioning/events-benchmark.sh $LABEL   (RUNS=$RUNS, 1 warm-up not counted)"
  echo "date: $(date -u +%FT%TZ)"
  echo "machine: $(lscpu | sed -n 's/^Model name: *//p'), $(nproc) logical CPUs, $(free -g | awk '/Mem:/{print $2}') GB RAM visible to WSL"
  scalar "SELECT CONCAT('mysql: ', VERSION(), ', innodb_buffer_pool_size=', ROUND(@@innodb_buffer_pool_size/1073741824, 1), ' GB')"
  scalar "SELECT CONCAT('rows: events=', (SELECT COUNT(*) FROM events), ' orders=', (SELECT COUNT(*) FROM orders), ' order_items=', (SELECT COUNT(*) FROM order_items), ' products=', (SELECT COUNT(*) FROM products))"
  echo

  session="$(scalar "SELECT session_id FROM events ORDER BY id LIMIT 1 OFFSET 5000")"
  echo "parameters: store_id=$STORE_ID product_id=$PRODUCT_ID anchor_date=$ANCHOR_DATE session_id=$session"
  echo
  echo "================ table definition ================"
  my -e "SHOW CREATE TABLE events\\G" | sed -n '/Create Table/,$p'
  echo
  echo "================ partitions (exact statistics) ================"
  my -t -e "SET SESSION information_schema_stats_expiry=0; SELECT COALESCE(partition_name, '(not partitioned)') AS part, partition_description AS less_than_to_days, table_rows, ROUND(data_length/1048576) AS data_mb, ROUND(index_length/1048576) AS index_mb FROM information_schema.partitions WHERE table_schema = DATABASE() AND table_name = 'events' ORDER BY partition_ordinal_position"
  echo

  echo "================ INTEGRITY SNAPSHOT (must be identical before and after) ================"
  my -t -e "SELECT COUNT(*) AS n, SUM(id) AS sum_id, SUM(CRC32(session_id)) AS sum_crc_session, SUM(CRC32(event_type)) AS sum_crc_type, SUM(COALESCE(product_id, 0)) AS sum_product, MIN(occurred_at) AS min_t, MAX(occurred_at) AS max_t FROM events"
  my -t -e "SELECT DATE_FORMAT(occurred_at, '%Y-%m') AS ym, COUNT(*) AS n FROM events GROUP BY ym ORDER BY ym"
  my -t -e "SELECT event_type, COUNT(*) AS n FROM events GROUP BY event_type ORDER BY event_type"
  echo

  for i in "${!QUERIES[@]}"; do
    n=$((i + 1))
    q="${QUERIES[$i]}"
    q="${q//@SESSION@/$session}"; q="${q//@STORE@/$STORE_ID}"
    q="${q//@PRODUCT@/$PRODUCT_ID}"; q="${q//@ANCHOR@/$ANCHOR_DATE}"
    echo "================ E$n ${NAMES[$i]} ================"
    echo "$q"
    echo
    echo "-- EXPLAIN (look at: partitions, type, key, rows)"
    my -t -e "EXPLAIN $q"
    echo
    echo "-- warm-up run (not counted)"
    analyze "$q" > /dev/null
    times=()
    for r in $(seq 1 "$RUNS"); do
      echo
      echo "-- EXPLAIN ANALYZE run $r"
      out="$(analyze "$q")"
      echo "$out"
      t="$(printf '%s\n' "$out" | top_time_ms)"
      times+=("$t")
      echo "run $r time_ms: $t"
    done
    med="$(median "${times[@]}")"
    echo "median_ms: $med   (runs: ${times[*]})"
    echo
    summary+="$(printf 'E%-2s %-22s median_ms=%-12s runs_ms=%s' "$n" "${NAMES[$i]}" "$med" "${times[*]}")"$'\n'
  done

  echo "================ SUMMARY ($LABEL; median of $RUNS runs after 1 warm-up; NA = no time or over the ${LIMIT_S}s limit) ================"
  printf '%s' "$summary"
  echo
  echo "evidence: $EV"
}

cd "$ROOT"
main 2>&1 | tee "$EV"
exit "${PIPESTATUS[0]}"

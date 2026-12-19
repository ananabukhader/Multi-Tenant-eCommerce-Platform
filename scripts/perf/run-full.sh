#!/usr/bin/env bash
# Usage: MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/perf/run-full.sh baseline|after
#   baseline = T01 on the database as it is BEFORE migration 004 (no new indexes)  -> docs/evidence/final/t01/
#   after    = T02, the same runs once db/migrations/004_indexes.sql is applied    -> docs/evidence/final/t02/
#   Runs, in order: baseline.sh (workload + ranking), explain-top10.sh, write-cost.sh, index-sizes.sql.
#   Options (environment): MYSQL_HOST (127.0.0.1), MYSQL_DB (shopdb), KIT_DIR (~/db102-capstone-kit), THREADS (4),
#   DURATION (300, use 20 for a quick test), TARGET (kit --target, e.g. full), ROW_COUNTS=estimate to skip exact counts,
#   FORCE=1 to run even if the index state does not match the mode.
#   Example: MYSQL_USER=admin MYSQL_PWD='...' scripts/perf/run-full.sh baseline
set -euo pipefail
MODE="${1:-}"
case "$MODE" in
  baseline) AREA=t01; EXPECT=0 ;;
  after)    AREA=t02; EXPECT=6 ;;
  *) echo "usage: run-full.sh baseline|after" >&2; exit 2 ;;
esac
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
export STAMP   # same timestamp in the names of all evidence files of this run

MIGRATION_INDEXES="'uq_orders_number','ix_orders_store_time','ix_orders_created','ix_events_session','ix_events_store_time','ix_events_product'"
present="$(q1 "SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name IN ('orders','events') AND index_name IN ($MIGRATION_INDEXES)")"
echo "migration 004 indexes present: $present of 6 (mode $MODE expects $EXPECT)"
if [ "$present" -ne "$EXPECT" ] && [ "${FORCE:-0}" != "1" ]; then
  if [ "$MODE" = "baseline" ]; then
    echo "error: baseline must run BEFORE migration 004. Roll back with db/migrations/004_indexes_down.sql, or set FORCE=1." >&2
  else
    echo "error: apply db/migrations/004_indexes.sql first, or set FORCE=1." >&2
  fi
  exit 1
fi

ROW_COUNTS_CACHE="$(print_row_counts)"; export ROW_COUNTS_CACHE
echo "== 1/4 workload and ranking ($MODE)";  "$PERF_DIR/baseline.sh" "$AREA" "$MODE"
echo "== 2/4 EXPLAIN ANALYZE ($MODE)";       "$PERF_DIR/explain-top10.sh" "$AREA" "$MODE"
echo "== 3/4 write cost ($MODE)";            "$PERF_DIR/write-cost.sh" "$AREA" "$MODE"

echo "== 4/4 table and index sizes ($MODE)"
EVS="$(evidence_file "$AREA" "$MODE" index-sizes)"
{
  machine_header "Table and index sizes: $MODE" \
    "$(shown_command scripts/perf/run-full.sh "$MODE") -> mysql -t $MYSQL_DB < scripts/perf/index-sizes.sql"
  sql -t "$MYSQL_DB" < "$PERF_DIR/index-sizes.sql"
  echo
  echo "evidence: ${EVS#"$REPO_ROOT"/}"
} 2>&1 | tee "$EVS"

echo
echo "Done ($MODE). Evidence files of this run:"
ls -1 "$EVIDENCE_ROOT/$AREA"/*"$STAMP"*.txt

#!/usr/bin/env bash
# Usage: MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/perf/baseline.sh <t01|t02> [label]
#   Resets the statement digests, runs the kit workload (THREADS=4, DURATION=300 s by default), ranks the statements
#   (top-10 by total time with calls / total / avg / rows examined / p95), prints statements/s and timeouts, runs the
#   kit ranking (sql/analysis.sql). Evidence: docs/evidence/final/<area>/<label>-workload-<UTC time>.txt
#   Other settings: THREADS, DURATION, KIT_DIR, MYSQL_HOST, MYSQL_DB, TARGET (passed to the kit as --target, e.g. full).
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

AREA="${1:?usage: baseline.sh <t01|t02> [label]}"
LABEL="${2:-baseline}"
THREADS="${THREADS:-4}"
DURATION="${DURATION:-300}"
TARGET="${TARGET:-}"
EV="$(evidence_file "$AREA" "$LABEL" workload)"

[ -f "$KIT_DIR/workload/run_workload.py" ] || { echo "error: kit not found in KIT_DIR=$KIT_DIR" >&2; exit 2; }

main() {
  local cmd_shown out rc extra="" up0 up1 hinted
  cmd_shown="$(shown_command scripts/perf/baseline.sh "$AREA" "$LABEL" "(THREADS=$THREADS DURATION=$DURATION)")"
  machine_header "Workload and ranking: $LABEL" "$cmd_shown"

  echo "## 1. Reset the statement digests"
  echo "TRUNCATE TABLE performance_schema.events_statements_summary_by_digest;"
  sql -e "TRUNCATE TABLE performance_schema.events_statements_summary_by_digest"
  up0="$(server_uptime)"

  echo
  echo "## 2. Workload"
  if [ -n "$TARGET" ] && (cd "$KIT_DIR" && python3 workload/run_workload.py --help 2>&1 | grep -q -- '--target'); then
    extra="--target $TARGET"
  fi
  echo "command: cd KIT_DIR && python3 workload/run_workload.py --threads $THREADS --duration $DURATION $extra"
  out="$(mktemp)"
  set +e
  (
    cd "$KIT_DIR"
    # shellcheck disable=SC1091
    [ -f .venv/bin/activate ] && . .venv/bin/activate
    DB102_USER="$MYSQL_USER" DB102_PASSWORD="$MYSQL_PWD" DB102_HOST="$MYSQL_HOST" DB102_PORT="$MYSQL_TCP_PORT" \
      python3 workload/run_workload.py --threads "$THREADS" --duration "$DURATION" $extra
  ) >"$out" 2>&1
  rc=$?
  set -e
  cat "$out"
  [ "$rc" -eq 0 ] || echo "WARNING: workload exited with code $rc"
  up1="$(server_uptime)"
  if [ "$up1" -lt "$DURATION" ] 2>/dev/null; then
    echo "WARNING: server uptime is $up1 s, shorter than the run: MySQL was restarted during the run and the counters are lost."
  fi

  echo
  echo "## 3. Summary of the run"
  awk '
    /^[0-9,]+ statements in [0-9]+s/ { gsub(",", "", $1); st=$1; secs=$4; sub("s","",secs); rate=$6 }
    /^query[[:space:]].*t\/o/ { on=1; next }
    on && NF==0 { on=0 }
    on && NF>=8 && $3 ~ /^[0-9]+$/ { to += $3 }
    END { printf "statements=%s seconds=%s statements_per_second=%s timeouts=%d\n", st, secs, rate, to }
  ' "$out"
  rm -f "$out"

  echo
  echo "## 4. Top-10 statements by total time (performance_schema, schema $MYSQL_DB)"
  echo "Workload statements only (they carry the MAX_EXECUTION_TIME hint, or are the insert). Times in ms, p95 'overflow' = counter overflow."
  local filter="(digest_text LIKE '%MAX_EXECUTION_TIME%' OR digest_text LIKE 'INSERT INTO%')"
  hinted="$(sql -N -B -e "SELECT COUNT(*) FROM performance_schema.events_statements_summary_by_digest WHERE schema_name = '$MYSQL_DB' AND $filter")"
  if [ "$hinted" -eq 0 ]; then
    echo "NOTE: no hinted workload statements found, ranking all statements of the schema."
    filter="digest_text NOT LIKE '%performance_schema%'"
  fi
  sql -t -e "SELECT ROW_NUMBER() OVER (ORDER BY sum_timer_wait DESC) AS n,
       LEFT(REGEXP_REPLACE(digest_text, '/\\\\*\\\\+ MAX_EXECUTION_TIME \\\\(\\\\?\\\\) \\\\*/ ', ''), 70) AS statement,
       count_star AS calls,
       ROUND(sum_timer_wait/1e12, 1) AS total_s,
       ROUND(avg_timer_wait/1e9, 1) AS avg_ms,
       ROUND(sum_rows_examined/count_star) AS rows_examined_avg,
       ROUND(sum_rows_sent/count_star) AS rows_sent_avg,
       IF(quantile_95 > 1e16, 'overflow', ROUND(quantile_95/1e9, 1)) AS p95_ms,
       sum_no_index_used AS no_index,
       sum_created_tmp_tables AS tmp_tables,
       sum_sort_rows AS sort_rows
     FROM performance_schema.events_statements_summary_by_digest
     WHERE schema_name = '$MYSQL_DB' AND $filter
     ORDER BY sum_timer_wait DESC LIMIT 10"

  echo
  echo "## 5. Kit ranking (sql/analysis.sql)"
  echo "command: KIT_DIR/scripts/db.sh --table < KIT_DIR/sql/analysis.sql"
  (
    cd "$KIT_DIR"
    DB102_USER="$MYSQL_USER" DB102_PASSWORD="$MYSQL_PWD" DB102_HOST="$MYSQL_HOST" DB102_PORT="$MYSQL_TCP_PORT" \
      scripts/db.sh --table < sql/analysis.sql
  ) 2>&1 || echo "WARNING: analysis.sql failed"
  echo
  echo "evidence: ${EV#"$REPO_ROOT"/}"
}

main 2>&1 | tee "$EV"
exit "${PIPESTATUS[0]}"

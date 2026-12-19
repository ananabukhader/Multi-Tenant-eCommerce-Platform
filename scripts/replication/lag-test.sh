#!/usr/bin/env bash
# Usage (run from the repository root, replica already seeded with scripts/replication/replica.sh):
#   MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/replication/lag-test.sh [label]
# Optional env: DURATION=20 (seconds of write load), WRITERS=4 (parallel writers), BATCH=5000 (rows per transaction).
# Puts a write load on the source (3306) and, once a second, measures how long a "heartbeat" row needs to show up on
# the replica (3307). That time is the real replication lag under load. After the load stops it measures the catch-up
# time (WAIT_FOR_EXECUTED_GTID_SET) and checks that both sides hold the same rows and the same GTID set.
# Uses its own database t08_lag and drops it at the end. Evidence: docs/evidence/final/t08/.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=../perf/lib.sh
. "$HERE/../perf/lib.sh"

RPORT=3307
DURATION="${DURATION:-20}"; WRITERS="${WRITERS:-4}"; BATCH="${BATCH:-5000}"
EV="$(evidence_file t08 "${1:-replica}" lag)"
rep() { mysql --protocol=TCP -h127.0.0.1 -P"$RPORT" -u"$MYSQL_USER" "$@"; }
now_ns() { date +%s%N; }

run() {
  machine_header "Replication lag under write load: source :3306 -> replica :$RPORT" \
    "$(shown_command "DURATION=$DURATION WRITERS=$WRITERS BATCH=$BATCH scripts/replication/lag-test.sh")"
  echo "load: $WRITERS parallel writers, each transaction inserts $BATCH rows (200-byte payload), for $DURATION s"
  echo "replica applier: $(rep -N -B -e 'SELECT @@replica_parallel_workers') parallel workers"

  sql -e "DROP DATABASE IF EXISTS t08_lag; CREATE DATABASE t08_lag;
          CREATE TABLE t08_lag.hb (id INT PRIMARY KEY, n BIGINT NOT NULL);
          INSERT INTO t08_lag.hb VALUES (1, 0);
          CREATE TABLE t08_lag.load (id BIGINT AUTO_INCREMENT PRIMARY KEY, payload VARCHAR(255) NOT NULL)"
  rep -e "SELECT WAIT_FOR_EXECUTED_GTID_SET('$(sql -N -B -e 'SELECT @@global.gtid_executed' | tr -d '\n')', 60)" > /dev/null

  local END=$(( $(date +%s) + DURATION )) w
  for w in $(seq 1 "$WRITERS"); do
    ( while [ "$(date +%s)" -lt "$END" ]; do
        sql -e "INSERT INTO t08_lag.load (payload) SELECT REPEAT('x', 200) FROM shopdb.order_items LIMIT $BATCH" || exit 0
      done ) &
  done

  echo "## lag samples (one per second)"
  printf '%-4s %-14s %-22s\n' "sec" "lag_ms" "Seconds_Behind_Source"
  local i=0 lags=() n t0 t1 lag sb
  while [ "$(date +%s)" -lt "$END" ]; do
    i=$((i + 1))
    n="$(sql -N -B -e "UPDATE t08_lag.hb SET n = LAST_INSERT_ID(n + 1) WHERE id = 1; SELECT LAST_INSERT_ID()")"
    t0="$(now_ns)"
    until [ "$(rep -N -B -e 'SELECT n FROM t08_lag.hb WHERE id = 1' 2>/dev/null || echo 0)" -ge "$n" ]; do
      sleep 0.01
      [ $(( ($(now_ns) - t0) / 1000000 )) -gt 60000 ] && { echo "heartbeat not seen after 60 s" >&2; break; }
    done
    t1="$(now_ns)"; lag=$(( (t1 - t0) / 1000000 ))
    sb="$(rep -e 'SHOW REPLICA STATUS\G' | awk '/Seconds_Behind_Source/ {print $2}')"
    lags+=("$lag")
    printf '%-4s %-14s %-22s\n' "$i" "$lag" "$sb"
    sleep 1
  done
  wait

  echo "## after the load stopped"
  local SRC; SRC="$(sql -N -B -e 'SELECT @@global.gtid_executed' | tr -d '\n')"
  local c0 c1; c0="$(now_ns)"
  rep -N -B -e "SELECT WAIT_FOR_EXECUTED_GTID_SET('$SRC', 300)" > /dev/null
  c1="$(now_ns)"
  echo "catch-up time (replica reaches the source GTID set): $(( (c1 - c0) / 1000000 )) ms"
  echo "rows in t08_lag.load  source: $(sql -N -B -e 'SELECT COUNT(*) FROM t08_lag.load')   replica: $(rep -N -B -e 'SELECT COUNT(*) FROM t08_lag.load')"
  echo "gtid_executed equal:  $([ "$(sql -N -B -e 'SELECT @@global.gtid_executed')" = "$(rep -N -B -e 'SELECT @@global.gtid_executed')" ] && echo YES || echo NO)"

  echo "## SUMMARY"
  printf '%s\n' "${lags[@]}" | sort -n | awk '{a[NR]=$1} END {printf "samples: %d   lag_ms min: %d   median: %d   max: %d\n", NR, a[1], a[int((NR+1)/2)], a[NR]}'
  sql -e "DROP DATABASE t08_lag"
}

run 2>&1 | tee "$EV"
echo "evidence: ${EV#"$REPO_ROOT"/}"

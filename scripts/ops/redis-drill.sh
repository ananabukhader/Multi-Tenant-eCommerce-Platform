#!/usr/bin/env bash
# Usage: scripts/ops/redis-drill.sh        (as a normal user, inside WSL; the API, collector, Elasticsearch, Kibana and the alert rules run)
#   Alert drill: stop Redis -> the "Souqly Redis down" rule fires -> start Redis -> the rule recovers.
#   The real alert latency is the @timestamp of the alert document in souqly-alerts minus the time of the stop (and of the
#   recovered document minus the time of the start); the 5 s polling only decides when the script moves on.
#   Settings: ELASTIC_URL (http://localhost:9200), API_URL (http://localhost:4000),
#   REDIS_STOP / REDIS_START (default: sudo systemctl stop|start redis-server), TIMEOUT_S (300 per phase),
#   DOWN_FOR_S (minimum seconds Redis stays down, 60).
#   Evidence: docs/evidence/final/t09/redis-drill-<UTC time>.txt
set -euo pipefail
ES="${ELASTIC_URL:-http://localhost:9200}"
API="${API_URL:-http://localhost:4000}"
STOP="${REDIS_STOP:-sudo systemctl stop redis-server}"
START="${REDIS_START:-sudo systemctl start redis-server}"
TIMEOUT_S="${TIMEOUT_S:-300}"
DOWN_FOR_S="${DOWN_FOR_S:-60}"
RULE="souqly-redis-down"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
EV_REL="docs/evidence/final/t09/redis-drill-$(date -u +%Y%m%dT%H%M%SZ).txt"
mkdir -p "$ROOT/$(dirname "$EV_REL")"

first_doc_after() { # status, ISO time -> @timestamp of the oldest document with that status after the time (empty if none)
  curl -s "$ES/souqly-alerts/_search?size=1&sort=@timestamp:asc" -H 'content-type: application/json' \
    -d "{\"query\":{\"bool\":{\"filter\":[{\"term\":{\"rule_id\":\"$RULE\"}},{\"term\":{\"status\":\"$1\"}},{\"range\":{\"@timestamp\":{\"gte\":\"$2\"}}}]}}}" |
    sed -n 's/.*"_source":{"@timestamp":"\([^"]*\)".*/\1/p'
}
wait_for() { # status, ISO time
  local t0=$SECONDS
  while [ -z "$(first_doc_after "$1" "$2")" ]; do
    [ $((SECONDS - t0)) -lt "$TIMEOUT_S" ] || { echo "TIMEOUT waiting for status '$1'"; return 1; }
    sleep 5
  done
}
secs_between() { awk -v a="$(date -d "$1" +%s.%N)" -v b="$(date -d "$2" +%s.%N)" 'BEGIN { printf "%.1f", b - a }'; }
now_iso() { date -u +%Y-%m-%dT%H:%M:%S.%3NZ; }

main() {
  echo "# Redis alert drill"
  echo "date_utc:        $(date -u '+%Y-%m-%d %H:%M:%S')"
  echo "command:         scripts/ops/redis-drill.sh"
  echo "cpu:             $(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2 | sed 's/^ *//'), $(nproc) logical CPUs"
  echo "ram_given_to_wsl: $(awk '/MemTotal/ {printf "%d MB", $2/1024}' /proc/meminfo)"
  echo "elasticsearch:   $(curl -s "$ES" | sed -n 's/.*"number" *: *"\([^"]*\)".*/\1/p')"
  echo "rule:            $RULE (checked every minute, window 2 minutes)"
  echo
  local t0=$SECONDS t_stop t_start
  t_stop="$(now_iso)"
  echo "[+0s]   $t_stop stopping Redis: $STOP"
  eval "$STOP"
  echo "[+$((SECONDS - t0))s]   $(now_iso) Redis stopped; API health now ($(curl -s -m 5 -o /dev/null -w '%{time_total}' "$API/api/health") s): $(curl -s -m 5 "$API/api/health" || echo unreachable)"
  sleep "$DOWN_FOR_S"
  wait_for firing "$t_stop"
  local fired; fired="$(first_doc_after firing "$t_stop")"
  echo "[+$((SECONDS - t0))s]   $(now_iso) ALERT FIRING: document @timestamp $fired"
  t_start="$(now_iso)"
  echo "[+$((SECONDS - t0))s]   $t_start starting Redis: $START"
  eval "$START"
  sleep 5
  echo "[+$((SECONDS - t0))s]   $(now_iso) Redis started; API health now: $(curl -s -m 5 "$API/api/health" || echo unreachable)"
  wait_for recovered "$t_start"
  local rec; rec="$(first_doc_after recovered "$t_start")"
  echo "[+$((SECONDS - t0))s]   $(now_iso) ALERT RECOVERED: document @timestamp $rec"
  echo
  echo "Redis stopped at        $t_stop"
  echo "alert firing document   $fired   -> $(secs_between "$t_stop" "$fired") s after the stop"
  echo "Redis started at        $t_start"
  echo "alert recovered document $rec  -> $(secs_between "$t_start" "$rec") s after the start"
  echo "evidence: $EV_REL"
}
main 2>&1 | tee "$ROOT/$EV_REL"

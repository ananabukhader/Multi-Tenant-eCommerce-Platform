#!/usr/bin/env bash
# Usage: sudo scripts/ops/redis-drill.sh        (inside WSL, with the API, collector, Elasticsearch, Kibana and the alert rules running)
#   Alert drill: stop Redis -> the "Souqly Redis down" rule fires -> start Redis -> the rule recovers.
#   Polls the alerts index every 5 s and prints the time of each step, so the timings can be quoted.
#   Settings: ELASTIC_URL (http://localhost:9200), REDIS_STOP / REDIS_START (default: systemctl stop|start redis-server),
#   TIMEOUT_S (300 per phase), DOWN_FOR_S (minimum seconds Redis stays down, 150).
#   Evidence: docs/evidence/final/t09/redis-drill-<UTC time>.txt
set -euo pipefail
ES="${ELASTIC_URL:-http://localhost:9200}"
STOP="${REDIS_STOP:-systemctl stop redis-server}"
START="${REDIS_START:-systemctl start redis-server}"
TIMEOUT_S="${TIMEOUT_S:-300}"
DOWN_FOR_S="${DOWN_FOR_S:-150}"
RULE="souqly-redis-down"
EV="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/docs/evidence/final/t09/redis-drill-$(date -u +%Y%m%dT%H%M%SZ).txt"
mkdir -p "$(dirname "$EV")"

alerts_count() { # status
  curl -s "$ES/souqly-alerts/_count" -H 'content-type: application/json' \
    -d "{\"query\":{\"bool\":{\"filter\":[{\"term\":{\"rule_id\":\"$RULE\"}},{\"term\":{\"status\":\"$1\"}},{\"range\":{\"@timestamp\":{\"gte\":\"$T0_ISO\"}}}]}}}" | sed -n 's/.*"count":\([0-9]*\).*/\1/p'
}
wait_for() { # status
  local t0=$SECONDS
  while [ "$(alerts_count "$1" || echo 0)" -lt 1 ]; do
    [ $((SECONDS - t0)) -lt "$TIMEOUT_S" ] || { echo "TIMEOUT waiting for status '$1'"; return 1; }
    sleep 5
  done
}
main() {
  echo "# Redis alert drill"
  echo "date_utc:        $(date -u '+%Y-%m-%d %H:%M:%S')"
  echo "command:         scripts/ops/redis-drill.sh"
  echo "cpu:             $(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2 | sed 's/^ *//'), $(nproc) logical CPUs"
  echo "ram_given_to_wsl: $(awk '/MemTotal/ {printf "%d MB", $2/1024}' /proc/meminfo)"
  echo "elasticsearch:   $(curl -s "$ES" | sed -n 's/.*"number" *: *"\([^"]*\)".*/\1/p')"
  echo "rule:            $RULE (checked every minute, window 2 minutes)"
  echo
  T0_ISO="$(date -u +%Y-%m-%dT%H:%M:%SZ)"; T0=$SECONDS
  echo "[+0s]   $(date -u +%T) stopping Redis: $STOP"
  eval "$STOP"
  echo "[+$((SECONDS - T0))s]   $(date -u +%T) Redis stopped; API health now: $(curl -s -m 5 http://localhost:4000/api/health || echo unreachable)"
  sleep "$DOWN_FOR_S"
  wait_for firing
  FIRED=$((SECONDS - T0))
  echo "[+${FIRED}s]   $(date -u +%T) ALERT FIRING (souqly-alerts has a 'firing' document for $RULE)"
  curl -s "$ES/souqly-alerts/_search?size=1&sort=@timestamp:desc" -H 'content-type: application/json' -d "{\"query\":{\"term\":{\"rule_id\":\"$RULE\"}}}" | head -c 600; echo
  T1=$SECONDS
  echo "[+$((SECONDS - T0))s]   $(date -u +%T) starting Redis: $START"
  eval "$START"
  sleep 5
  echo "[+$((SECONDS - T0))s]   $(date -u +%T) Redis started; API health now: $(curl -s -m 5 http://localhost:4000/api/health || echo unreachable)"
  wait_for recovered
  REC=$((SECONDS - T0))
  echo "[+${REC}s]   $(date -u +%T) ALERT RECOVERED"
  echo
  echo "Redis stopped -> alert firing:       $FIRED s"
  echo "Redis started -> alert recovered:    $((REC - (T1 - T0))) s"
  echo "evidence: $EV"
}
main 2>&1 | tee "$EV"

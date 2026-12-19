#!/usr/bin/env bash
# Usage: KIBANA_URL=http://localhost:5601 scripts/ops/create-alerts.sh        (safe to run again: replaces the rules)
#   Creates the connectors (Server log, Index -> souqly-alerts) and the six alert rules of the platform in Kibana
#   (basic license: Index threshold rules, checked every minute):
#     souqly-p95-slow        p95 latency above 1000 ms for 5 minutes
#     souqly-5xx-spike       more than 10 server errors (5xx) in 5 minutes
#     souqly-mysql-down      MySQL not reachable (API health check)
#     souqly-redis-down      Redis not reachable (API health check)
#     souqly-deadlocks       at least one InnoDB deadlock in 5 minutes
#     souqly-backup-old      last full backup older than 26 hours
#     souqly-replica-lag     replica lag above 30 seconds (only fires when a replica reports a lag)
#   Every rule writes to the Server log and to the index souqly-alerts (when it fires and when it recovers).
#   Needs: curl, the collector running (it creates the souqly-health-* index) and Kibana with
#   xpack.encryptedSavedObjects.encryptionKey set (docker-compose.yml does).
set -euo pipefail
KIBANA_URL="${KIBANA_URL:-http://localhost:5601}"
ELASTIC_URL="${ELASTIC_URL:-http://localhost:9200}"
H=(-H "kbn-xsrf: true" -H "content-type: application/json")
api() { curl -sS -o "$OUT" -w '%{http_code}' "${H[@]}" "$@"; }
OUT="$(mktemp)"; trap 'rm -f "$OUT"' EXIT
# Kibana 8 wants UUIDs as connector and rule ids: derive a stable one from a readable slug (md5, version 4, variant 8)
uuid_of() {
  local h; h="$(printf '%s' "$1" | md5sum | cut -c1-32)"
  printf '%s-%s-4%s-8%s-%s' "${h:0:8}" "${h:8:4}" "${h:13:3}" "${h:17:3}" "${h:20:12}"
}
SERVER_LOG_ID="$(uuid_of souqly-server-log)"; ALERTS_INDEX_ID="$(uuid_of souqly-alerts-index)"

# the alerts index must exist (empty) so the dashboard data view finds it
curl -sS -X PUT "$ELASTIC_URL/souqly-alerts" -H "content-type: application/json" -d '{}' >/dev/null 2>&1 || true

echo "connectors"
for id in "$SERVER_LOG_ID" "$ALERTS_INDEX_ID"; do api -X DELETE "$KIBANA_URL/api/actions/connector/$id" >/dev/null || true; done
code=$(api -X POST "$KIBANA_URL/api/actions/connector/$SERVER_LOG_ID" -d '{"name":"Souqly server log","connector_type_id":".server-log"}')
echo "  server log: HTTP $code"; [ "$code" = 200 ] || cat "$OUT"
code=$(api -X POST "$KIBANA_URL/api/actions/connector/$ALERTS_INDEX_ID" -d '{"name":"Souqly alerts index","connector_type_id":".index","config":{"index":"souqly-alerts","refresh":true,"executionTimeField":"@timestamp"}}')
echo "  alerts index: HTTP $code"; [ "$code" = 200 ] || cat "$OUT"

# rule <id> <name> <index> <aggType> <aggField> <comparator> <threshold> <windowSize> <windowUnit>
rule() {
  local id="$1" name="$2" index="$3" agg="$4" field="$5" cmp="$6" thr="$7" ws="$8" wu="$9"
  local aggfield=""; [ -n "$field" ] && aggfield="\"aggField\":\"$field\","
  local doc_active doc_rec
  doc_active="{\"@timestamp\":\"{{date}}\",\"rule_id\":\"$id\",\"rule_name\":\"$name\",\"status\":\"firing\",\"group\":\"{{alert.actionGroup}}\",\"value\":\"{{context.value}}\",\"message\":\"{{context.message}}\"}"
  doc_rec="{\"@timestamp\":\"{{date}}\",\"rule_id\":\"$id\",\"rule_name\":\"$name\",\"status\":\"recovered\",\"group\":\"{{alert.actionGroup}}\",\"message\":\"$name recovered\"}"
  local rid; rid="$(uuid_of "$id")"
  api -X DELETE "$KIBANA_URL/api/alerting/rule/$rid" >/dev/null || true
  local body
  body=$(cat <<JSON
{
  "name": "$name", "rule_type_id": ".index-threshold", "consumer": "alerts", "enabled": true, "notify_when": "onActionGroupChange",
  "schedule": {"interval": "1m"}, "tags": ["souqly"],
  "params": {"index": ["$index"], "timeField": "@timestamp", "aggType": "$agg", $aggfield "groupBy": "all",
             "timeWindowSize": $ws, "timeWindowUnit": "$wu", "thresholdComparator": "$cmp", "threshold": [$thr]},
  "actions": [
    {"id": "$SERVER_LOG_ID", "group": "threshold met", "params": {"level": "warn", "message": "ALERT $name: {{context.message}}"}},
    {"id": "$ALERTS_INDEX_ID", "group": "threshold met", "params": {"documents": [$(printf '%s' "$doc_active")]}},
    {"id": "$SERVER_LOG_ID", "group": "recovered", "params": {"level": "info", "message": "RECOVERED $name"}},
    {"id": "$ALERTS_INDEX_ID", "group": "recovered", "params": {"documents": [$(printf '%s' "$doc_rec")]}}
  ]
}
JSON
)
  local code; code=$(api -X POST "$KIBANA_URL/api/alerting/rule/$rid" -d "$body")
  echo "  $id: HTTP $code"; [ "$code" = 200 ] || cat "$OUT"
}

echo "rules"
rule souqly-p95-slow     "Souqly p95 latency above 1 s for 5 minutes"  souqly-health-* min  p95_ms                ">"  1000 5 m
rule souqly-5xx-spike    "Souqly 5xx spike (more than 10 in 5 minutes)" souqly-health-* sum  err5xx_count          ">"  10   5 m
rule souqly-mysql-down   "Souqly MySQL down"                           souqly-health-* min  mysql_up              "<"  1    2 m
rule souqly-redis-down   "Souqly Redis down"                           souqly-health-* min  redis_up              "<"  1    2 m
rule souqly-deadlocks    "Souqly deadlocks detected"                   souqly-health-* sum  mysql_deadlocks_delta  ">"  0    5 m
rule souqly-backup-old   "Souqly last backup older than 26 hours"      souqly-health-* max  backup_age_h           ">"  26   5 m
rule souqly-replica-lag  "Souqly replica lag above 30 s"               souqly-health-* max  replica_lag_s          ">"  30   5 m
echo "done: Kibana -> Stack Management -> Rules"

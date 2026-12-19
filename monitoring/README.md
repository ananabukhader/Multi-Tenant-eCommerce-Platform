# Monitoring (platform health dashboard)

The API ships one JSON document per request to Elasticsearch (index `souqly-logs-YYYY.MM.DD`);
Kibana shows them in the **Souqly Platform Health** dashboard.

Fields used: `@timestamp`, `msg` (`request`), `method`, `route`, `path`, `status`, `durationMs`, `role`, `userId`, `storeId`.

## 1. Start Elasticsearch and Kibana
Only these two services are needed (Redis can run anywhere on port 6379, e.g. WSL).
```bash
docker compose up -d --no-deps elasticsearch kibana
curl http://localhost:9200/_cluster/health      # status green/yellow
```
Kibana is ready at <http://localhost:5601> after a minute or two. Elasticsearch runs with a 512 MB heap.

## 2. Turn on log shipping
In `server/.env`:
```
SHIP_LOGS=true
ELASTIC_URL=http://127.0.0.1:9200
```
Restart the API. Logs are sent in batches every 5 seconds. Check:
```bash
curl "http://localhost:9200/souqly-logs-*/_count?q=msg:request"
```

## 3. Generate demo traffic
```bash
npm run seed:dev-accounts --prefix server            # once
node monitoring/traffic.mjs http://localhost:4000 120   # base URL, seconds
```
It mixes guest browsing, logins (some with a wrong password), admin pages and a few 401/403/404/400 responses.
Wrong passwords are capped per account, so no test account gets locked.

## 4. Import the dashboard
Kibana UI: **Stack Management → Saved Objects → Import** → `monitoring/kibana-dashboard.ndjson`
(overwrite when asked). Or with curl:
```bash
curl -X POST "http://localhost:5601/api/saved_objects/_import?overwrite=true" \
  -H "kbn-xsrf: true" --form file=@monitoring/kibana-dashboard.ndjson
```
Open **Analytics → Dashboard → Souqly Platform Health** and set the time range to cover your traffic.

## Panels
| Panel | What it shows |
|---|---|
| Error rate (status >= 500) | share of requests that failed on the server |
| Requests per minute | traffic over time |
| Requests by role | guest / customer / merchant / admin split |
| Logins by status | `POST /api/auth/login` per minute, split by status (200, 401, 423, ...) |
| 4xx responses by route | top routes returning 4xx |
| Slowest routes (p95 durationMs) | 95th percentile latency per route |

The data view `souqly-logs-*` uses `@timestamp` as the time field.

## Notes
- Requests that end in an error handler can be logged with a router-relative `route` (for example `POST /login`
  instead of `POST /api/auth/login`), so the same endpoint may appear under two names in the route panels.
  The login panel filters on `path`, so it is not affected.
- Elasticsearch runs without security here (development only).
- To export again after editing the dashboard:
  `curl -X POST localhost:5601/api/saved_objects/_export -H "kbn-xsrf: true" -H "content-type: application/json" -d '{"objects":[{"type":"dashboard","id":"souqly-platform-health"}],"includeReferencesDeep":true,"excludeExportDetails":true}' > monitoring/kibana-dashboard.ndjson`

## Operations: health collector, dashboard panels and alerts
The request panels above read the API logs. The operations panels read what `scripts/ops/collector.mjs` ships every 15 s:
`souqly-health-*` (one document per sample), `souqly-routes-*` (per route), `souqly-stores-*` (per store) and the alerts
index `souqly-alerts`. The dashboard **Souqly platform health** has all of them; `scripts/ops/build-dashboard.mjs`
regenerates `kibana-dashboard.ndjson` (import it as in step 4).

```bash
# 1. Elasticsearch + Kibana (the compose file sets the encryption key the alert rules need)
docker compose up -d --no-deps elasticsearch kibana
# 2. collector (reads server/.env for MySQL; the account needs PROCESS and REPLICATION CLIENT for deadlocks and replica lag)
node scripts/ops/collector.mjs
# 3. the six alert rules + connectors (safe to run again)
KIBANA_URL=http://localhost:5601 scripts/ops/create-alerts.sh
```

| Panel | Source field |
|---|---|
| API / MySQL / Redis / Elasticsearch up | `api_up`, `mysql_up`, `redis_up`, `es_up` (from `/api/health`; the collector's own MySQL and Redis checks stand in when the API is down) |
| Request rate, p95 latency, 5xx | `req_per_min`, `p95_ms`, `err5xx_count` (last minute of API request logs) |
| p95 and 5xx by route, traffic per store | `souqly-routes-*`, `souqly-stores-*` |
| MySQL threads, slow queries, row lock waits, deadlocks | `mysql_threads_connected`, `mysql_slow_queries_delta`, `mysql_row_lock_waits_delta`, `mysql_deadlocks_delta` |
| Buffer pool hit ratio, replica lag (panel added with `WITH_REPLICA=1 node scripts/ops/build-dashboard.mjs` once a replica exists) | `buffer_pool_hit_ratio`, `replica_lag_s` (only when the server is a replica) |
| Disk free, age of the last backup | `disk_free_gb`, `backup_age_h` (from the backup log written by `scripts/backup/full-backup.sh`) |
| Alerts | `souqly-alerts` (written by the rules when they fire and when they recover) |

Alert rules (Kibana, basic license, Index threshold, checked every minute; actions: Server log and the `souqly-alerts` index):
p95 above 1 s for 5 minutes, more than 10 5xx in 5 minutes, MySQL down, Redis down, any deadlock, last backup older than 26 h,
replica lag above 30 s. `scripts/ops/redis-drill.sh` stops Redis and times the alert firing and recovering.

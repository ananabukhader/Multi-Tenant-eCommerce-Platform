# T09: Operations, health dashboard and alerts (summary)

## Status (read this first)
Verified on the lab laptop (Elasticsearch 8.15.3 in Docker, MySQL and Redis in WSL, the API running):
- the collector ran against the real Elasticsearch and wrote a sample (`souqly-health-2026.12.17`): API `/api/health` up for MySQL, Redis and Elasticsearch, MySQL threads connected, buffer pool hit ratio 99.87 %, disk free 240.5 GB, **age of the last backup 0.52 h** (read from the backup log of `scripts/backup`), request statistics (0 requests in that minute);
- the dashboard export has 32 saved objects and 26 panels with no dangling references; the shell scripts pass `bash -n`.

**Verified on the demo laptop** (full data, Elasticsearch 8.15.3):
- the alert rules were created with `create-alerts.sh`;
- Redis drill ([output](redis-drill-20261219T141554Z.txt), [alert documents](redis-drill-20261219T141554Z-alert-documents.txt)): the "Redis down" alert was firing about 36 s after Redis was stopped and recovered about 138 s after it was started (rule checked every minute over a 2-minute window). These are the timestamps of the alert documents; the 144 s and 139 s printed by that run also count the script's own waiting.

**Fixed after the drill:** during that run `/api/health` did not answer while Redis was down. It is now registered before the session middleware and every check has a 1.5 s timeout, so it answers in under 2 s with `redis: "down"` and status `degraded`.

## 1. What was built
| Part | File | What it does |
|---|---|---|
| Collector | `scripts/ops/collector.mjs` | every 15 s ships to Elasticsearch: API `/api/health` (MySQL, Redis, Elasticsearch), requests per minute, p95 latency and 5xx (overall, per route, per store, from the API request logs), MySQL threads connected, slow queries, row lock waits and deadlocks (change per sample), buffer pool hit ratio, replica lag (when the server is a replica), disk free, age of the last full backup (from `scripts/backup` log) |
| Dashboard | `monitoring/kibana-dashboard.ndjson` (built by `scripts/ops/build-dashboard.mjs`) | **Souqly platform health**: 6 status tiles, rate, p95, 5xx, MySQL panels, per-route panels, traffic per store, alerts table and timeline, plus the earlier request panels |
| Alert rules | `scripts/ops/create-alerts.sh` | six Index-threshold rules (basic license) with Server log and Index (`souqly-alerts`) actions, also on recovery |
| Encryption key | `docker-compose.yml` | `XPACK_ENCRYPTEDSAVEDOBJECTS_ENCRYPTIONKEY` for Kibana (required for rules) |
| Drill | `scripts/ops/redis-drill.sh` | stops Redis, waits for the alert, starts Redis, waits for the recovery, prints the time of each step |
| Release steps | `docs/RELEASE.md` | migration order, health check after a deploy, rollback |

| Alert | Rule |
|---|---|
| p95 latency | minimum of `p95_ms` over 5 minutes above 1000 ms (every sample of the 5 minutes is slow) |
| 5xx spike | more than 10 server errors in 5 minutes |
| MySQL down / Redis down | `mysql_up` / `redis_up` below 1 within 2 minutes |
| Deadlocks | `mysql_deadlocks_delta` above 0 within 5 minutes |
| Backup too old | `backup_age_h` above 26 |
| Replica lag | `replica_lag_s` above 30 |

## 2. Why these choices
- The health data goes into its own indexes (`souqly-health-*`, `-routes-*`, `-stores-*`) so every rule is a plain Index threshold rule
  on one index; no query language is needed and it works with the free license.
- When the API itself is down the collector falls back to its own MySQL and Redis checks, so "down" is still reported.
- Deadlocks and replica lag need the MySQL privileges `PROCESS` and `REPLICATION CLIENT`; without them those fields are left out
  (and the collector says so once), the rest keeps working.

## 3. Run on the demo laptop
```bash
docker compose up -d --no-deps elasticsearch kibana           # wait until http://localhost:5601 answers
npm ci --prefix server && node scripts/ops/collector.mjs &    # collector (reads server/.env)
npm start --prefix server &                                   # API with SHIP_LOGS=true in server/.env
node monitoring/traffic.mjs http://localhost:4000 120         # traffic for the panels
curl -X POST "http://localhost:5601/api/saved_objects/_import?overwrite=true" -H "kbn-xsrf: true" --form file=@monitoring/kibana-dashboard.ndjson
KIBANA_URL=http://localhost:5601 scripts/ops/create-alerts.sh
scripts/ops/redis-drill.sh                                    # alert drill, writes docs/evidence/final/t09/redis-drill-*.txt
```
Screenshots for the video: the dashboard with the tiles at 1; the Redis tile at 0 and the alerts table showing `firing`; the
same table after the restart showing `recovered`; Kibana -> Stack Management -> Rules.

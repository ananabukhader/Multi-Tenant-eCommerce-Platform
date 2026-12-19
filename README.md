# Souqly

A multi-tenant eCommerce marketplace. Many independent stores sell on one platform: shoppers browse
and buy from every store, merchants manage their own stores, and platform admins manage stores and accounts.

Built for Advanced Database Systems (10636415), An-Najah National University, Fall 2026.

## What it is
- **Shared-schema multi-tenancy.** Every row carries `tenant_id` and `store_id`; the API takes both from the logged-in
  account, never from the request, and every merchant query filters on them.
- **Real data volume.** The course dataset (`shopdb`, 1.2M orders and 8.8M events; `shopdb_full`, about 50M rows) is used
  unchanged; our own tables live in a separate database, `souqly_app`.
- **Database topics, each with a script and evidence:** indexing and query analysis (T01/T02), transactions and locking
  (T04/T05), partitioning (T06), backup and point-in-time recovery (T07), replication (T08), monitoring and alerts (T09),
  tenant sharding, Elasticsearch search and a Kibana dashboard.

## Architecture
```
                         React client (Vite, :5173)
                                   |  /api
                                   v
                      Express API (Node 22, :4000)
        modules: auth, admin, catalog, search, cart, orders, merchant
             |             |               |                |
             v             v               v                v
   MySQL 8 (primary)    Redis 7      Elasticsearch 8     request logs
   shopdb / shopdb_full sessions,    product search      (souqly-logs-*)
   souqly_app           carts        + log index                |
        |   \                                                    v
        |    +--> shard 1 (optional MySQL, tenants moved by script)   collector -> souqly-health-*
        |                                                          \-> Kibana dashboard + alert rules
        +--> binary log -> backup scripts (full dump, binlog archive, PITR)
```
The API loads every folder in `server/src/modules/` (routes, optional event subscribers). Shared infrastructure is in
`server/src/core/` (database pool, Redis, Elasticsearch, logging, errors, events).

## Requirements
| Tool | Version |
|---|---|
| OS | Windows 11 with WSL2 Ubuntu 24.04 (or any Linux) |
| MySQL | 8.4 (the lab used 8.0); the course kit user `db102` as admin and the `app` user for the API |
| Redis | 7 |
| Node.js | 22 or newer |
| Docker | for Elasticsearch 8 and Kibana 8 (about 1.5 GB of RAM); optional if you skip search and Kibana |

Recommended for the full dataset: 8 GB RAM, of which at least 6 GB for WSL (`%UserProfile%\.wslconfig`: `memory=6GB`).

## Project structure
```
server/             Express API: src/core (shared), src/modules/<feature>
client/             React SPA: src/core (shared UI), src/features/<feature>
db/migrations/      souqly_app tables, indexes of the course schema (004), tenant shards (005, 006, sharding bonus only), 007 partitioning of `events`; 008 `order_search_by_city` index (apply after 004, before 007)
docs/               API_CONTRACT.md, schema.sql, RELEASE.md, evidence/final/<objective>/
scripts/            perf, concurrency, sharding, speed, backup, ops (and replication when added)
monitoring/         Kibana dashboard export, traffic generator, README
postman/            one collection per team member (newman)
docker-compose.yml  Redis, Elasticsearch and Kibana for local development
```

## Set up from zero
### 1. The dataset
Load the course kit (`db102-capstone-kit`, **seed 42**). The lab scale creates `shopdb` (about 14.4M rows, 20-35 minutes);
the scale-1 load creates `shopdb_full` (about 50M rows, several hours; do it once and keep the machine awake). Follow the
kit README (`scripts/setup.sh`, then `scripts/load.sh`). Check:
```bash
mysql -u db102 -p -e "SELECT COUNT(*) FROM shopdb.orders"        # 1,200,000 for the lab scale
```

### 2. Database objects, in this order
```bash
mysql -u db102 -p < db/migrations/000_create_souqly_app.sql
mysql -u db102 -p souqly_app < db/migrations/001_souqly_app_tables.sql
mysql -u db102 -p souqly_app < db/migrations/002_checkout_idempotency.sql     # required: checkout fails without 002 and 003
mysql -u db102 -p souqly_app < db/migrations/003_checkout_cart_cleanup.sql
mysql -u db102 -p < db/migrations/004_indexes.sql          # only AFTER the T01 baseline measurement, see T01/T02
mysql -u db102 -p < db/migrations/008_orders_city.sql      # order_search_by_city index, after 004 and before 007
# 007 partitioning of events: see "T06" below (API idle, then ALTER TABLE events FORCE)
# 005 and 006 are only for the sharding bonus; skip them if you do not run a second MySQL instance
mysql -u db102 -p souqly_app < db/migrations/005_tenant_shards.sql
mysql -u db102 -p souqly_app < db/migrations/006_shard_directory.sql
```
Apply only the missing ones. Migrations 002 and 003 are required for checkout; 005 and 006 are only for the sharding bonus. Migration 003 is not repeatable. `004_indexes_down.sql` removes the six indexes of 004.
Passing `-p` makes MySQL ask for the password; never put it in a file.

### 3. Redis, Elasticsearch, Kibana
```bash
docker compose up -d                       # redis, elasticsearch, kibana
# or only the search stack: docker compose up -d --no-deps elasticsearch kibana   (run Redis from WSL)
```
Kibana: <http://localhost:5601>, Elasticsearch: <http://localhost:9200>.

### 4. The API
```bash
cd server
cp .env.example .env          # set MYSQL_PASSWORD (the app user) and SESSION_SECRET; .env is never committed
npm install
npm run seed:dev-accounts     # test logins (safe to re-run)
npm run reindex               # fills the Elasticsearch product index
npm run dev                   # http://localhost:4000/api/health
```
On Windows with MySQL/Redis inside WSL, use `127.0.0.1` instead of `localhost` in `server/.env`.

### 5. The web client
```bash
cd client && npm install && npm run dev      # http://localhost:5173 (proxies /api to :4000)
```

### Test accounts
Created by `npm run seed:dev-accounts`; they exist only on a development database. The shared development password is set by
the seed script (see `server/scripts/seed-dev-accounts.js`); do not reuse it anywhere.

| Role | Email |
|---|---|
| admin | `admin@souqly.test` |
| merchant | `merchant<tenantId>@souqly.test`, one per tenant (e.g. `merchant1@souqly.test` for stores 1 and 181) |
| customer | the 5 customers with the most orders in the dataset (the script prints their emails) |

New customers can register at `/register`. After 5 failed sign-ins an email is locked for 15 minutes; to unlock it in
development: `redis-cli del login_fail:<email>`. With `DEV_AUTH=true` (never in production) a request can act as any user
with the header `X-Dev-User: <role>:<accountId>[:<tenantId>:<storeId>]`.

### Run the tests
There is no unit-test runner. The checks are the Postman collections (newman) and the scripted runs below:
```bash
cd postman && for f in *.postman_collection.json; do npx newman run "$f"; done      # API running on :4000
```

## Run each objective
Every script saves its measurement as a text file in `docs/evidence/final/<objective>/` (command, output, date, machine, MySQL
version, buffer pool, row counts). Use `MYSQL_USER=<admin> MYSQL_PWD=...` on the command line, never in a file.
`INDEX.md` in that folder maps each objective to its evidence and its video minute.

### T01 and T02: slow queries, indexes (`scripts/perf`)
```bash
MYSQL_USER=db102 MYSQL_PWD='<password>' scripts/perf/run-full.sh baseline     # before migration 004: workload, top-10, EXPLAIN ANALYZE, write cost, sizes
mysql -u db102 -p < db/migrations/004_indexes.sql
MYSQL_USER=db102 MYSQL_PWD='<password>' scripts/perf/run-full.sh after        # the same runs with the six indexes
```
Expected: `baseline` shows a few queries on `orders`/`events` with p95 of seconds and timeouts in the workload; `after` shows the
same queries with p95 of milliseconds, no timeouts, and the extra write cost of the indexes (`write-cost`). Set `DURATION=20`
for a quick check, `TARGET=full` for `shopdb_full` (when the kit supports it).

### T04 and T05: transactions and concurrency
```bash
cd server && T05_LOCAL_TEST=1 node ../scripts/concurrency/workers.mjs 50 60
```
Expected: 50 workers for 60 s of checkouts and cancellations; SQL checks for stock, order items and payments pass; deadlocks
retried (error 1213). Results: `docs/evidence/final/t05/`. Full dataset ([`workers-demo.txt`](docs/evidence/final/t05/workers-demo.txt)): 50 workers, 60 s, 10,351 orders, 5,152 cancelled, all invariants PASS.

### T06: partitioning of `events` (migration 007)
Order: after 004 and after 008 (the `order_search_by_city` index). Run it with the API idle: the table is rebuilt and writes are blocked (reads still work).
```bash
mysql -u db102 -p < db/migrations/007_partition_events.sql                           # 33 monthly partitions, 447 s on the demo machine
mysql -u db102 -p -e "ALTER TABLE shopdb.events FORCE, ALGORITHM=INPLACE, LOCK=NONE"  # rebuilds the indexes compactly, 329 s
mysql -u db102 -p < db/migrations/007_partition_events_down.sql                      # rollback
MYSQL_PWD='<password>' scripts/partitioning/events-benchmark.sh <label>              # before | after | after-rebuild
MYSQL_PWD='<password>' scripts/partitioning/drop-vs-delete.sh                        # DELETE against DROP PARTITION
```
Key numbers (full dataset, `events` = 30.8M rows; details and all queries in [t06/README.md](docs/evidence/final/t06/README.md)):

| Result | Number | Evidence |
|---|---|---|
| 30-day report (events per day) | 5,308 ms -> 1,225 ms, reads 3 of 33 partitions | [before](docs/evidence/final/t06/before-explain-20261219T122023Z.txt), [after rebuild](docs/evidence/final/t06/after-rebuild-explain-20261219T125312Z.txt) |
| One month by type | 5,209 ms -> 979 ms | same two files |
| Remove one month (1,407,366 rows) | `DROP PARTITION` 1.03 s against `DELETE` 28.4 s | [drop-vs-delete](docs/evidence/final/t06/drop-vs-delete-20261219T124154Z.txt) |
| Integrity | snapshot before and after identical (row count 30,823,254, checksums, counts per month and type) | [before](docs/evidence/final/t06/before-explain-20261219T122023Z.txt), [after rebuild](docs/evidence/final/t06/after-rebuild-explain-20261219T125312Z.txt) |
| Trade-off | abandoned checkouts 91 ms -> 687 ms: a lookup by `session_id` cannot be pruned and probes all 33 partitions | [after](docs/evidence/final/t06/after-explain-20261219T123607Z.txt) |

### Index `order_search_by_city` (migration 008)
`db/migrations/008_orders_city.sql` (rollback: `008_orders_city_down.sql`). Lab measurement, before and after (medians): city 'Nablus' 326 ms -> 0.0342 ms, 'Shannonberg' 14.5 ms -> 0.419 ms; the 20,000-row insert goes 886 ms -> 1,147 ms. Evidence: [`round2-city-20261219T180627Z.txt`](docs/evidence/final/t02/round2-city-20261219T180627Z.txt) (Lab data, not the full dataset).

### Sharding (`scripts/sharding`)
```bash
cd server && SHARD1_MYSQL_PASSWORD='<password>' node ../scripts/sharding/move-tenant.mjs 9
```
Copies and verifies one tenant to the second MySQL instance (run with application writes paused); set `SHARDING_ENABLED=true`
to route by tenant. Results: `docs/evidence/final/sharding/`.

### T07: backup and point-in-time recovery (`scripts/backup`)
```bash
sudo scripts/backup/enable-binlog-gtid.sh      # binary log ROW, GTID on, sync_binlog=1, 7-day retention (restarts MySQL)
sudo scripts/backup/install-cron.sh            # daily full backup 02:00, binlog archive every 15 minutes
MYSQL_USER=db102 MYSQL_PWD='<password>' MYSQL_HOST=127.0.0.1 scripts/backup/pitr-drill.sh   # backup -> mistake (price = 0) -> find it in the binlog -> restore -> prices back
scripts/backup/schedule-evidence.sh            # crontab, run log, checksums
```
Expected: the drill ends with `RESULT prices restored exactly: YES` and `6 of 6` orders still present, with every step timed.
See `scripts/backup/pitr-drill.md` and `docs/evidence/final/t07/SUMMARY.md` (RPO/RTO).

### T08: replication
Scripts in `scripts/replication/` (`replica.sh`, `lag-test.sh`, `failover.sh`, `app-check.sh`); write-up and numbers in [`T08-summary.md`](docs/evidence/final/t08/T08-summary.md) (lab data): replica lag median 48 ms under a moderate load and 3,220 ms under a heavy one, failover (promotion) 254 ms.

### T09: operations, dashboard and alerts (`scripts/ops`, `monitoring`)
```bash
node scripts/ops/collector.mjs &                                   # health samples every 15 s -> Elasticsearch
node monitoring/traffic.mjs http://localhost:4000 120              # demo traffic
curl -X POST "http://localhost:5601/api/saved_objects/_import?overwrite=true" -H "kbn-xsrf: true" --form file=@monitoring/kibana-dashboard.ndjson
KIBANA_URL=http://localhost:5601 scripts/ops/create-alerts.sh      # six alert rules
scripts/ops/redis-drill.sh                                         # stop Redis -> alert fires -> start Redis -> recovers
```
Expected: the dashboard **Souqly platform health** shows the status tiles at 1; during the drill the Redis tile goes to 0 and the
alerts table shows `firing`, then `recovered`. See `monitoring/README.md` and `docs/evidence/final/t09/SUMMARY.md`.

### Elasticsearch search and Kibana
Search results come from the product index (`npm run reindex`); with Elasticsearch stopped the storefront search shows its
unavailable state and the rest keeps working. Request logs go to `souqly-logs-*` when `SHIP_LOGS=true`.

### Shopper flow benchmark
```bash
cd server && SHOPPER_LOCAL_TEST=1 node ../scripts/speed/checkout.mjs
```
Expected: 30 sequential checkouts, checkout p95 below 1,000 ms. Results: `docs/evidence/final/speed/`.

## Results on the full dataset
Machine: demo laptop (Intel i7-12700H, 11 GB RAM given to WSL), MySQL 8.4.13, buffer pool 6.25 GB, `flush_log_at_trx_commit=1`, `sync_binlog=1`, binary log and GTID on.

| Result | Number | Evidence |
|---|---|---|
| Dataset | 50,350,095 rows (scale 0.70, seed 42): 4.2M orders, 10.1M order items, 30.8M events, 1.05M customers | [load report](docs/evidence/final/load/load-report.txt) |
| Generate + load | generated in 140 s, loaded in 330 s | [load report](docs/evidence/final/load/load-report.txt) |
| Workload, before indexes (T01) | 9 statements/s, 11 timeouts | [T01 workload](docs/evidence/final/t01/baseline-workload-20261218T222512Z.txt) |
| Workload, after indexes (T02) | 1,450 statements/s, 0 timeouts | [T02 workload](docs/evidence/final/t02/after-workload-20261218T224622Z.txt) |
| Q5 abandoned checkouts (EXPLAIN ANALYZE median) | 36,039 ms -> 109 ms | [T01 explain](docs/evidence/final/t01/baseline-explain-20261218T222512Z.txt), [T02 explain](docs/evidence/final/t02/after-explain-20261218T224622Z.txt) |
| Write cost of the indexes (20,000-row insert into `events`) | 152 ms -> 1,737 ms | [T01 write cost](docs/evidence/final/t01/baseline-write-cost-20261218T222512Z.txt), [T02 write cost](docs/evidence/final/t02/after-write-cost-20261218T224622Z.txt) |
| Storefront and search latency | p95 below 10 ms on every endpoint (highest: 9.3 ms, search for a rare word) | [storefront timings](docs/evidence/final/speed/storefront.txt) |
| Search tenant isolation | 600 searches (200 stores x 3 queries), 0 leaks | [Elasticsearch evidence](docs/evidence/final/es/es-evidence.txt) |

## Still pending (to be filled in by the owners; each item names the script and the evidence folder)
| Item | Script / file | Evidence folder |
|---|---|---|
| Sharding at full size | `cd server && SHARD1_MYSQL_PASSWORD='<password>' node ../scripts/sharding/move-tenant.mjs <tenant>` | `docs/evidence/final/sharding/` |
| Merchant dashboard speed on the full dataset | merchant endpoints (Postman `nour.postman_collection.json`) | `docs/evidence/final/speed/` |
| T07 and T09 on the demo laptop | `scripts/backup/pitr-drill.sh`, `scripts/ops/redis-drill.sh` | `docs/evidence/final/t07/`, `docs/evidence/final/t09/` |

## Release
`docs/RELEASE.md`: migration order, health check after a deploy, rollback.

## Troubleshooting
| Symptom | Fix |
|---|---|
| `/api/health` shows `redis: down` | start Redis (`sudo service redis-server start`); with Docker, `docker compose up -d redis` |
| API cannot reach MySQL from Windows | use `127.0.0.1`, not `localhost`, in `server/.env`; check `MYSQL_PASSWORD` for the `app` user |
| Login says locked | `redis-cli del login_fail:<email>` |
| WSL: `HCS_E_HYPERV_NOT_INSTALLED` | run `bcdedit /set hypervisorlaunchtype auto` as administrator, reboot (and enable virtualization in the BIOS) |
| MySQL restarts when WSL is idle | keep one WSL session open during measurements (`wsl -- sleep 86400`); counters in `performance_schema` are lost on a restart |
| Elasticsearch exits at start | give WSL/Docker more memory (`memory=6GB` in `.wslconfig`); the compose file uses a 512 MB heap |
| Kibana rules cannot be created | Kibana needs `XPACK_ENCRYPTEDSAVEDOBJECTS_ENCRYPTIONKEY` (set in `docker-compose.yml`); recreate the container after changing it |
| `run-full.sh` refuses to run | the state of migration 004 does not match the mode; roll back with `004_indexes_down.sql` or set `FORCE=1` |
| Windows line endings break a `.sh` script | `git config core.autocrlf input` and check out again (`.gitattributes` keeps scripts on LF) |

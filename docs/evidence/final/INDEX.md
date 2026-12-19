# Evidence index

One row per objective: the script that produces the evidence, the evidence itself, and the minute of the video where it is shown.
Every evidence file is plain text with the command, the full output, the date, the machine (CPU, RAM given to WSL), the MySQL
version, the buffer pool and the row counts. `Lab` = the course lab dataset (`shopdb`) on the development laptop;
`Demo` = the full dataset on the demo laptop. A cell marked *to add* is produced by running the listed command on the demo laptop.

| Objective | Script / command | Evidence | Video |
|---|---|---|---|
| Dataset load | `scripts/load.sh` of the course kit (scale 0.70, seed 42) | [`load/load-report.txt`](load/load-report.txt): 50,350,095 rows loaded in 330 s on MySQL 8.4.13 (Demo) | 0:00-1:00 |
| Intro | | | 0:00-1:00 |
| Shopper flow and speed | `cd server && SHOPPER_LOCAL_TEST=1 node ../scripts/speed/checkout.mjs` | `speed/README.md`, `speed/checkout-local.txt` (Lab); `speed/checkout.txt` *to add* (Demo) | 1:00-2:30 |
| Merchant dashboard | Postman `nour.postman_collection.json` | `docs/NOUR_MERCHANT_REPORT.md` | 2:30-4:00 |
| Tenant isolation | Postman `yaman.postman_collection.json` (merchant of store 1 gets 404 on another store's order) | `sharding/README.md` (isolation check) | 4:00-4:30 |
| Speed (search, catalog) | Postman `anan.postman_collection.json` | `speed/README.md`, [`speed/storefront.txt`](speed/storefront.txt) (all p95 below 10 ms, Demo) | 4:30-5:00 |
| UI smoke test on the full data | manual run in the browser on the production build (`npm run build`, `npm run preview`) with the dev accounts | [`speed/ui-smoke-test-20261219.txt`](speed/ui-smoke-test-20261219.txt): 50M-row data (Demo): storefront, search with a misspelling, cart, checkout, order history, merchant order status and price edit with live Elasticsearch sync; every test row removed afterwards | 4:30-5:00 |
| T01 baseline | `scripts/perf/run-full.sh baseline` | [`t01/baseline-workload-20261218T222512Z.txt`](t01/baseline-workload-20261218T222512Z.txt) (9 statements/s, 11 timeouts), [`t01/baseline-explain-20261218T222512Z.txt`](t01/baseline-explain-20261218T222512Z.txt) (Q5 36,039 ms), [`t01/baseline-write-cost-20261218T222512Z.txt`](t01/baseline-write-cost-20261218T222512Z.txt), [`t01/baseline-index-sizes-20261218T222512Z.txt`](t01/baseline-index-sizes-20261218T222512Z.txt) (Demo, 50,350,095 rows) | 5:00-6:00 |
| T02 indexes | `mysql < db/migrations/004_indexes.sql`, then `scripts/perf/run-full.sh after` | [`t02/after-workload-20261218T224622Z.txt`](t02/after-workload-20261218T224622Z.txt) (1,450 statements/s, 0 timeouts), [`t02/after-explain-20261218T224622Z.txt`](t02/after-explain-20261218T224622Z.txt) (Q5 109 ms), [`t02/after-write-cost-20261218T224622Z.txt`](t02/after-write-cost-20261218T224622Z.txt), [`t02/after-index-sizes-20261218T224622Z.txt`](t02/after-index-sizes-20261218T224622Z.txt) (Demo) | 6:00-7:00 |
| T04 transactions | `scripts/concurrency/` | `t05/README.md`, `t05/checkout-lock-reversed-local.txt` | 7:00-8:00 |
| T05 concurrency | `cd server && T05_LOCAL_TEST=1 node ../scripts/concurrency/workers.mjs 50 60` | `t05/workers-local.txt` (Lab); Demo run *to add* | 8:00-9:00 |
| T06 partitioning | `db/migrations/007_partition_events.sql`, `scripts/partitioning/events-benchmark.sh`, `scripts/partitioning/drop-vs-delete.sh` | [`t06/README.md`](t06/README.md): 30-day report 5,308 -> 1,225 ms, `DROP PARTITION` 1.03 s vs `DELETE` 28.4 s, abandoned checkouts 91 -> 687 ms; files [`before`](t06/before-explain-20261219T122023Z.txt), [`after`](t06/after-rebuild-explain-20261219T125312Z.txt), [`drop-vs-delete`](t06/drop-vs-delete-20261219T124154Z.txt) (Demo) | 9:00-9:45 |
| Sharding | `cd server && SHARD1_MYSQL_PASSWORD=... node ../scripts/sharding/move-tenant.mjs 9` | `sharding/README.md`, `sharding/copy-tenant-9-local.txt` | 9:45-10:30 |
| T07 backup and PITR | `MYSQL_USER=<admin> MYSQL_PWD=... MYSQL_HOST=127.0.0.1 scripts/backup/pitr-drill.sh`, `scripts/backup/schedule-evidence.sh` | `t07/SUMMARY.md`, [`t07/pitr-drill-20261219T135127Z.txt`](t07/pitr-drill-20261219T135127Z.txt) (Demo: RTO 112 s for products + orders, drill total 243 s, RPO 0), [`t07/pitr-drill-20261217T201859Z.txt`](t07/pitr-drill-20261217T201859Z.txt) and `t07/schedule-*.txt` (Lab) | 10:30-12:00 |
| T08 replication | `scripts/replication/` (pending) | `t08/` *pending* | 12:00-13:00 |
| T09 health and alerts | `scripts/ops/collector.mjs`, `scripts/ops/create-alerts.sh`, `scripts/ops/redis-drill.sh` | `t09/SUMMARY.md`, [`t09/redis-drill-20261219T141554Z.txt`](t09/redis-drill-20261219T141554Z.txt) and its [alert documents](t09/redis-drill-20261219T141554Z-alert-documents.txt) (Demo): alert firing about 36 s after Redis was stopped, recovered about 138 s after it was started (2-minute rule window) | 13:00-14:30 |
| Elasticsearch and Kibana | `docker compose up -d`, `npm run reindex`, import `monitoring/kibana-dashboard.ndjson` | `monitoring/README.md`, [`es/es-evidence.txt`](es/es-evidence.txt) (600 searches, 0 leaks), [`es/reindex.txt`](es/reindex.txt), dashboard on screen | 13:00-14:30 |
| Closing | | `docs/RELEASE.md` | 14:30-15:00 |

Migration numbers: 004 indexes, 005 and 006 sharding, 007 partitioning of `events` (merged), 008 `order_search_by_city` index (pending).

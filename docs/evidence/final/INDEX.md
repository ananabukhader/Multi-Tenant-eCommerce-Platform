# Evidence index

One row per objective: the script that produces the evidence, the evidence itself, and the minute of the video where it is shown.
Every evidence file is plain text with the command, the full output, the date, the machine (CPU, RAM given to WSL), the MySQL
version, the buffer pool and the row counts. `Lab` = the course lab dataset (`shopdb`) on the development laptop;
`Demo` = the full dataset on the demo laptop. A cell marked *to add* is produced by running the listed command on the demo laptop.

| Objective | Script / command | Evidence | Video |
|---|---|---|---|
| Intro | | | 0:00-1:00 |
| Shopper flow and speed | `cd server && SHOPPER_LOCAL_TEST=1 node ../scripts/speed/checkout.mjs` | `speed/README.md`, `speed/checkout-local.txt` (Lab); `speed/checkout.txt` *to add* (Demo) | 1:00-2:30 |
| Merchant dashboard | Postman `nour.postman_collection.json` | `docs/NOUR_MERCHANT_REPORT.md` | 2:30-4:00 |
| Tenant isolation | Postman `yaman.postman_collection.json` (merchant of store 1 gets 404 on another store's order) | `sharding/README.md` (isolation check) | 4:00-4:30 |
| Speed (search, catalog) | Postman `anan.postman_collection.json` | `speed/README.md` | 4:30-5:00 |
| T01 baseline | `scripts/perf/run-full.sh baseline` | `t01/baseline-workload-*.txt`, `t01/baseline-explain-*.txt`, `t01/baseline-write-cost-*.txt`, `t01/baseline-index-sizes-*.txt` *to add* (Demo) | 5:00-6:00 |
| T02 indexes | `mysql < db/migrations/004_indexes.sql`, then `scripts/perf/run-full.sh after` | `t02/after-*.txt` *to add* (Demo) | 6:00-7:00 |
| T04 transactions | `scripts/concurrency/` | `t05/README.md`, `t05/checkout-lock-reversed-local.txt` | 7:00-8:00 |
| T05 concurrency | `cd server && T05_LOCAL_TEST=1 node ../scripts/concurrency/workers.mjs 50 60` | `t05/workers-local.txt` (Lab); Demo run *to add* | 8:00-9:00 |
| T06 partitioning | planned migration (next free number: 007) | `t06/` *to add* | 9:00-9:45 |
| Sharding | `cd server && SHARD1_MYSQL_PASSWORD=... node ../scripts/sharding/move-tenant.mjs 9` | `sharding/README.md`, `sharding/copy-tenant-9-local.txt` | 9:45-10:30 |
| T07 backup and PITR | `sudo scripts/backup/pitr-drill.sh`, `sudo scripts/backup/schedule-evidence.sh` | `t07/SUMMARY.md`, `t07/pitr-drill-*.txt`, `t07/schedule-*.txt` (Lab); Demo run *to add* | 10:30-12:00 |
| T08 replication | `scripts/replication/` (planned) | `t08/` *to add* | 12:00-13:00 |
| T09 health and alerts | `scripts/ops/collector.mjs`, `scripts/ops/create-alerts.sh`, `sudo scripts/ops/redis-drill.sh` | `t09/SUMMARY.md`, `t09/redis-drill-*.txt` *to add* (Demo) | 13:00-14:30 |
| Elasticsearch and Kibana | `docker compose up -d`, `npm run reindex`, import `monitoring/kibana-dashboard.ndjson` | `monitoring/README.md`, dashboard on screen | 13:00-14:30 |
| Closing | | `docs/RELEASE.md` | 14:30-15:00 |

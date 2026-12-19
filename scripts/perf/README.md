# scripts/perf: performance measurements (T01 / T02)

Bash scripts that measure the slow-query ranking, the plans, the write cost and the index sizes, and save each measurement as a text file in `docs/evidence/final/<area>/` with a header (date, command, CPU, RAM given to WSL, MySQL version, buffer pool, row counts). They run inside WSL (Ubuntu) and need the `mysql` client and the course kit (`~/db102-capstone-kit`, or `KIT_DIR`).

The password is read from `MYSQL_PWD` and is never written to a file (evidence files show `MYSQL_PWD=***`). Pass it per command.

| Script | What it does |
|---|---|
| `run-full.sh baseline\|after` | the whole run: workload + ranking, EXPLAIN ANALYZE, write cost, index sizes. `baseline` = before migration 004 (`docs/evidence/final/t01/`), `after` = once `db/migrations/004_indexes.sql` is applied (`docs/evidence/final/t02/`). Refuses to run if the indexes do not match the mode (`FORCE=1` overrides). |
| `baseline.sh <area> [label]` | resets `performance_schema` digests, runs the kit workload (4 threads, 300 s), prints the top-10 by total time (calls, total, avg, rows examined, p95), statements/s and timeouts, then the kit ranking (`sql/analysis.sql`) |
| `explain-top10.sh <area> [label]` | `EXPLAIN` and `EXPLAIN ANALYZE` of the ten ranked queries, 3 runs, median, plans saved |
| `write-cost.sh <area> [label]` | 20,000-row `INSERT ... SELECT` into `events` and `orders` inside a transaction that is rolled back, 1 warm-up + 3 runs, median |
| `index-sizes.sql` | table sizes, size of every index, index definitions |

Example (full dataset, demo machine):

```
MYSQL_USER=<admin> MYSQL_PWD='<password>' scripts/perf/run-full.sh baseline
mysql -u <admin> -p < db/migrations/004_indexes.sql
MYSQL_USER=<admin> MYSQL_PWD='<password>' scripts/perf/run-full.sh after
```

Settings (environment): `MYSQL_HOST` (127.0.0.1), `MYSQL_TCP_PORT` (3306), `MYSQL_DB` (shopdb), `KIT_DIR`, `THREADS` (4), `DURATION` (300; use 20 for a quick test), `TARGET` (passed to the kit as `--target` when the kit supports it, for example `full`), `ROW_COUNTS=estimate` (skip the exact `COUNT(*)` of the big tables), `RUNS` (3).

Notes
- Run one measurement at a time; the machine should be otherwise idle. Keep one WSL session open for the whole run: if WSL restarts MySQL, the in-memory counters are lost (the script warns when the server uptime is shorter than the run).
- Exact row counts scan the big tables; on the full dataset that takes a while, so the runner counts once and shares the result.
- The write-cost inserts are rolled back, but they use up auto-increment values, so ids have gaps afterwards.

# T06: Partitioning of `events`

Migration `db/migrations/007_partition_events.sql` (rollback: `007_partition_events_down.sql`).
Measured on the demo machine: Intel i7-12700H (20 logical CPUs), 11 GB RAM visible to WSL, MySQL 8.4.13,
InnoDB buffer pool 6.3 GB, full dataset (`events` = 30,823,254 rows).

## 1. What is partitioned and why

`events` is the table where partitioning pays off:

- It is the largest table (30.8M rows, about 3.4 GB of data and 4.8 GB of indexes).
- Rows are only appended; they are never updated.
- It has no foreign keys (checked in `information_schema.referential_constraints`: none to or from `events`).
- The reports read it by time window (last 7 days, last 30 days, one month).
- Old months can be removed without scanning: `DROP PARTITION` instead of a `DELETE` of millions of rows.

`orders` was not chosen: its rows change status during their life and are referenced by `order_items` and `payments`.

## 2. Design

- `PARTITION BY RANGE (TO_DAYS(occurred_at))`, one partition per month: `p202408` ... `p202703` (32 months)
  plus `pmax` for later dates, 33 partitions in total. The data covers 2024-08-31 to 2026-09-12; the 23,259 rows
  in `p202612` were written by the workload scripts of the earlier measurements.
- Primary key changes from `(id)` to `(id, occurred_at)`: MySQL requires the partitioning column in every
  unique key. `id` is still `AUTO_INCREMENT`.
- The three indexes of migration 004 (`ix_events_session`, `ix_events_store_time`, `ix_events_product`) are kept.
  Each one is now local to a partition.
- `EXPLAIN` always lists `p202408` (32 rows) next to the partitions that match: for `TO_DAYS()` MySQL keeps the lowest
  partition in the plan because the function returns `NULL` for invalid dates. It holds almost nothing, so it costs nothing.

## 3. How to apply and roll back

```bash
# run with the API idle: the table is rebuilt and writes are blocked (reads still work)
mysql -u db102 -p < db/migrations/007_partition_events.sql                           # 447 s on the demo machine
mysql -u db102 -p -e "ALTER TABLE shopdb.events FORCE, ALGORITHM=INPLACE, LOCK=NONE"  # 329 s, rebuilds the indexes compactly
# rollback (restores PRIMARY KEY (id), removes the partitions; rebuilds the table again)
mysql -u db102 -p < db/migrations/007_partition_events_down.sql
```

The second command is needed: the first one fills the indexes row by row and leaves them loose (secondary indexes
grew from 4,486 MB to 7,443 MB); the rebuild brings them back to 4,760 MB (see section 5).
Both migration files were first tried on an empty scratch copy of the table (up, rows routed to the right partitions,
pruning in `EXPLAIN`, down). The rollback was not run on the full 30.8M-row table.

## 4. Results

`scripts/partitioning/events-benchmark.sh <before|after|after-rebuild>`: `EXPLAIN` and `EXPLAIN ANALYZE`, one warm-up run
that is not counted, then 3 runs, median. Parameters are the same as `scripts/perf/explain-top10.sh`
(store 1, product 1, anchor date 2026-09-13).

| Query | Before (ms) | After (ms) | Change | Partitions read after |
|---|---:|---:|---|---|
| E1 events of one session (`session_id`) | 0.038 | 0.602 | 16x slower, still under 1 ms | all 33 |
| E2 store 1, last 7 days, by type | 26.4 | 30.8 | about the same | 9 |
| E3 product view funnel (`product_id`) | 84.4 | 68.3 (*) | about the same | all 33 |
| E4 abandoned checkouts (7 days + lookup by session) | 90.7 | 687 | 7.6x slower, still under 1 s | 9 + all 33 for the lookup |
| E5 events per day, last 30 days | 5,308 | 1,225 | **4.3x faster** | 3 |
| E6 events of one month, by type | 5,209 | 979 | **5.3x faster** | 2 |

(*) The benchmark run itself measured 175 ms for E3 with a wide spread (147, 219, 175 ms): noise on the host.
`e3-recheck.txt` repeats only this query 12 times: median 68.3 ms, minimum 64.5, maximum 158.
Right after the migration, before the rebuild, the numbers were the same within noise
(E1 0.47, E2 31.7, E3 81.1, E4 720, E5 1,243, E6 909 ms).

**Integrity.** The snapshot taken before and after is identical (the `diff` of the two sections is empty): row count
30,823,254, `SUM(id)`, `SUM(CRC32(session_id))`, `SUM(CRC32(event_type))`, `SUM(product_id)`, minimum and maximum
`occurred_at`, and the row counts per month and per `event_type`.

## 5. Size

| | Before (T02) | After 007 | After the rebuild |
|---|---:|---:|---:|
| Data (PRIMARY) | 2,978 MB | 2,994 MB | 3,419 MB |
| `ix_events_session` | 1,822 | 3,372 | 1,832 |
| `ix_events_product` | 1,797 | 3,102 | 2,051 |
| `ix_events_store_time` | 867 | 969 | 877 |
| Secondary indexes | 4,486 | 7,443 | 4,760 |
| Total | 7,464 | 10,437 | 8,179 (+9.6%) |

Source: `mysql.innodb_index_stats`, the same one used by `scripts/perf/index-sizes.sql`.

## 6. Removing old data: `DELETE` against `DROP PARTITION`

`scripts/partitioning/drop-vs-delete.sh` works on a scratch database. It copies three months (2026-01 to 2026-03,
4,337,081 rows) into a table without partitions (primary key `(id)`, as before) and into a partitioned one, and removes January from both.
`shopdb` is only read.

| | Time | Rows removed |
|---|---:|---:|
| `DELETE ... WHERE occurred_at >= '2026-01-01' AND occurred_at < '2026-02-01'` | 28.446 s | 1,407,366 |
| `ALTER TABLE ... DROP PARTITION p202601` | 1.031 s | 1,407,366 |

`DROP PARTITION` is 28 times faster. Both tables end with the same 2,929,715 rows. The plan of the `DELETE` is a full
scan (`type: ALL`, about 4.2M rows) because no index starts with `occurred_at`, so on the full table the gap is larger.

## 7. Trade-offs

- A lookup by `session_id` or `product_id` cannot be pruned: it probes the 33 partitions. A single lookup costs
  fractions of a millisecond (E1), but E4 repeats it 6,657 times, so it goes from 91 ms to 687 ms.
- Queries with a time range but no `store_id` read the covering index of each matching partition (E5, E6); an index
  starting with `occurred_at` would make them faster still, but that is a different change.
- The primary key no longer enforces that `id` alone is unique; it is unique in practice because `id` is `AUTO_INCREMENT`.
- Partitions have to be maintained: add the next month before `pmax` starts to fill, and drop the months that are no longer needed.
  ```sql
  ALTER TABLE events REORGANIZE PARTITION pmax INTO (
    PARTITION p202704 VALUES LESS THAN (TO_DAYS('2027-05-01')),
    PARTITION pmax VALUES LESS THAN MAXVALUE);
  ALTER TABLE events DROP PARTITION p202408;
  ```
- Other layouts were considered and not measured: quarterly partitions (about 12) would cut the number of probes
  for E1 and E4 but prune less well for E5 and E6; hash partitioning on `session_id` would prune the lookups but lose all
  pruning by time. Monthly range partitions follow the way the data is reported and removed.

## 8. Evidence (`docs/evidence/final/t06/`)

| File | Content |
|---|---|
| `before-explain-20261219T122023Z.txt` | plans, 3 timed runs per query, integrity snapshot, before 007 |
| `migration-007-up.txt` | the migration: command, date, machine, 447 s, the 33 partitions with their rows |
| `after-explain-20261219T123607Z.txt` | same benchmark right after 007 |
| `rebuild-indexes.txt` | `ALTER TABLE events FORCE`: 329 s, index sizes before and after |
| `after-rebuild-explain-20261219T125312Z.txt` | same benchmark on the final state |
| `e3-recheck.txt` | 12 runs of E3 |
| `drop-vs-delete-20261219T124154Z.txt` | `DELETE` against `DROP PARTITION` |

To repeat the measurement: `MYSQL_PWD=<password> scripts/partitioning/events-benchmark.sh <label>` and
`MYSQL_PWD=<password> scripts/partitioning/drop-vs-delete.sh` (nothing else should use the database while they run).

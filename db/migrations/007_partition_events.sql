-- Migration 007: range-partition the append-only `events` table by month (T06).
--
-- Why events: it is the largest table (about 30.8M rows, 3 GB of data and 4.5 GB of indexes), rows are only
-- inserted (never updated), it has no foreign keys, and the reports filter on `occurred_at`. Old months can be
-- removed with DROP PARTITION (instant) instead of a DELETE that scans and logs millions of rows.
--
-- What changes:
--   * PRIMARY KEY (id) becomes (id, occurred_at): MySQL requires every unique key to contain the partitioning
--     column. `id` stays AUTO_INCREMENT, so ids are still unique in practice.
--   * PARTITION BY RANGE (TO_DAYS(occurred_at)): one partition per month from 2024-08 to 2027-03, plus `pmax`
--     for everything later. The three indexes of migration 004 stay; they become local to each partition.
--
-- Trade-off (measured in docs/evidence/final/t06/): queries that filter by occurred_at read only the matching
-- partitions, but a lookup by session_id or product_id cannot be pruned and probes every partition.
--
-- How it runs: changing the partitioning rebuilds the whole table (ALGORITHM=COPY, the only choice MySQL has here),
-- which blocks writes (reads still work) while it runs. If it fails, the original table is left as it was.
-- Run it with the API idle. Roll back with 007_partition_events_down.sql.
--
-- Maintenance (not part of this migration):
--   add a month:    ALTER TABLE events REORGANIZE PARTITION pmax INTO (
--                     PARTITION p202704 VALUES LESS THAN (TO_DAYS('2027-05-01')),
--                     PARTITION pmax VALUES LESS THAN MAXVALUE);
--   drop old data:  ALTER TABLE events DROP PARTITION p202408;
--
-- Usage: mysql -u db102 -p < db/migrations/007_partition_events.sql   (after 004, and after 008 on the demo machine)
USE shopdb;

ALTER TABLE events
  DROP PRIMARY KEY,
  ADD PRIMARY KEY (id, occurred_at)
  PARTITION BY RANGE (TO_DAYS(occurred_at)) (
  PARTITION p202408 VALUES LESS THAN (TO_DAYS('2024-09-01')),
  PARTITION p202409 VALUES LESS THAN (TO_DAYS('2024-10-01')),
  PARTITION p202410 VALUES LESS THAN (TO_DAYS('2024-11-01')),
  PARTITION p202411 VALUES LESS THAN (TO_DAYS('2024-12-01')),
  PARTITION p202412 VALUES LESS THAN (TO_DAYS('2025-01-01')),
  PARTITION p202501 VALUES LESS THAN (TO_DAYS('2025-02-01')),
  PARTITION p202502 VALUES LESS THAN (TO_DAYS('2025-03-01')),
  PARTITION p202503 VALUES LESS THAN (TO_DAYS('2025-04-01')),
  PARTITION p202504 VALUES LESS THAN (TO_DAYS('2025-05-01')),
  PARTITION p202505 VALUES LESS THAN (TO_DAYS('2025-06-01')),
  PARTITION p202506 VALUES LESS THAN (TO_DAYS('2025-07-01')),
  PARTITION p202507 VALUES LESS THAN (TO_DAYS('2025-08-01')),
  PARTITION p202508 VALUES LESS THAN (TO_DAYS('2025-09-01')),
  PARTITION p202509 VALUES LESS THAN (TO_DAYS('2025-10-01')),
  PARTITION p202510 VALUES LESS THAN (TO_DAYS('2025-11-01')),
  PARTITION p202511 VALUES LESS THAN (TO_DAYS('2025-12-01')),
  PARTITION p202512 VALUES LESS THAN (TO_DAYS('2026-01-01')),
  PARTITION p202601 VALUES LESS THAN (TO_DAYS('2026-02-01')),
  PARTITION p202602 VALUES LESS THAN (TO_DAYS('2026-03-01')),
  PARTITION p202603 VALUES LESS THAN (TO_DAYS('2026-04-01')),
  PARTITION p202604 VALUES LESS THAN (TO_DAYS('2026-05-01')),
  PARTITION p202605 VALUES LESS THAN (TO_DAYS('2026-06-01')),
  PARTITION p202606 VALUES LESS THAN (TO_DAYS('2026-07-01')),
  PARTITION p202607 VALUES LESS THAN (TO_DAYS('2026-08-01')),
  PARTITION p202608 VALUES LESS THAN (TO_DAYS('2026-09-01')),
  PARTITION p202609 VALUES LESS THAN (TO_DAYS('2026-10-01')),
  PARTITION p202610 VALUES LESS THAN (TO_DAYS('2026-11-01')),
  PARTITION p202611 VALUES LESS THAN (TO_DAYS('2026-12-01')),
  PARTITION p202612 VALUES LESS THAN (TO_DAYS('2027-01-01')),
  PARTITION p202701 VALUES LESS THAN (TO_DAYS('2027-02-01')),
  PARTITION p202702 VALUES LESS THAN (TO_DAYS('2027-03-01')),
  PARTITION p202703 VALUES LESS THAN (TO_DAYS('2027-04-01')),
  PARTITION pmax VALUES LESS THAN MAXVALUE
  );

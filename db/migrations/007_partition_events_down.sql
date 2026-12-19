-- Rollback of migration 007: remove the partitioning and restore PRIMARY KEY (id).
-- Rebuilds the table (reads allowed, writes blocked while it runs).
-- Usage: mysql -u db102 -p < db/migrations/007_partition_events_down.sql
USE shopdb;

ALTER TABLE events
  DROP PRIMARY KEY,
  ADD PRIMARY KEY (id)
  REMOVE PARTITIONING;

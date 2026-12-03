-- 004: indexes for the course database `shopdb` (read paths of the 10 slowest queries).
-- Applies to shopdb only (lab). Run once, with an admin account. Not idempotent: CREATE INDEX fails if it exists.
-- Measured on the lab dataset (1.2M orders, 8.8M events); see the project report for before/after numbers.
USE shopdb;

-- orders ---------------------------------------------------------------------------------------

-- Lookup of an order by its public number (was a full scan of 1.2M rows). order_number is unique in the data.
CREATE UNIQUE INDEX uq_orders_number ON orders (order_number);

-- Per-store pages and dashboards: recent orders, orders by status, KPIs, top products.
-- Leading store_id (tenant key), then created_at for range/ORDER BY; status and total make KPI and status
-- filters covering. Because it starts with store_id it can back the foreign key, so MySQL drops the
-- implicit single-column fk_orders_store index when this one is created (see the check below).
CREATE INDEX ix_orders_store_time ON orders (store_id, created_at, status, total);

-- Platform-wide daily revenue over a date range (covering range scan).
CREATE INDEX ix_orders_created ON orders (created_at, status, total);

-- Keep the plain (store_id) index: pages that list a store's orders by id (ORDER BY id DESC, keyset on id)
-- read it in order, because InnoDB appends the primary key to every secondary index. ix_orders_store_time
-- has created_at before id, so those queries would need a filesort without it. Re-added only when missing.
SET @fk_idx_missing = (SELECT COUNT(*) = 0 FROM information_schema.statistics
                        WHERE table_schema = 'shopdb' AND table_name = 'orders' AND index_name = 'fk_orders_store');
SET @fk_idx_sql = IF(@fk_idx_missing, 'CREATE INDEX fk_orders_store ON orders (store_id)', 'DO 0');
PREPARE fk_idx_stmt FROM @fk_idx_sql;
EXECUTE fk_idx_stmt;
DEALLOCATE PREPARE fk_idx_stmt;

-- events ---------------------------------------------------------------------------------------

-- All events of one session in time order (no sort); also the lookup side of the abandoned-checkouts anti-join.
CREATE INDEX ix_events_session ON events (session_id, occurred_at);

-- Per-store clickstream over a time window, grouped by event type (covering); outer side of abandoned checkouts.
CREATE INDEX ix_events_store_time ON events (store_id, occurred_at, event_type);

-- Distinct sessions per product and event type (covering).
CREATE INDEX ix_events_product ON events (product_id, event_type, session_id);

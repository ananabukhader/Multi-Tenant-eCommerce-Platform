-- 004 down: remove the indexes added by 004_indexes.sql and leave the original single-column store_id index in place.
-- Safe to run when fk_orders_store already exists (it is only created when missing).
USE shopdb;

-- The foreign key on orders.store_id must always have an index. Make sure the original one exists
-- before ix_orders_store_time (which may be the only one backing the key) is dropped.
SET @fk_idx_missing = (SELECT COUNT(*) = 0 FROM information_schema.statistics
                        WHERE table_schema = 'shopdb' AND table_name = 'orders' AND index_name = 'fk_orders_store');
SET @fk_idx_sql = IF(@fk_idx_missing, 'CREATE INDEX fk_orders_store ON orders (store_id)', 'DO 0');
PREPARE fk_idx_stmt FROM @fk_idx_sql;
EXECUTE fk_idx_stmt;
DEALLOCATE PREPARE fk_idx_stmt;

DROP INDEX ix_orders_store_time ON orders;
DROP INDEX ix_orders_created ON orders;
DROP INDEX uq_orders_number ON orders;

DROP INDEX ix_events_product ON events;
DROP INDEX ix_events_store_time ON events;
DROP INDEX ix_events_session ON events;

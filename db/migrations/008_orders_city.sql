-- 008: orders searched by city inside one store (T02 round 2).
-- After migration 004 the top query of the workload is order_search_by_city:
--   SELECT ... FROM orders WHERE store_id = ? AND shipping_city = ? ORDER BY created_at DESC LIMIT 50
-- Equality on store_id and shipping_city, then created_at in the index order: the newest 50 rows of one city are
-- read straight from the index (no filter over the whole store, no filesort).
-- Applies to shopdb only. Run once, with an admin account. Not idempotent: CREATE INDEX fails if it exists.
-- Undo: 008_orders_city_down.sql
USE shopdb;

CREATE INDEX ix_orders_store_city_time ON orders (store_id, shipping_city, created_at);

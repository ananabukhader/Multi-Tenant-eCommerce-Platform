-- 008 down: remove the index added by 008_orders_city.sql.
-- The foreign key on orders.store_id keeps an index (fk_orders_store and ix_orders_store_time both start with store_id).
USE shopdb;

DROP INDEX ix_orders_store_city_time ON orders;

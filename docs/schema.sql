-- Course schema (shopdb / shopdb_full) reconstructed from the DB102 evidence file (kit commit 34935f0).
-- The authoritative file is sql/schema.sql in github.com/firasshakaa-najah/db102-capstone-kit.
-- DO NOT modify these tables or their indexes (the kit's verify checks them).

tenants     (id INT UNSIGNED PK, name VARCHAR(120), plan ENUM('basic','pro','enterprise'), country_code CHAR(2), created_at DATETIME)
stores      (id INT UNSIGNED PK, tenant_id INT UNSIGNED, name VARCHAR(120), slug VARCHAR(120) UNIQUE, currency CHAR(3), created_at DATETIME)
customers   (id BIGINT UNSIGNED PK, tenant_id, store_id, email VARCHAR(190), first_name VARCHAR(60), last_name VARCHAR(60),
             phone VARCHAR(30) NULL, city VARCHAR(80) NULL, country_code CHAR(2), created_at DATETIME)   UNIQUE(store_id, email)
products    (id BIGINT UNSIGNED PK, tenant_id, store_id, sku VARCHAR(40), title VARCHAR(200), category VARCHAR(60),
             price DECIMAL(10,2), stock_qty INT, is_active TINYINT(1), created_at DATETIME)          UNIQUE(store_id, sku)
orders      (id BIGINT UNSIGNED PK, tenant_id, store_id, customer_id, order_number VARCHAR(24),
             status ENUM('pending','paid','fulfilled','shipped','delivered','cancelled','refunded'),
             channel ENUM('web','mobile','pos','api'), currency CHAR(3), subtotal DECIMAL(12,2), shipping_fee DECIMAL(10,2),
             discount DECIMAL(10,2), total DECIMAL(12,2), item_count SMALLINT UNSIGNED, shipping_city VARCHAR(80) NULL,
             shipping_country CHAR(2), created_at DATETIME, updated_at DATETIME)   INDEX(store_id), INDEX(customer_id)
order_items (id BIGINT UNSIGNED PK, tenant_id, order_id, product_id, quantity SMALLINT UNSIGNED, unit_price DECIMAL(10,2),
             line_total DECIMAL(12,2))                                           INDEX(order_id), INDEX(product_id)
payments    (id BIGINT UNSIGNED PK, tenant_id, order_id, provider ENUM('card','paypal','cod','bank_transfer','wallet'),
             status ENUM('authorized','captured','failed','refunded'), amount DECIMAL(12,2), currency CHAR(3),
             provider_ref VARCHAR(64) NULL, created_at DATETIME)                  INDEX(order_id)
events      (id BIGINT UNSIGNED PK, tenant_id, store_id, customer_id NULL, session_id CHAR(32),
             event_type ENUM('page_view','product_view','search','add_to_cart','remove_from_cart','checkout_started','order_placed'),
             product_id NULL, order_id NULL, device ENUM('desktop','mobile','tablet','app'), country_code CHAR(2),
             properties JSON NULL, occurred_at DATETIME(3))                         -- PRIMARY KEY ONLY, no other index!

-- Sizes: shopdb (scale 0.2): 200 stores, 180 tenants, 12k products, 300k customers, 1.2M orders, 2.9M items, 8.8M events.
--        shopdb_full: full scale (~50M orders+events). Store 1 alone has 12% of orders.

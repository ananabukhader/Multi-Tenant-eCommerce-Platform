-- # Full DDL of shopdb and souqly_app (SHOW CREATE TABLE of every table)
-- date_utc:        2026-12-19 18:19:28
-- date_local:      2026-12-19 20:19:28 +0200
-- command:         MYSQL_USER=root MYSQL_PWD=*** MYSQL_HOST=127.0.0.1 MYSQL_DB=shopdb scripts/schema/dump-ddl.sh 
-- database:        shopdb on 127.0.0.1:3306
-- cpu:             Intel(R) Core(TM) i7-10850H CPU @ 2.70GHz, 12 logical CPUs
-- ram_given_to_wsl: 7743 MB total, 6326 MB available
-- os:              Linux 6.6.87.2-microsoft-standard-WSL2
-- mysql_version:   8.4.11
-- buffer_pool_mb:  1152
-- flush_log_at_trx_commit: 2   isolation: REPEATABLE-READ
-- server_uptime_s: 372
-- row_counts (estimate from information_schema.tables):
--   customers    298620
--   events       8553659
--   order_items  2868930
--   orders       1190900
--   payments     1189110
--   products     12090
--   stores       200
--   tenants      180
--
-- ====================== database shopdb ======================

-- shopdb.customers
CREATE TABLE `customers` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `tenant_id` int unsigned NOT NULL,
  `store_id` int unsigned NOT NULL,
  `email` varchar(190) NOT NULL,
  `first_name` varchar(60) NOT NULL,
  `last_name` varchar(60) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `city` varchar(80) DEFAULT NULL,
  `country_code` char(2) NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_customers_store_email` (`store_id`,`email`),
  CONSTRAINT `fk_customers_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=299997 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- shopdb.events
CREATE TABLE `events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `tenant_id` int unsigned NOT NULL,
  `store_id` int unsigned NOT NULL,
  `customer_id` bigint unsigned DEFAULT NULL,
  `session_id` char(32) NOT NULL,
  `event_type` enum('page_view','product_view','search','add_to_cart','remove_from_cart','checkout_started','order_placed') NOT NULL,
  `product_id` bigint unsigned DEFAULT NULL,
  `order_id` bigint unsigned DEFAULT NULL,
  `device` enum('desktop','mobile','tablet','app') NOT NULL,
  `country_code` char(2) NOT NULL,
  `properties` json DEFAULT NULL,
  `occurred_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=8800000 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- shopdb.order_items
CREATE TABLE `order_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `tenant_id` int unsigned NOT NULL,
  `order_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `quantity` smallint unsigned NOT NULL,
  `unit_price` decimal(10,2) NOT NULL,
  `line_total` decimal(12,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_items_order` (`order_id`),
  KEY `fk_items_product` (`product_id`),
  CONSTRAINT `fk_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`),
  CONSTRAINT `fk_items_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2879956 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- shopdb.orders
CREATE TABLE `orders` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `tenant_id` int unsigned NOT NULL,
  `store_id` int unsigned NOT NULL,
  `customer_id` bigint unsigned NOT NULL,
  `order_number` varchar(24) NOT NULL,
  `status` enum('pending','paid','fulfilled','shipped','delivered','cancelled','refunded') NOT NULL,
  `channel` enum('web','mobile','pos','api') NOT NULL,
  `currency` char(3) NOT NULL,
  `subtotal` decimal(12,2) NOT NULL,
  `shipping_fee` decimal(10,2) NOT NULL DEFAULT '0.00',
  `discount` decimal(10,2) NOT NULL DEFAULT '0.00',
  `total` decimal(12,2) NOT NULL,
  `item_count` smallint unsigned NOT NULL,
  `shipping_city` varchar(80) DEFAULT NULL,
  `shipping_country` char(2) NOT NULL,
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_orders_number` (`order_number`),
  KEY `fk_orders_customer` (`customer_id`),
  KEY `fk_orders_store` (`store_id`),
  KEY `ix_orders_store_time` (`store_id`,`created_at`,`status`,`total`),
  KEY `ix_orders_created` (`created_at`,`status`,`total`),
  KEY `ix_orders_store_city_time` (`store_id`,`shipping_city`,`created_at`),
  CONSTRAINT `fk_orders_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `fk_orders_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=1449371 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- shopdb.payments
CREATE TABLE `payments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `tenant_id` int unsigned NOT NULL,
  `order_id` bigint unsigned NOT NULL,
  `provider` enum('card','paypal','cod','bank_transfer','wallet') NOT NULL,
  `status` enum('authorized','captured','failed','refunded') NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `currency` char(3) NOT NULL,
  `provider_ref` varchar(64) DEFAULT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_payments_order` (`order_id`),
  CONSTRAINT `fk_payments_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=1195061 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- shopdb.products
CREATE TABLE `products` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `tenant_id` int unsigned NOT NULL,
  `store_id` int unsigned NOT NULL,
  `sku` varchar(40) NOT NULL,
  `title` varchar(200) NOT NULL,
  `category` varchar(60) NOT NULL,
  `price` decimal(10,2) NOT NULL,
  `stock_qty` int NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_products_store_sku` (`store_id`,`sku`),
  CONSTRAINT `fk_products_store` FOREIGN KEY (`store_id`) REFERENCES `stores` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=12025 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- shopdb.stores
CREATE TABLE `stores` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `tenant_id` int unsigned NOT NULL,
  `name` varchar(120) NOT NULL,
  `slug` varchar(120) NOT NULL,
  `currency` char(3) NOT NULL DEFAULT 'USD',
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_stores_slug` (`slug`),
  KEY `fk_stores_tenant` (`tenant_id`),
  CONSTRAINT `fk_stores_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=201 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- shopdb.tenants
CREATE TABLE `tenants` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(120) NOT NULL,
  `plan` enum('basic','pro','enterprise') NOT NULL DEFAULT 'basic',
  `country_code` char(2) NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=181 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- ====================== database souqly_app ======================

-- souqly_app.account_customers
CREATE TABLE `account_customers` (
  `account_id` bigint unsigned NOT NULL,
  `store_id` int unsigned NOT NULL,
  `customer_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`account_id`,`store_id`),
  UNIQUE KEY `uq_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- souqly_app.accounts
CREATE TABLE `accounts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `email` varchar(190) NOT NULL,
  `password_hash` varchar(100) NOT NULL,
  `role` enum('customer','merchant','admin') NOT NULL,
  `first_name` varchar(60) NOT NULL,
  `last_name` varchar(60) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `country_code` char(2) NOT NULL DEFAULT 'PS',
  `tenant_id` int unsigned DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_accounts_email` (`email`),
  KEY `ix_accounts_role` (`role`,`id`),
  KEY `ix_accounts_tenant` (`tenant_id`)
) ENGINE=InnoDB AUTO_INCREMENT=188 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- souqly_app.checkout_idempotency
CREATE TABLE `checkout_idempotency` (
  `account_id` bigint unsigned NOT NULL,
  `request_key` varchar(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `request_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `order_id` bigint unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `cart_revision` varchar(64) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `purchased_items` json DEFAULT NULL,
  PRIMARY KEY (`account_id`,`request_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- souqly_app.shard_products
CREATE TABLE `shard_products` (
  `product_id` bigint unsigned NOT NULL,
  `tenant_id` int unsigned NOT NULL,
  PRIMARY KEY (`product_id`),
  KEY `idx_shard_product_tenant` (`tenant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- souqly_app.shard_stores
CREATE TABLE `shard_stores` (
  `store_id` int unsigned NOT NULL,
  `slug` varchar(255) NOT NULL,
  `tenant_id` int unsigned NOT NULL,
  PRIMARY KEY (`store_id`),
  UNIQUE KEY `uq_shard_store_slug` (`slug`),
  KEY `idx_shard_store_tenant` (`tenant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- souqly_app.store_settings
CREATE TABLE `store_settings` (
  `store_id` int unsigned NOT NULL,
  `status` enum('active','suspended') NOT NULL DEFAULT 'active',
  `description` varchar(1000) DEFAULT NULL,
  `logo_url` varchar(500) DEFAULT NULL,
  `contact_email` varchar(190) DEFAULT NULL,
  `contact_phone` varchar(30) DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`store_id`),
  KEY `ix_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;

-- souqly_app.tenant_shards
CREATE TABLE `tenant_shards` (
  `tenant_id` int unsigned NOT NULL,
  `shard_id` int unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`tenant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
;


-- Run as admin user: mysql -u db102 -p souqly_app < db/migrations/001_souqly_app_tables.sql
-- Extension tables for things the course schema does not have (accounts, roles, store status/profile).
USE souqly_app;

-- Platform-level login accounts (course `customers` rows are per store, with no password).
CREATE TABLE IF NOT EXISTS accounts (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(190) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  role          ENUM('customer','merchant','admin') NOT NULL,
  first_name    VARCHAR(60)  NOT NULL,
  last_name     VARCHAR(60)  NOT NULL,
  phone         VARCHAR(30)  NULL,
  country_code  CHAR(2)      NOT NULL DEFAULT 'PS',
  tenant_id     INT UNSIGNED NULL,          -- merchants only → shopdb.tenants.id
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_accounts_email (email),
  KEY ix_accounts_role (role, id),
  KEY ix_accounts_tenant (tenant_id)
);

-- Links a shopper account to its per-store row in shopdb.customers (created lazily at first checkout).
CREATE TABLE IF NOT EXISTS account_customers (
  account_id  BIGINT UNSIGNED NOT NULL,
  store_id    INT UNSIGNED    NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (account_id, store_id),
  UNIQUE KEY uq_customer (customer_id)
);

-- Store status + profile fields the course `stores` table lacks. Missing row = active, no profile.
CREATE TABLE IF NOT EXISTS store_settings (
  store_id      INT UNSIGNED PRIMARY KEY,
  status        ENUM('active','suspended') NOT NULL DEFAULT 'active',
  description   VARCHAR(1000) NULL,
  logo_url      VARCHAR(500)  NULL,
  contact_email VARCHAR(190)  NULL,
  contact_phone VARCHAR(30)   NULL,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_status (status)
);

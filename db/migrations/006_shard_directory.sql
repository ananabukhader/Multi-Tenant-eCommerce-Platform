CREATE TABLE IF NOT EXISTS souqly_app.shard_stores (
  store_id INT UNSIGNED NOT NULL,
  slug VARCHAR(255) NOT NULL,
  tenant_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (store_id),
  UNIQUE KEY uq_shard_store_slug (slug),
  KEY idx_shard_store_tenant (tenant_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS souqly_app.shard_products (
  product_id BIGINT UNSIGNED NOT NULL,
  tenant_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (product_id),
  KEY idx_shard_product_tenant (tenant_id)
) ENGINE=InnoDB;

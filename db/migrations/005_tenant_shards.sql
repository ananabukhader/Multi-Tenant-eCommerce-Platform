CREATE TABLE IF NOT EXISTS souqly_app.tenant_shards (
  tenant_id INT UNSIGNED NOT NULL,
  shard_id INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id)
) ENGINE=InnoDB;

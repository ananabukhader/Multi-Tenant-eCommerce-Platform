-- Run ONCE per machine as the admin user (db102 or root), NOT as app:
--   mysql -u db102 -p < db/migrations/000_create_souqly_app.sql
-- Our own tables live in a SEPARATE database so the course schema (shopdb/shopdb_full) stays untouched.
CREATE DATABASE IF NOT EXISTS souqly_app CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
GRANT SELECT, INSERT, UPDATE, DELETE ON souqly_app.* TO 'app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON souqly_app.* TO 'app'@'127.0.0.1';

import { queryForTenant } from '../../core/db.js';

const COLS = 'id, sku, title, category, price, stock_qty, is_active';

// Keyset on id DESC. Scoped by tenant + store (products are small: ~60 per store).
export async function listProducts(tenantId, storeId, f, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const where = ['tenant_id = ?', 'store_id = ?'];
  const params = [tenantId, storeId];
  if (f.q) { where.push('title LIKE ?'); params.push(`${f.q}%`); }
  if (f.category) { where.push('category = ?'); params.push(f.category); }
  if (f.active !== undefined) { where.push('is_active = ?'); params.push(f.active ? 1 : 0); }
  if (f.beforeId) { where.push('id < ?'); params.push(f.beforeId); }
  params.push(f.limit + 1);
  return q(
    `SELECT ${COLS} FROM products WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ?`,
    params,
  );
}

export async function findProduct(tenantId, storeId, id, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const rows = await q(
    `SELECT ${COLS} FROM products WHERE id = ? AND tenant_id = ? AND store_id = ?`,
    [id, tenantId, storeId],
  );
  return rows[0] || null;
}

export async function insertProduct(tenantId, storeId, p, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const res = await q(
    `INSERT INTO products (tenant_id, store_id, sku, title, category, price, stock_qty, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, NOW())`,
    [tenantId, storeId, p.sku, p.title, p.category, p.price, p.stockQty],
  );
  return res.insertId;
}

export async function updateProduct(tenantId, storeId, id, p, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const res = await q(
    `UPDATE products SET sku = ?, title = ?, category = ?, price = ?
      WHERE id = ? AND tenant_id = ? AND store_id = ?`,
    [p.sku, p.title, p.category, p.price, id, tenantId, storeId],
  );
  return res.affectedRows;
}

export async function setActive(tenantId, storeId, id, active, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const res = await q(
    'UPDATE products SET is_active = ? WHERE id = ? AND tenant_id = ? AND store_id = ?',
    [active ? 1 : 0, id, tenantId, storeId],
  );
  return res.affectedRows;
}

export async function setStock(tenantId, storeId, id, stockQty, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const res = await q(
    'UPDATE products SET stock_qty = ? WHERE id = ? AND tenant_id = ? AND store_id = ?',
    [stockQty, id, tenantId, storeId],
  );
  return res.affectedRows;
}

export async function lowStock(tenantId, storeId, threshold, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  return q(
    `SELECT id, sku, title, stock_qty FROM products
      WHERE tenant_id = ? AND store_id = ? AND is_active = 1 AND stock_qty <= ?
      ORDER BY stock_qty ASC, id DESC LIMIT 100`,
    [tenantId, storeId, threshold],
  );
}

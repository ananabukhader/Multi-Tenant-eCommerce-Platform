// ALL SQL of the module lives here. Real course columns — see docs/schema.sql and docs/SCHEMA_NOTES.md.
import { query } from '../../core/db.js';

export async function listProducts(tenantId, storeId, { q, limit, after }) {
  const params = [tenantId, storeId];
  let sql = `SELECT id, title AS name, sku, category, price, stock_qty AS stockQuantity, is_active AS active
             FROM products WHERE tenant_id = ? AND store_id = ?`;
  if (q) { sql += ' AND title LIKE ?'; params.push(`${q}%`); }
  if (after) { sql += ' AND id < ?'; params.push(after.id); }
  sql += ' ORDER BY id DESC LIMIT ?';
  params.push(limit + 1); // fetch one extra to know if there is a next page
  return query(sql, params);
}

export async function updateStock(tenantId, storeId, productId, stockQuantity) {
  const r = await query(
    'UPDATE products SET stock_qty = ? WHERE id = ? AND tenant_id = ? AND store_id = ?', // tenant scope!
    [stockQuantity, productId, tenantId, storeId],
  );
  return r.affectedRows;
}

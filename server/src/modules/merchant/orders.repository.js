import { queryForTenant } from '../../core/db.js';

// Keyset on orders.id DESC (ids grow with time). Uses fk_orders_store; no created_at sort.
export async function listOrders(tenantId, storeId, f, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const where = ['o.tenant_id = ?', 'o.store_id = ?'];
  const params = [tenantId, storeId];
  if (f.status) { where.push('o.status = ?'); params.push(f.status); }
  if (f.beforeId) { where.push('o.id < ?'); params.push(f.beforeId); }
  params.push(f.limit + 1);
  return q(
    `SELECT o.id, o.order_number, o.status, o.currency, o.total, o.item_count, o.created_at,
            c.id AS customer_id, c.first_name, c.last_name, c.email
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
      WHERE ${where.join(' AND ')}
      ORDER BY o.id DESC
      LIMIT ?`,
    params,
  );
}

export async function findOrder(tenantId, storeId, id, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const rows = await q(
    `SELECT o.*, c.id AS customer_id, c.first_name, c.last_name, c.email, c.phone
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
      WHERE o.id = ? AND o.tenant_id = ? AND o.store_id = ?`,
    [id, tenantId, storeId],
  );
  return rows[0] || null;
}

export async function findItems(tenantId, orderId, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  return q(
    `SELECT oi.product_id, p.title, oi.unit_price, oi.quantity, oi.line_total
       FROM order_items oi
       JOIN products p ON p.id = oi.product_id
      WHERE oi.order_id = ? AND oi.tenant_id = ?
      ORDER BY oi.id`,
    [orderId, tenantId],
  );
}

export async function findPayment(tenantId, orderId, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const rows = await q(
    'SELECT id, provider, status FROM payments WHERE order_id = ? AND tenant_id = ? LIMIT 1',
    [orderId, tenantId],
  );
  return rows[0] || null;
}

// Row lock: must run inside a transaction (pass tx.query).
export async function lockOrder(tenantId, storeId, id, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const rows = await q(
    'SELECT id, status FROM orders WHERE id = ? AND tenant_id = ? AND store_id = ? FOR UPDATE',
    [id, tenantId, storeId],
  );
  return rows[0] || null;
}

export async function setOrderStatus(tenantId, storeId, id, status, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const res = await q(
    'UPDATE orders SET status = ?, updated_at = NOW() WHERE id = ? AND tenant_id = ? AND store_id = ?',
    [status, id, tenantId, storeId],
  );
  return res.affectedRows;
}

export async function capturePayment(tenantId, orderId, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  await q(
    `UPDATE payments SET status = 'captured'
      WHERE order_id = ? AND tenant_id = ? AND provider = 'cod' AND status = 'authorized'`,
    [orderId, tenantId],
  );
}

// Adds each item's quantity back to its product (same tenant only).
export async function restoreStock(tenantId, orderId, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  await q(
    `UPDATE products p
       JOIN order_items oi ON oi.product_id = p.id
        SET p.stock_qty = p.stock_qty + oi.quantity
      WHERE oi.order_id = ? AND oi.tenant_id = ? AND p.tenant_id = ?`,
    [orderId, tenantId, tenantId],
  );
}

export async function deleteAuthorizedPayment(tenantId, orderId, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  await q(
    `DELETE FROM payments
      WHERE order_id = ? AND tenant_id = ? AND provider = 'cod' AND status = 'authorized'`,
    [orderId, tenantId],
  );
}

import { queryForTenant } from '../../core/db.js';

// One pass over the store's orders in [from, to): count and revenue per status.
// NOTE: no (store_id, created_at) index exists -> this reads all orders of the store (see report).
export async function statusTotals(tenantId, storeId, from, to, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  return q(
    `SELECT status, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
       FROM orders
      WHERE tenant_id = ? AND store_id = ? AND created_at >= ? AND created_at < ?
      GROUP BY status`,
    [tenantId, storeId, from, to],
  );
}

export async function topProducts(tenantId, storeId, from, to, statuses, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  return q(
    `SELECT oi.product_id AS id, p.title, SUM(oi.quantity) AS quantity, SUM(oi.line_total) AS revenue
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id AND oi.tenant_id = o.tenant_id
       JOIN products p ON p.id = oi.product_id
      WHERE o.tenant_id = ? AND o.store_id = ? AND o.created_at >= ? AND o.created_at < ?
        AND o.status IN (?)
      GROUP BY oi.product_id, p.title
      ORDER BY revenue DESC
      LIMIT 5`,
    [tenantId, storeId, from, to, statuses],
  );
}

export async function dailySeries(tenantId, storeId, from, to, statuses, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  return q(
    `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS date, SUM(total) AS revenue, COUNT(*) AS orders
       FROM orders
      WHERE tenant_id = ? AND store_id = ? AND created_at >= ? AND created_at < ?
        AND status IN (?)
      GROUP BY date
      ORDER BY date`,
    [tenantId, storeId, from, to, statuses],
  );
}

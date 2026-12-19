import { queryForTenant } from '../../core/db.js';

// One pass over the store's orders in [from, to): count and revenue per status.
// Served by ix_orders_store_time (store_id, created_at, status, total) from migration 004.
export async function statusTotals(tenantId, storeId, from, to, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  return q(
    `SELECT status, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
       FROM orders
      WHERE tenant_id = ? AND store_id = ? AND created_at >= ? AND created_at < ?
      GROUP BY status`,
    [tenantId, storeId, from, to],
  );
}

// The products table is joined only for the 5 winners, not for every order line
// (a year of a large store has about 180,000 lines): the inner query groups by product_id alone.
export async function topProducts(tenantId, storeId, from, to, statuses, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  return q(
    `SELECT t.id, p.title, t.quantity, t.revenue
       FROM (
         SELECT oi.product_id AS id, SUM(oi.quantity) AS quantity, SUM(oi.line_total) AS revenue
           FROM orders o
           JOIN order_items oi ON oi.order_id = o.id AND oi.tenant_id = o.tenant_id
          WHERE o.tenant_id = ? AND o.store_id = ? AND o.created_at >= ? AND o.created_at < ?
            AND o.status IN (?)
          GROUP BY oi.product_id
          ORDER BY revenue DESC
          LIMIT 5
       ) t
       JOIN products p ON p.id = t.id
      ORDER BY t.revenue DESC`,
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

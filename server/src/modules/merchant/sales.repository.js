import { queryForTenant } from '../../core/db.js';

// All three queries start from the store row (s.id and s.tenant_id are checked in the statement itself) and join
// orders on store_id. Because s.id is a constant, MySQL reads orders through ix_orders_store_time
// (store_id, created_at, status, total) as a covering range scan. With "orders.tenant_id = ?" in the WHERE clause
// the optimizer ignored that index on the full data and read every order of the store from the table.

// One pass over the store's orders in [from, to): count and revenue per status.
export async function statusTotals(tenantId, storeId, from, to, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  return q(
    `SELECT o.status AS status, COUNT(*) AS orders, COALESCE(SUM(o.total), 0) AS revenue
       FROM stores s
       JOIN orders o ON o.store_id = s.id
      WHERE s.id = ? AND s.tenant_id = ? AND o.created_at >= ? AND o.created_at < ?
      GROUP BY o.status`,
    [storeId, tenantId, from, to],
  );
}

// The products table is joined only for the 5 winners, not for every order line
// (a year of a large store has several hundred thousand lines): the inner query groups by product_id alone.
export async function topProducts(tenantId, storeId, from, to, statuses, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  return q(
    `SELECT t.id, p.title, t.quantity, t.revenue
       FROM (
         SELECT oi.product_id AS id, SUM(oi.quantity) AS quantity, SUM(oi.line_total) AS revenue
           FROM stores s
           JOIN orders o ON o.store_id = s.id
           JOIN order_items oi ON oi.order_id = o.id AND oi.tenant_id = s.tenant_id
          WHERE s.id = ? AND s.tenant_id = ? AND o.created_at >= ? AND o.created_at < ?
            AND o.status IN (?)
          GROUP BY oi.product_id
          ORDER BY revenue DESC
          LIMIT 5
       ) t
       JOIN products p ON p.id = t.id
      ORDER BY t.revenue DESC`,
    [storeId, tenantId, from, to, statuses],
  );
}

export async function dailySeries(tenantId, storeId, from, to, statuses, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  return q(
    `SELECT DATE_FORMAT(o.created_at, '%Y-%m-%d') AS date, SUM(o.total) AS revenue, COUNT(*) AS orders
       FROM stores s
       JOIN orders o ON o.store_id = s.id
      WHERE s.id = ? AND s.tenant_id = ? AND o.created_at >= ? AND o.created_at < ?
        AND o.status IN (?)
      GROUP BY date
      ORDER BY date`,
    [storeId, tenantId, from, to, statuses],
  );
}

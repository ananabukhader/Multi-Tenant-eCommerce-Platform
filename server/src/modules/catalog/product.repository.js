// Data-access layer for products. Every SQL statement about products lives here.
// A product is visible to shoppers when it is active and its store is not suspended.
import { VISIBLE_STORE } from './store.repository.js';

const CARD_COLUMNS = `p.id, p.title, p.price, p.category, p.stock_qty AS stockQty,
       s.id AS storeId, s.name AS storeName, s.slug AS storeSlug, s.currency`;

const FROM_VISIBLE = `FROM products p
  JOIN stores s ON s.id = p.store_id
  LEFT JOIN souqly_app.store_settings ss ON ss.store_id = p.store_id
 WHERE p.is_active = 1 AND ${VISIBLE_STORE}`;

/**
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<any> }} deps
 */
function tenantScope({ tenantIds, excludedTenantIds } = {}) {
  if (tenantIds?.length) return [' AND p.tenant_id IN (?)', [tenantIds]];
  if (excludedTenantIds?.length) return [' AND p.tenant_id NOT IN (?)', [excludedTenantIds]];
  return ['', []];
}

export function createProductRepository({ query }) {
  return {
    /** Visible products ordered by id, optionally filtered. Fetches limit + 1 rows to detect a next page. */
    async listVisible({ category, storeId, limit, afterId, tenantIds, excludedTenantIds }) {
      const [scope, params] = tenantScope({ tenantIds, excludedTenantIds });
      let sql = `SELECT ${CARD_COLUMNS} ${FROM_VISIBLE}${scope}`;
      if (category) {
        sql += ' AND p.category = ?';
        params.push(category);
      }
      if (storeId) {
        sql += ' AND p.store_id = ?';
        params.push(storeId);
      }
      if (afterId) {
        sql += ' AND p.id > ?';
        params.push(afterId);
      }
      sql += ' ORDER BY p.id LIMIT ?';
      params.push(limit + 1);
      return query(sql, params);
    },

    /** One visible product with its SKU, or null (unknown, inactive and suspended-store products alike). */
    async findVisibleById(productId) {
      const rows = await query(
        `SELECT ${CARD_COLUMNS}, p.sku ${FROM_VISIBLE} AND p.id = ?`,
        [productId],
      );
      return rows[0] ?? null;
    },

    /** Number of visible products per category (12 categories in the course data). */
    async countByCategory(options) {
      const [scope, params] = tenantScope(options);
      return query(
        `SELECT p.category AS name, COUNT(*) AS productCount ${FROM_VISIBLE}${scope}
          GROUP BY p.category
          ORDER BY p.category`,
        params,
      );
    },
  };
}

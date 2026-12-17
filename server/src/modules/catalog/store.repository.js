// Data-access layer for stores. Every SQL statement about stores lives here.
// A store is visible to shoppers unless souqly_app.store_settings marks it suspended
// (no settings row = active).

export const VISIBLE_STORE = "COALESCE(ss.status, 'active') = 'active'";

/**
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<any> }} deps
 */
export function createStoreRepository({ query }) {
  return {
    /** Active stores ordered by id, keyset-paginated. Fetches limit + 1 rows to detect a next page. */
    async listActive({ limit, afterId, tenantIds, excludedTenantIds }) {
      const params = [];
      let sql = `SELECT s.id, s.name, s.slug
                   FROM stores s
                   LEFT JOIN souqly_app.store_settings ss ON ss.store_id = s.id
                  WHERE ${VISIBLE_STORE}`;
      if (tenantIds?.length) {
        sql += ' AND s.tenant_id IN (?)';
        params.push(tenantIds);
      }
      if (excludedTenantIds?.length) {
        sql += ' AND s.tenant_id NOT IN (?)';
        params.push(excludedTenantIds);
      }
      if (afterId) {
        sql += ' AND s.id > ?';
        params.push(afterId);
      }
      sql += ' ORDER BY s.id LIMIT ?';
      params.push(limit + 1);
      return query(sql, params);
    },

    /** One active store by slug (uses the uq_stores_slug index), or null. */
    async findActiveBySlug(slug) {
      const rows = await query(
        `SELECT s.id, s.name, s.slug, s.currency, ss.description, ss.logo_url AS logoUrl
           FROM stores s
           LEFT JOIN souqly_app.store_settings ss ON ss.store_id = s.id
          WHERE s.slug = ? AND ${VISIBLE_STORE}`,
        [slug],
      );
      return rows[0] ?? null;
    },
  };
}

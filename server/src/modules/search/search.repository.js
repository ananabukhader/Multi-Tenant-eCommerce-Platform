// Data-access layer for search: reads products from MySQL to build the Elasticsearch index.
// Every product is read (also inactive ones and those of suspended stores); the index keeps
// `active` / `storeActive` flags and the search query filters on them.

const INDEX_COLUMNS = `p.id, p.tenant_id AS tenantId, p.store_id AS storeId, p.sku, p.title, p.category,
       p.price, p.stock_qty AS stockQty, p.is_active AS isActive, s.currency,
       (COALESCE(ss.status, 'active') = 'active') AS storeActive`;

const FROM_PRODUCTS = `FROM products p
  JOIN stores s ON s.id = p.store_id
  LEFT JOIN souqly_app.store_settings ss ON ss.store_id = p.store_id`;

/**
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<any> }} deps
 */
export function createSearchRepository({ query }) {
  return {
    /** Next batch of products after `afterId`, in id order (keyset, uses the primary key). */
    async listForIndex({ afterId, limit }) {
      return query(
        `SELECT ${INDEX_COLUMNS} ${FROM_PRODUCTS}
          WHERE p.id > ?
          ORDER BY p.id
          LIMIT ?`,
        [afterId, limit],
      );
    },

    /** ProductCard rows for search hits — only products that are visible right now. */
    async findCardsByIds(productIds) {
      if (!productIds.length) return [];
      return query(
        `SELECT p.id, p.title, p.price, p.category, p.stock_qty AS stockQty,
                s.id AS storeId, s.name AS storeName, s.slug AS storeSlug, s.currency
           ${FROM_PRODUCTS}
          WHERE p.id IN (?) AND p.is_active = 1 AND COALESCE(ss.status, 'active') = 'active'`,
        [productIds],
      );
    },

    /** Every product of one store (uses the uq_products_store_sku index prefix). */
    async findForIndexByStore(storeId) {
      return query(`SELECT ${INDEX_COLUMNS} ${FROM_PRODUCTS} WHERE p.store_id = ?`, [storeId]);
    },

    /** Specific products, to refresh their documents after a change. */
    async findForIndex(productIds) {
      if (!productIds.length) return [];
      return query(`SELECT ${INDEX_COLUMNS} ${FROM_PRODUCTS} WHERE p.id IN (?)`, [productIds]);
    },
  };
}

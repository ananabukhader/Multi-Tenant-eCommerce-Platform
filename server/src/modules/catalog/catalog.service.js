// Business layer for the public catalogue. Depends only on the repositories it is given.
import { badRequest, notFound } from '../../core/errors.js';
import { decodeCursor, page } from '../../core/pagination.js';

/** Cursor = { id } of the last row of the previous page. */
function afterIdFrom(cursor) {
  const after = decodeCursor(cursor);
  if (!after) return null;
  if (!Number.isSafeInteger(after.id) || after.id < 1) throw badRequest('INVALID_CURSOR', 'Invalid cursor');
  return after.id;
}

const toStoreSummary = (row) => ({ id: row.id, name: row.name, slug: row.slug });

const toStoreDetail = (row) => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  currency: row.currency,
  description: row.description ?? null,
  logoUrl: row.logoUrl ?? null,
});

/** ProductCard from the API contract. Price stays a string ("49.90") to avoid float rounding. */
const toProductCard = (row) => ({
  id: row.id,
  title: row.title,
  price: row.price,
  currency: row.currency,
  category: row.category,
  inStock: row.stockQty > 0,
  store: { id: row.storeId, name: row.storeName, slug: row.storeSlug },
});

/** ProductDetail = ProductCard + { sku, stockQty }. */
const toProductDetail = (row) => ({ ...toProductCard(row), sku: row.sku, stockQty: row.stockQty });

/**
 * @param {{
 *   storeRepo: ReturnType<typeof import('./store.repository.js').createStoreRepository>,
 *   productRepo: ReturnType<typeof import('./product.repository.js').createProductRepository>,
 *   cache: ReturnType<typeof import('./catalog.cache.js').createCatalogCache>,
 * }} deps
 */
export function createCatalogService({ storeRepo, productRepo, cache }) {
  return {
    /** Read-through cache: Redis first, MySQL on a miss (then stored for 10 minutes). */
    async listCategories() {
      const cached = await cache.getCategories();
      if (cached) return cached;
      const rows = await productRepo.countByCategory();
      const categories = rows.map((r) => ({ name: r.name, productCount: Number(r.productCount) }));
      await cache.setCategories(categories);
      return categories;
    },

    async listStores({ limit, cursor }) {
      const rows = await storeRepo.listActive({ limit, afterId: afterIdFrom(cursor) });
      const { items, nextCursor } = page(rows, limit, (last) => ({ id: last.id }));
      return { items: items.map(toStoreSummary), nextCursor };
    },

    async getStoreBySlug(slug) {
      const row = await storeRepo.findActiveBySlug(slug);
      if (!row) throw notFound('Store'); // unknown and suspended stores look the same
      return toStoreDetail(row);
    },

    async listProducts({ category, storeId, limit, cursor }) {
      const rows = await productRepo.listVisible({ category, storeId, limit, afterId: afterIdFrom(cursor) });
      const { items, nextCursor } = page(rows, limit, (last) => ({ id: last.id }));
      return { items: items.map(toProductCard), nextCursor };
    },

    async getProduct(productId) {
      const row = await productRepo.findVisibleById(productId);
      if (!row) throw notFound('Product'); // unknown, inactive and suspended-store products look the same
      return toProductDetail(row);
    },
  };
}

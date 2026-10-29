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

/**
 * @param {{ storeRepo: ReturnType<typeof import('./store.repository.js').createStoreRepository> }} deps
 */
export function createCatalogService({ storeRepo }) {
  return {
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
  };
}

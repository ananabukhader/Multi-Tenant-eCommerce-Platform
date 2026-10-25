import * as repo from './repository.js';
import { notFound } from '../../core/errors.js';
import { emit, EVENTS } from '../../core/events.js';
import { decodeCursor, page } from '../../core/pagination.js';

export async function listProducts(tenantId, storeId, { q, limit, cursor }) {
  const rows = await repo.listProducts(tenantId, storeId, { q, limit, after: decodeCursor(cursor) });
  return page(rows, limit, (last) => ({ id: last.id }));
}

export async function setStock(tenantId, storeId, productId, stockQuantity) {
  const changed = await repo.updateStock(tenantId, storeId, productId, stockQuantity);
  if (!changed) throw notFound('Product'); // other store's product → 404, not 403
  emit(EVENTS.STOCK_CHANGED, { productId, storeId });
  return { id: productId, stockQuantity };
}

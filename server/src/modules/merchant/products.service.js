import { notFound, conflict } from '../../core/errors.js';
import { EVENTS, emit } from '../../core/events.js';
import { decodeCursor, page } from '../../core/pagination.js';
import * as repo from './products.repository.js';

const toDto = (r) => ({
  id: r.id,
  sku: r.sku,
  title: r.title,
  category: r.category,
  price: r.price,
  stockQty: r.stock_qty,
  active: !!r.is_active,
});

export async function listProducts(tenantId, storeId, f) {
  const cur = decodeCursor(f.cursor);
  const rows = await repo.listProducts(tenantId, storeId, {
    q: f.q, category: f.category, active: f.active,
    limit: f.limit, beforeId: cur ? cur.id : null,
  });
  const { items, nextCursor } = page(rows, f.limit, (r) => ({ id: r.id }));
  return { items: items.map(toDto), nextCursor };
}

const isDupSku = (e) => e && e.code === 'ER_DUP_ENTRY';

export async function createProduct(tenantId, storeId, input) {
  let id;
  try {
    id = await repo.insertProduct(tenantId, storeId, input);
  } catch (e) {
    if (isDupSku(e)) throw conflict('SKU_TAKEN', 'SKU already used in this store');
    throw e;
  }
  emit(EVENTS.PRODUCT_CHANGED, { productId: id, storeId, action: 'upsert' });
  return toDto(await repo.findProduct(tenantId, storeId, id));
}

export async function editProduct(tenantId, storeId, id, input) {
  let n;
  try {
    n = await repo.updateProduct(tenantId, storeId, id, input);
  } catch (e) {
    if (isDupSku(e)) throw conflict('SKU_TAKEN', 'SKU already used in this store');
    throw e;
  }
  const row = await repo.findProduct(tenantId, storeId, id);
  if (!n && !row) throw notFound('Product');
  emit(EVENTS.PRODUCT_CHANGED, { productId: id, storeId, action: 'upsert' });
  return toDto(row);
}

export async function toggleActive(tenantId, storeId, id, active) {
  const row = await repo.findProduct(tenantId, storeId, id);
  if (!row) throw notFound('Product');
  await repo.setActive(tenantId, storeId, id, active);
  emit(EVENTS.PRODUCT_CHANGED, { productId: id, storeId, action: active ? 'upsert' : 'deactivate' });
  return { id, active };
}

export async function updateStock(tenantId, storeId, id, stockQty) {
  const row = await repo.findProduct(tenantId, storeId, id);
  if (!row) throw notFound('Product');
  await repo.setStock(tenantId, storeId, id, stockQty);
  emit(EVENTS.STOCK_CHANGED, { productId: id, storeId });
  return { id, stockQty };
}

export async function getLowStock(tenantId, storeId, threshold) {
  const rows = await repo.lowStock(tenantId, storeId, threshold);
  return rows.map((r) => ({ id: r.id, sku: r.sku, title: r.title, stockQty: r.stock_qty }));
}

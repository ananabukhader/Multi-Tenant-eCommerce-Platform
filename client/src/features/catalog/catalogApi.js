// Calls to the public catalogue endpoints (docs/API_CONTRACT.md → Catalogue).
import { api } from '../../core/api.js';

export const listCategories = () => api('/api/catalog/categories').then((r) => r.data);

export const listStores = ({ limit = 20, cursor } = {}) =>
  api('/api/catalog/stores', { query: { limit, cursor } }).then((r) => ({ items: r.data, nextCursor: r.meta?.nextCursor ?? null }));

let allStores = null;
/** Every active store (about 200), fetched once per page load in pages of 100. */
export function listAllStores() {
  if (!allStores) {
    allStores = (async () => {
      const out = [];
      let cursor;
      do {
        const page = await listStores({ limit: 100, cursor });
        out.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor);
      return out;
    })().catch((err) => {
      allStores = null;
      throw err;
    });
  }
  return allStores;
}

export const getStore = (slug) => api(`/api/catalog/stores/${encodeURIComponent(slug)}`).then((r) => r.data);

export const listProducts = ({ category, storeId, limit = 20, cursor } = {}) =>
  api('/api/catalog/products', { query: { category, storeId, limit, cursor } }).then((r) => ({ items: r.data, nextCursor: r.meta?.nextCursor ?? null }));

export const getProduct = (productId) => api(`/api/catalog/products/${encodeURIComponent(productId)}`).then((r) => r.data);

// Calls to the search endpoint (docs/API_CONTRACT.md → Search).
import { api } from '../../core/api.js';

/** → { items: [ProductCard], total, page, size, suggestions } */
export const searchProducts = ({ q, category, storeId, minPrice, maxPrice, page = 1, size = 20 }) =>
  api('/api/search', { query: { q, category, storeId, minPrice, maxPrice, page, size } }).then((r) => ({ items: r.data, ...r.meta }));

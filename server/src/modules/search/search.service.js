// Business layer for search: Elasticsearch ranks, MySQL supplies the current details.
// Results are re-checked against MySQL, so a product whose store was suspended a second ago
// never shows up, even if the index has not caught up yet.
import { AppError, badRequest } from '../../core/errors.js';
import { MAX_RESULT_WINDOW, buildSearchRequest, buildSuggestions } from './search.query.js';

/** ProductCard from the API contract (same shape as the catalogue). */
const toProductCard = (row) => ({
  id: Number(row.id),
  title: row.title,
  price: row.price,
  currency: row.currency,
  category: row.category,
  inStock: row.stockQty > 0,
  store: { id: row.storeId, name: row.storeName, slug: row.storeSlug },
});

/**
 * @param {{
 *   es: { search: Function },
 *   searchRepo: ReturnType<typeof import('./search.repository.js').createSearchRepository>,
 *   logger: { warn: Function },
 * }} deps
 */
export function createSearchService({ es, searchRepo, logger }) {
  return {
    async search(params) {
      const { q, page, size } = params;
      if (page * size > MAX_RESULT_WINDOW) {
        throw badRequest('PAGE_TOO_DEEP', `Only the first ${MAX_RESULT_WINDOW} results can be paged through`);
      }

      let res;
      try {
        res = await es.search(buildSearchRequest(params));
      } catch (err) {
        logger.warn('search failed', { error: err.message });
        throw new AppError(503, 'SEARCH_UNAVAILABLE', 'Search is temporarily unavailable');
      }

      const ids = res.hits.hits.map((hit) => Number(hit._id));
      const total = typeof res.hits.total === 'number' ? res.hits.total : res.hits.total.value;

      const rows = await searchRepo.findCardsByIds(ids);
      const byId = new Map(rows.map((row) => [Number(row.id), row]));
      const items = ids.map((id) => byId.get(id)).filter(Boolean).map(toProductCard); // keep ES ranking

      const suggestions = total === 0 ? buildSuggestions(q, res.suggest?.titleFix) : [];
      return { items, meta: { total, page, size, suggestions } };
    },
  };
}

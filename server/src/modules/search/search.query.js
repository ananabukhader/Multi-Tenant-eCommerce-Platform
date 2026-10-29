// Builds the Elasticsearch request for GET /api/search. Pure function: no I/O, easy to test.
import { PRODUCTS_ALIAS } from './search.index.js';

/** Elasticsearch refuses from + size beyond index.max_result_window (default 10,000). */
export const MAX_RESULT_WINDOW = 10000;

export function buildSearchRequest({ q, category, storeId, minPrice, maxPrice, page, size }) {
  // Filters remove results without changing the ranking.
  const filter = [{ term: { active: true } }, { term: { storeActive: true } }];
  if (category) filter.push({ term: { category } });
  if (storeId) filter.push({ term: { storeId } });
  if (minPrice != null || maxPrice != null) {
    const range = {};
    if (minPrice != null) range.gte = minPrice;
    if (maxPrice != null) range.lte = maxPrice;
    filter.push({ range: { price: range } }); // raw prices: no currency conversion
  }

  return {
    index: PRODUCTS_ALIAS,
    from: (page - 1) * size,
    size,
    track_total_hits: true,
    _source: false, // only ids: details come fresh from MySQL
    query: {
      bool: {
        must: [{
          bool: {
            minimum_should_match: 1,
            should: [
              // whole words, typo tolerant: "lether bots" → "Leather Boots"
              { multi_match: { query: q, fields: ['title^3', 'category.text', 'sku'], fuzziness: 'AUTO' } },
              // while typing: "leat" → "Leather"
              { multi_match: { query: q, type: 'bool_prefix', fields: ['titleSuggest', 'titleSuggest._2gram', 'titleSuggest._3gram'] } },
            ],
          },
        }],
        filter,
      },
    },
    suggest: {
      text: q,
      titleFix: { term: { field: 'titleSuggest', suggest_mode: 'missing', size: 1 } },
    },
  };
}

/**
 * Turns the term-suggester answer into "did you mean" strings: each misspelled word of q
 * is replaced by its best correction. Returns [] when nothing was corrected.
 */
export function buildSuggestions(q, titleFix = []) {
  let corrected = q;
  let changed = false;
  // Replace from the end so earlier offsets stay valid.
  for (const entry of [...titleFix].sort((a, b) => b.offset - a.offset)) {
    const best = entry.options?.[0]?.text;
    if (!best) continue;
    corrected = corrected.slice(0, entry.offset) + best + corrected.slice(entry.offset + entry.length);
    changed = true;
  }
  return changed && corrected.toLowerCase() !== q.toLowerCase() ? [corrected] : [];
}

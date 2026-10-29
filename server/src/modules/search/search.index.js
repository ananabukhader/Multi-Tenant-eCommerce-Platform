// Elasticsearch layout for products. MySQL is the source of truth; this index is a copy
// that can always be rebuilt with `npm run reindex`.
// Shoppers search through the alias `products`; each reindex builds a new `products_v<timestamp>`
// index and moves the alias to it in one atomic step.

export const PRODUCTS_ALIAS = 'products';
export const PRODUCTS_INDEX_PATTERN = 'products_v*';

/** products_v20261029142005123 (UTC, down to milliseconds, so two runs never collide). */
export function indexNameFor(date = new Date()) {
  return `products_v${date.toISOString().replace(/\D/g, '')}`;
}

export const PRODUCTS_SETTINGS = {
  number_of_shards: 1,
  number_of_replicas: 0, // single-node dev cluster
};

export const PRODUCTS_MAPPINGS = {
  dynamic: 'strict', // a typo in a field name fails loudly instead of creating a new field
  properties: {
    id: { type: 'long' },
    title: {
      type: 'text',
      analyzer: 'english', // "boots" matches "Boots", "boot"
      fields: { raw: { type: 'keyword', ignore_above: 256 } },
    },
    titleSuggest: { type: 'search_as_you_type' }, // prefix matching while typing
    sku: { type: 'keyword' },
    category: {
      type: 'keyword', // exact filter: category = "Electronics"
      fields: { text: { type: 'text', analyzer: 'english' } }, // full-text: "electronic"
    },
    price: { type: 'scaled_float', scaling_factor: 100 }, // stored as cents, no float drift
    currency: { type: 'keyword' },
    storeId: { type: 'integer' },
    tenantId: { type: 'integer' },
    active: { type: 'boolean' },
    storeActive: { type: 'boolean' },
    inStock: { type: 'boolean' },
  },
};

/** One MySQL row (from search.repository.js) → one Elasticsearch document. */
export function toProductDocument(row) {
  return {
    id: Number(row.id),
    title: row.title,
    titleSuggest: row.title,
    sku: row.sku,
    category: row.category,
    price: Number(row.price),
    currency: row.currency,
    storeId: Number(row.storeId),
    tenantId: Number(row.tenantId),
    active: Number(row.isActive) === 1,
    storeActive: Number(row.storeActive) === 1,
    inStock: Number(row.stockQty) > 0,
  };
}

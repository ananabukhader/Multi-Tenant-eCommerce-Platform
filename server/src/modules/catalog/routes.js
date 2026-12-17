// Presentation layer for /api/catalog (public). Also the composition root of the module:
// repositories and services are created once here and injected into each other.
import { Router } from 'express';
import { config } from '../../config.js';
import {
  findProductTenant, findStoreTenant, query, queryForTenant,
} from '../../core/db.js';
import { redis } from '../../core/redis.js';
import { logger } from '../../core/logger.js';
import { validate } from '../../core/middleware/validate.js';
import { createStoreRepository } from './store.repository.js';
import { createProductRepository } from './product.repository.js';
import { createCatalogCache } from './catalog.cache.js';
import { createCatalogService } from './catalog.service.js';
import { listStoresQuery, storeSlugParams, listProductsQuery, productIdParams } from './schemas.js';

export function createCatalogRouter({ service }) {
  const router = Router();

  router.get('/categories', async (_req, res, next) => {
    try {
      res.json({ data: await service.listCategories() });
    } catch (e) { next(e); }
  });

  router.get('/products', validate({ query: listProductsQuery }), async (req, res, next) => {
    try {
      const { items, nextCursor } = await service.listProducts(req.validQuery);
      res.json({ data: items, meta: { nextCursor } });
    } catch (e) { next(e); }
  });

  router.get('/products/:productId', validate({ params: productIdParams }), async (req, res, next) => {
    try {
      res.json({ data: await service.getProduct(req.params.productId) });
    } catch (e) { next(e); }
  });

  router.get('/stores', validate({ query: listStoresQuery }), async (req, res, next) => {
    try {
      const { items, nextCursor } = await service.listStores(req.validQuery);
      res.json({ data: items, meta: { nextCursor } });
    } catch (e) { next(e); }
  });

  router.get('/stores/:slug', validate({ params: storeSlugParams }), async (req, res, next) => {
    try {
      res.json({ data: await service.getStoreBySlug(req.params.slug) });
    } catch (e) { next(e); }
  });

  return router;
}

function tenantQuery(tenantId) {
  return tenantId == null
    ? query
    : (sql, params) => queryForTenant(tenantId, sql, params);
}

const primaryStoreRepo = createStoreRepository({ query });
const primaryProductRepo = createProductRepository({ query });

async function catalogAcrossShards(read) {
  if (!config.shardingEnabled) return read(query, {});

  const mappings = await query(`
    SELECT tenant_id, shard_id FROM souqly_app.tenant_shards WHERE shard_id <> 0
  `);
  const byShard = new Map();
  for (const row of mappings) {
    if (!byShard.has(row.shard_id)) byShard.set(row.shard_id, []);
    byShard.get(row.shard_id).push(row.tenant_id);
  }

  const groups = await Promise.all([
    read(query, { excludedTenantIds: mappings.map(row => row.tenant_id) }),
    ...[...byShard.values()].map(tenantIds =>
      read(tenantQuery(tenantIds[0]), { tenantIds }),
    ),
  ]);
  return groups.flat();
}

const storeRepo = {
  ...primaryStoreRepo,
  async listActive(options) {
    const rows = await catalogAcrossShards((execute, scope) =>
      createStoreRepository({ query: execute }).listActive({ ...options, ...scope }),
    );
    return rows.sort((a, b) => Number(a.id) - Number(b.id));
  },
  async findActiveBySlug(slug) {
    const tenantId = await findStoreTenant({ slug });
    return createStoreRepository({ query: tenantQuery(tenantId) }).findActiveBySlug(slug);
  },
};

const productRepo = {
  ...primaryProductRepo,
  async listVisible(options) {
    if (options.storeId != null) {
      const tenantId = await findStoreTenant({ storeId: options.storeId });
      return createProductRepository({ query: tenantQuery(tenantId) }).listVisible(options);
    }
    const rows = await catalogAcrossShards((execute, scope) =>
      createProductRepository({ query: execute }).listVisible({ ...options, ...scope }),
    );
    return rows.sort((a, b) => Number(a.id) - Number(b.id));
  },
  async countByCategory() {
    const rows = await catalogAcrossShards((execute, scope) =>
      createProductRepository({ query: execute }).countByCategory(scope),
    );
    const counts = new Map();
    for (const { name, productCount } of rows) {
      counts.set(name, (counts.get(name) ?? 0) + Number(productCount));
    }
    return [...counts].map(([name, productCount]) => ({ name, productCount }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
  async findVisibleById(productId) {
    const tenantId = await findProductTenant(productId);
    return createProductRepository({ query: tenantQuery(tenantId) }).findVisibleById(productId);
  },
};
const cache = config.shardingEnabled
  ? { getCategories: async () => null, setCategories: async () => {} }
  : createCatalogCache({ redis, logger });
const service = createCatalogService({ storeRepo, productRepo, cache });

export const basePath = '/api/catalog';
export const router = createCatalogRouter({ service });

// Presentation layer for /api/catalog (public). Also the composition root of the module:
// repositories and services are created once here and injected into each other.
import { Router } from 'express';
import { query } from '../../core/db.js';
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

const storeRepo = createStoreRepository({ query });
const productRepo = createProductRepository({ query });
const cache = createCatalogCache({ redis, logger });
const service = createCatalogService({ storeRepo, productRepo, cache });

export const basePath = '/api/catalog';
export const router = createCatalogRouter({ service });

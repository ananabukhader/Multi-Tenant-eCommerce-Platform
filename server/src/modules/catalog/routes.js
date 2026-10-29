// Presentation layer for /api/catalog (public). Also the composition root of the module:
// repositories and services are created once here and injected into each other.
import { Router } from 'express';
import { query } from '../../core/db.js';
import { validate } from '../../core/middleware/validate.js';
import { createStoreRepository } from './store.repository.js';
import { createCatalogService } from './catalog.service.js';
import { listStoresQuery, storeSlugParams } from './schemas.js';

export function createCatalogRouter({ service }) {
  const router = Router();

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
const service = createCatalogService({ storeRepo });

export const basePath = '/api/catalog';
export const router = createCatalogRouter({ service });

// Presentation layer for /api/admin (admin role only). Also the composition root of the module:
// the repository and service are created once here and injected into each other.
import { Router } from 'express';
import { query } from '../../core/db.js';
import { emit, EVENTS } from '../../core/events.js';
import { requireRole } from '../../core/middleware/auth.js';
import { validate } from '../../core/middleware/validate.js';
import { createAdminRepository } from './admin.repository.js';
import { createAdminService } from './admin.service.js';
import {
  storeIdParams, accountIdParams, storesQuery, accountsQuery, storeStatusBody, accountActiveBody,
} from './schemas.js';

export function createAdminRouter({ service }) {
  const router = Router();

  router.use(requireRole('admin'));

  router.get('/stores', validate({ query: storesQuery }), async (req, res, next) => {
    try {
      const { items, nextCursor } = await service.listStores(req.validQuery);
      res.json({ data: items, meta: { nextCursor } });
    } catch (e) { next(e); }
  });

  router.patch('/stores/:storeId', validate({ params: storeIdParams, body: storeStatusBody }), async (req, res, next) => {
    try {
      res.json({ data: await service.setStoreStatus(req.params.storeId, req.body.status) });
    } catch (e) { next(e); }
  });

  router.get('/accounts', validate({ query: accountsQuery }), async (req, res, next) => {
    try {
      const { items, nextCursor } = await service.listAccounts(req.validQuery);
      res.json({ data: items, meta: { nextCursor } });
    } catch (e) { next(e); }
  });

  router.patch('/accounts/:accountId', validate({ params: accountIdParams, body: accountActiveBody }), async (req, res, next) => {
    try {
      res.json({ data: await service.setAccountActive(req.params.accountId, req.body.active, req.user.id) });
    } catch (e) { next(e); }
  });

  router.get('/stats', async (_req, res, next) => {
    try {
      res.json({ data: await service.stats() });
    } catch (e) { next(e); }
  });

  return router;
}

const repo = createAdminRepository({ query });
const service = createAdminService({ repo, events: { emit, EVENTS } });

export const basePath = '/api/admin';
export const router = createAdminRouter({ service });

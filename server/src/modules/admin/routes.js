import { Router } from 'express';
import { requireRole } from '../../core/middleware/auth.js';
import { validate } from '../../core/middleware/validate.js';
import {
  storeIdParams, accountIdParams, storesQuery, accountsQuery, storeStatusBody, accountActiveBody,
} from './schemas.js';
import * as service from './service.js';

export const basePath = '/api/admin';
export const router = Router();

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

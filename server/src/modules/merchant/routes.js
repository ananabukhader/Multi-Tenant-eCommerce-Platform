// OWNER: Noor — see docs/team/04-noor.md and docs/API_CONTRACT.md
import { Router } from 'express';
import { z } from 'zod';
import { requireMerchant } from '../../core/middleware/auth.js';
import { validate } from '../../core/middleware/validate.js';
import * as service from './service.js';

export const basePath = '/api/merchant';
export const router = Router();
router.use(requireMerchant); // req.tenantId + req.storeId are the ONLY tenant id sources

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---- UC-10 Store profile -------------------------------------------------
const storeBody = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).nullish(),
  logoUrl: z.string().trim().max(500).nullish(),
  contactEmail: z.string().trim().email().max(190).nullish(),
  contactPhone: z.string().trim().max(30).nullish(),
});

router.get('/store', wrap(async (req, res) => {
  res.json({ data: await service.getStore(req.tenantId, req.storeId) });
}));

router.put('/store', validate({ body: storeBody }), wrap(async (req, res) => {
  res.json({ data: await service.updateStore(req.tenantId, req.storeId, req.body) });
}));

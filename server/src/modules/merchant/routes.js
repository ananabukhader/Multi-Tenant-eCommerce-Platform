// OWNER: Noor — see docs/team/04-noor.md and docs/API_CONTRACT.md
// Pattern: copy the structure of modules/_example (routes → service → repository).
import { Router } from 'express';
import { requireMerchant } from '../../core/middleware/auth.js';
export const basePath = '/api/merchant';
export const router = Router();
router.use(requireMerchant); // req.tenantId + req.storeId are the ONLY tenant id sources
// TODO(Noor): implement endpoints from docs/API_CONTRACT.md

// OWNER: Amal — see docs/team/03-amal.md and docs/API_CONTRACT.md
// Pattern: copy the structure of modules/_example (routes → service → repository).
import { Router } from 'express';
import { requireRole } from '../../core/middleware/auth.js';
export const basePath = '/api/orders';
export const router = Router();
router.use(requireRole('customer'));
// TODO(Amal): implement endpoints from docs/API_CONTRACT.md

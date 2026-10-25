// OWNER: Yaman — see docs/team/01-yaman.md and docs/API_CONTRACT.md
// Pattern: copy the structure of modules/_example (routes → service → repository).
import { Router } from 'express';
import { requireRole } from '../../core/middleware/auth.js';
export const basePath = '/api/admin';
export const router = Router();
router.use(requireRole('admin'));
// TODO(Yaman): implement endpoints from docs/API_CONTRACT.md

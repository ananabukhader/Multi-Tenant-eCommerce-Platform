import { Router } from 'express';
import { requireRole } from '../../core/middleware/auth.js';

export const basePath = '/api/admin';
export const router = Router();
router.use(requireRole('admin'));

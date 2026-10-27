// OWNER: Amal
import { Router } from 'express';
import { z } from 'zod';

import { requireRole } from '../../core/middleware/auth.js';
import { validate } from '../../core/middleware/validate.js';
import { getOrder } from './service.js';

export const basePath = '/api/orders';
export const router = Router();

router.use(requireRole('customer'));

const orderParams = z.object({
  orderId: z.coerce.number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER),
});

router.get(
  '/:orderId',
  validate({ params: orderParams }),
  async (req, res, next) => {
    try {
      const order = await getOrder(
        req.user.id,
        req.params.orderId,
      );

      res.json({ data: order });
    } catch (err) {
      next(err);
    }
  },
);
import { Router } from 'express';
import { z } from 'zod';

import { requireRole } from '../../core/middleware/auth.js';
import { validate } from '../../core/middleware/validate.js';
import {
  checkout,
  getOrder,
  listOrders,
  cancelOrder,
} from './service.js';
import {
  checkoutBody,
  listOrdersQuery,
  idempotencyKey,
} from './schemas.js';
export const basePath = '/api/orders';
export const router = Router();

router.use(requireRole('customer'));
router.post(
  '/',
  validate({ body: checkoutBody }),
  async (req, res, next) => {
    try {
        const cartKey = `cart:u:${req.user.id}`;
        const requestKey = idempotencyKey.parse(
          req.get('Idempotency-Key'),
        );

            const result = await checkout(
              req.user.id,
              req.body.storeId,
              req.body.shipping,
              cartKey,
              requestKey,
            );

            res.status(201).json({
              data: result.order,
              meta: { cartCleanup: result.cartCleanup },
            });

    } catch (err) {
      next(err);
    }
  },
);

const orderParams = z.object({
  orderId: z.coerce.number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER),
});
router.get(
  '/mine',
  validate({ query: listOrdersQuery }),
  async (req, res, next) => {
    try {
      const result = await listOrders(
        req.user.id,
        req.validQuery,
      );

      res.json({
        data: result.orders,
        meta: { nextCursor: result.nextCursor },
      });
    } catch (err) {
      next(err);
    }
  },
);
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
router.post(
  '/:orderId/cancel',
  validate({ params: orderParams }),
  async (req, res, next) => {
    try {
      const order = await cancelOrder(
        req.user.id,
        req.params.orderId,
      );

      res.json({ data: order });
    } catch (err) {
      next(err);
    }
  },
);
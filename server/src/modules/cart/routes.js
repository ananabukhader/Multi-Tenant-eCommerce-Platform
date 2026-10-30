import { Router } from 'express';
import { identifyCart, refreshGuestCartCookie } from './middleware.js';
import { validate } from '../../core/middleware/validate.js';
import { productParams, quantityBody } from './schemas.js';
import {
  getCart,
  setCartItem,
  incrementCartItem,
  removeCartItem,
  clearCart,
} from './service.js';

export const basePath = '/api/cart';
export const router = Router();

router.use(identifyCart);

router.get('/', async (req, res, next) => {
  try {
    res.json({ data: await getCart(req.cartKey) });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/items/:productId/increment',
  validate({ params: productParams, body: quantityBody }),
  async (req, res, next) => {
    try {
      const cart = await incrementCartItem(
        req.cartKey,
        req.params.productId,
        req.body.quantity,
      );

      refreshGuestCartCookie(req, res);
      res.json({ data: cart });
    } catch (err) {
      next(err);
    }
  },
);

router.put(
  '/items/:productId',
  validate({ params: productParams, body: quantityBody }),
  async (req, res, next) => {
    try {
      const cart = await setCartItem(
        req.cartKey,
        req.params.productId,
        req.body.quantity,
      );

      refreshGuestCartCookie(req, res);
      res.json({ data: cart });
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  '/items/:productId',
  validate({ params: productParams }),
  async (req, res, next) => {
    try {
      const cart = await removeCartItem(
        req.cartKey,
        req.params.productId,
      );

      refreshGuestCartCookie(req, res);
      res.json({ data: cart });
    } catch (err) {
      next(err);
    }
  },
);

router.delete('/', async (req, res, next) => {
  try {
    await clearCart(req.cartKey);
    refreshGuestCartCookie(req, res);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
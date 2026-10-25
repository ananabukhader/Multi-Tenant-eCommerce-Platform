import { Router } from 'express';
import { requireMerchant } from '../../core/middleware/auth.js';
import { validate } from '../../core/middleware/validate.js';
import { idParams, listQuery, stockBody } from './schemas.js';
import * as service from './service.js';

export const basePath = '/api/example';
export const router = Router();

router.use(requireMerchant); // every route below has req.tenantId + req.storeId from the session

router.get('/products', validate({ query: listQuery }), async (req, res, next) => {
  try {
    const { items, nextCursor } = await service.listProducts(req.tenantId, req.storeId, req.validQuery);
    res.json({ data: items, meta: { nextCursor } });
  } catch (e) { next(e); }
});

router.patch('/products/:productId/stock', validate({ params: idParams, body: stockBody }), async (req, res, next) => {
  try {
    res.json({ data: await service.setStock(req.tenantId, req.storeId, req.params.productId, req.body.stockQuantity) });
  } catch (e) { next(e); }
});

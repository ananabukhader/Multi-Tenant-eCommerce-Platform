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

// ---- UC-11 Products ------------------------------------------------------
import * as products from './products.service.js';

const idParam = z.object({ productId: z.coerce.number().int().positive() });
const bool = z.enum(['true', 'false']).transform((v) => v === 'true');
const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  active: bool.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(200).optional(),
});
const newProduct = z.object({
  sku: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(60),
  price: z.coerce.number().positive().max(99999999),
});
const createBody = newProduct.extend({ stockQty: z.coerce.number().int().min(0).default(0) });

router.get('/products', validate({ query: listQuery }), wrap(async (req, res) => {
  const r = await products.listProducts(req.tenantId, req.storeId, req.validQuery);
  res.json({ data: r.items, nextCursor: r.nextCursor });
}));

router.post('/products', validate({ body: createBody }), wrap(async (req, res) => {
  res.status(201).json({ data: await products.createProduct(req.tenantId, req.storeId, req.body) });
}));

router.put('/products/:productId', validate({ params: idParam, body: newProduct }), wrap(async (req, res) => {
  res.json({ data: await products.editProduct(req.tenantId, req.storeId, req.params.productId, req.body) });
}));

router.patch('/products/:productId/active', validate({ params: idParam, body: z.object({ active: z.boolean() }) }), wrap(async (req, res) => {
  res.json({ data: await products.toggleActive(req.tenantId, req.storeId, req.params.productId, req.body.active) });
}));

router.patch('/products/:productId/stock', validate({ params: idParam, body: z.object({ stockQty: z.coerce.number().int().min(0) }) }), wrap(async (req, res) => {
  res.json({ data: await products.updateStock(req.tenantId, req.storeId, req.params.productId, req.body.stockQty) });
}));

router.get('/inventory/low-stock', validate({ query: z.object({ threshold: z.coerce.number().int().min(0).default(5) }) }), wrap(async (req, res) => {
  res.json({ data: await products.getLowStock(req.tenantId, req.storeId, req.validQuery.threshold) });
}));

// ---- UC-13 Orders --------------------------------------------------------
import * as orders from './orders.service.js';
import { isValidStatus } from '../../core/orderStatus.js';

const orderParam = z.object({ orderId: z.coerce.number().int().positive() });
const statusEnum = z.string().refine(isValidStatus, 'Invalid status');
const ordersQuery = z.object({
  status: statusEnum.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(200).optional(),
});

router.get('/orders', validate({ query: ordersQuery }), wrap(async (req, res) => {
  const r = await orders.listOrders(req.tenantId, req.storeId, req.validQuery);
  res.json({ data: r.items, nextCursor: r.nextCursor });
}));

router.get('/orders/:orderId', validate({ params: orderParam }), wrap(async (req, res) => {
  res.json({ data: await orders.getOrder(req.tenantId, req.storeId, req.params.orderId) });
}));

router.patch('/orders/:orderId/status', validate({ params: orderParam, body: z.object({ status: statusEnum }) }), wrap(async (req, res) => {
  res.json({ data: await orders.changeStatus(req.tenantId, req.storeId, req.params.orderId, req.body.status) });
}));

// ---- UC-14 Sales dashboard ----------------------------------------------
import * as sales from './sales.service.js';

const salesQuery = z.object({
  period: z.enum(['day', 'week', 'month', 'year']).default('week'),
  anchor: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(() => new Date().toISOString().slice(0, 10)),
});

router.get('/sales', validate({ query: salesQuery }), wrap(async (req, res) => {
  const { period, anchor } = req.validQuery;
  const r = await sales.getSales(req.tenantId, req.storeId, period, anchor);
  res.set('X-Cache', r.cached ? 'HIT' : 'MISS');
  res.json({ data: r.data });
}));

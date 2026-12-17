// Usage: cd server && SHOPPER_LOCAL_TEST=1 node ../scripts/speed/checkout.mjs
import { randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import { pool, query, withTransaction } from '../../server/src/core/db.js';
import { redis } from '../../server/src/core/redis.js';

const require = createRequire(new URL('../../server/package.json', import.meta.url));
const bcrypt = require('bcrypt');
const run = randomBytes(8).toString('hex');
const baseUrl = 'http://127.0.0.1:4000';
const count = 30;
let accountId;
let productId;
const completed = [];

async function request(method, path, body, key) {
  const start = performance.now();
  const response = await fetch(baseUrl + path, {
    method,
    headers: {
      'X-Dev-User': `customer:${accountId}`,
      'Content-Type': 'application/json',
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  const ms = performance.now() - start;
  if (!response.ok) {
    throw new Error(`${method} ${path}: HTTP ${response.status} ${result.error?.code ?? ''}`);
  }
  return { result, ms, status: response.status };
}

function p95(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  return Number(sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(2));
}

async function cleanup() {
  if (!accountId && !productId) return;

  const orderIds = await withTransaction(async tx => {
    let ids = [];
    if (accountId) {
      const customers = await tx.query(
        'SELECT customer_id FROM souqly_app.account_customers WHERE account_id = ?', [accountId],
      );
      const customerIds = customers.map(row => row.customer_id);
      if (customerIds.length) {
        const orders = await tx.query(
          'SELECT id FROM shopdb.orders WHERE store_id = 1 AND customer_id IN (?)', [customerIds],
        );
        ids = orders.map(row => row.id);
        if (ids.length) {
          await tx.query('DELETE FROM shopdb.payments WHERE order_id IN (?)', [ids]);
          await tx.query('DELETE FROM shopdb.order_items WHERE order_id IN (?)', [ids]);
        }
        await tx.query('DELETE FROM souqly_app.checkout_idempotency WHERE account_id = ?', [accountId]);
        if (ids.length) await tx.query('DELETE FROM shopdb.orders WHERE id IN (?)', [ids]);
        await tx.query('DELETE FROM souqly_app.account_customers WHERE account_id = ?', [accountId]);
        await tx.query('DELETE FROM shopdb.customers WHERE id IN (?)', [customerIds]);
      } else {
        await tx.query('DELETE FROM souqly_app.checkout_idempotency WHERE account_id = ?', [accountId]);
      }
      await tx.query('DELETE FROM souqly_app.accounts WHERE id = ?', [accountId]);
    }
    if (productId) await tx.query('DELETE FROM shopdb.products WHERE id = ?', [productId]);
    return ids;
  });

  if (accountId) {
    await redis.del([
      `cart:u:${accountId}`, `cart:u:${accountId}:revision`, `checkout:lock:${accountId}`,
      ...orderIds.map(id => `checkout:cleaned:${id}`),
    ]);
  }
  console.log({ cleanup: 'complete', run, ordersRemoved: orderIds.length });
}

async function main() {
  if (process.env.SHOPPER_LOCAL_TEST !== '1') {
    throw new Error('Set SHOPPER_LOCAL_TEST=1 on the local test database');
  }
  const [session] = await query('SELECT DATABASE() AS db, VERSION() AS mysqlVersion');
  if (session.db !== 'shopdb') throw new Error('Expected local shopdb');

  const health = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(15000) });
  const { data } = await health.json();
  if (!health.ok || data?.mysql !== 'up' || data?.redis !== 'up') {
    throw new Error('Start the local API with MySQL and Redis available');
  }
  if (!redis.isOpen) await redis.connect();
  await redis.ping();

  const product = await query(`
    INSERT INTO shopdb.products
      (tenant_id, store_id, sku, title, category, price, stock_qty, is_active, created_at)
    VALUES (1, 1, ?, 'Checkout speed fixture', 'Test', 1.00, ?, 1, NOW())
  `, [`TEST-SPEED-${run}`, count]);
  productId = product.insertId;

  const passwordHash = await bcrypt.hash(randomBytes(24).toString('hex'), 12);
  const account = await query(`
    INSERT INTO souqly_app.accounts
      (email, password_hash, role, first_name, last_name, country_code)
    VALUES (?, ?, 'customer', 'Speed', 'Fixture', 'PS')
  `, [`speed-${run}@example.com`, passwordHash]);
  accountId = account.insertId;

  console.log({ run, dateUtc: new Date().toISOString(), ...session, storeId: 1, runs: count });
  for (let i = 1; i <= count; i++) {
    const cartPut = await request('PUT', `/api/cart/items/${productId}`, { quantity: 1 });
    const cartGet = await request('GET', '/api/cart');
    const checkout = await request('POST', '/api/orders', {
      storeId: 1,
      shipping: { city: 'Nablus', countryCode: 'PS', phone: '0590000000' },
    }, `speed-${run}-${i}`);

    const orderId = checkout.result.data?.id;
    if (checkout.status !== 201 || orderId == null) {
      throw new Error(`Run ${i}: expected HTTP 201 with order ID`);
    }
    completed.push({ run: i, orderId, cartPut: cartPut.ms, cartGet: cartGet.ms, checkout: checkout.ms });
  }
  console.table(completed);

  const first = await request('GET', '/api/orders/mine?limit=20');
  const cursor = first.result.meta?.nextCursor;
  if (!cursor || first.result.data.length !== 20) throw new Error('Expected 20 orders and a next cursor');
  const next = await request('GET', `/api/orders/mine?limit=20&cursor=${encodeURIComponent(cursor)}`);
  const listedIds = new Set([...first.result.data, ...next.result.data].map(order => String(order.id)));
  if (next.result.data.length !== 10 || listedIds.size !== count ||
      !completed.every(row => listedIds.has(String(row.orderId)))) {
    throw new Error('Expected both history pages to contain exactly the benchmark orders');
  }

  const checkoutP95Ms = p95(completed.map(row => row.checkout));
  console.log({
    completed: completed.length,
    cartPutP95Ms: p95(completed.map(row => row.cartPut)),
    cartGetP95Ms: p95(completed.map(row => row.cartGet)),
    checkoutP95Ms,
    checkoutTargetMet: checkoutP95Ms < 1000,
    historyFirstPageMs: Number(first.ms.toFixed(2)),
    historySecondPageMs: Number(next.ms.toFixed(2)),
    historyOrders: listedIds.size,
  });
}
try {
  await main();
} catch (error) {
  console.error(`[speed ${run}]`, error.message);
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error(`[speed ${run}] cleanup failed`, { accountId, productId }, error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
    if (redis.isOpen) await redis.quit();
  }
}

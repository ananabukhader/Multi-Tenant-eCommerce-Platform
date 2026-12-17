// Usage: cd server && T05_LOCAL_TEST=1 node ../scripts/concurrency/workers.mjs [workers=50] [seconds=60]
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { pool, query, withTransaction } from '../../server/src/core/db.js';
import { redis } from '../../server/src/core/redis.js';

const require = createRequire(new URL('../../server/package.json', import.meta.url));
const bcrypt = require('bcrypt');
const workerCount = Number(process.argv[2] ?? 50);
const seconds = Number(process.argv[3] ?? 60);
const baseUrl = 'http://127.0.0.1:4000';
const initialStock = 10000;
const run = randomBytes(8).toString('hex');
const accountIds = [];
const productIds = [];
const timings = { cart: [], checkout: [], cancel: [] };
const errors = {};
const checkoutIds = new Set();
const cancelledIds = new Set();

async function request(kind, path, method, accountId, body, key) {
  const start = performance.now();
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Dev-User': `customer:${accountId}`,
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    const result = JSON.parse(text);
    if (!response.ok) {
      throw new Error(result.error?.code ?? `HTTP_${response.status}`);
    }
    return result.data;
  } finally {
    timings[kind].push(performance.now() - start);
  }
}

async function worker(accountId, deadline) {
  let attempt = 0;
  let orderToCancel;
  while (performance.now() < deadline) {
    if (orderToCancel !== undefined) {
      const orderId = orderToCancel;
      orderToCancel = undefined;
      try {
        await request('cancel', `/api/orders/${orderId}/cancel`, 'POST', accountId);
        cancelledIds.add(String(orderId));
      } catch (error) {
        const type = `cancel:${error.message}`;
        errors[type] = (errors[type] ?? 0) + 1;
      }
      continue;
    }

    attempt++;
    let kind = 'cart';
    try {
      const productId = productIds[(accountId + attempt) % productIds.length];
      await request('cart', `/api/cart/items/${productId}`, 'PUT', accountId, { quantity: 1 });
      if (performance.now() >= deadline) break;

      kind = 'checkout';
      const order = await request('checkout', '/api/orders', 'POST', accountId, {
        storeId: 1,
        shipping: { city: 'Nablus', countryCode: 'PS', phone: '0590000000' },
      }, `t05-${run}-${accountId}-${attempt}`);
      if (order?.id == null) throw new Error('MISSING_ORDER_ID');
      if (checkoutIds.has(String(order.id))) throw new Error('DUPLICATE_ORDER_ID');
      checkoutIds.add(String(order.id));
      if (attempt % 2 === 0) orderToCancel = order.id;
    } catch (error) {
      const type = `${kind}:${error.message}`;
      errors[type] = (errors[type] ?? 0) + 1;
    }
  }
}

async function findOrders(execute) {
  if (!accountIds.length) return [];
  return execute(`
    SELECT o.id, o.status
    FROM shopdb.orders o
    JOIN souqly_app.account_customers ac
      ON ac.customer_id = o.customer_id AND ac.store_id = o.store_id
    WHERE ac.account_id IN (?)
  `, [accountIds]);
}

function p95(samples) {
  if (!samples.length) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  return Number(sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(2));
}

async function verify() {
  const orders = await findOrders(query);
  const orderIds = orders.map(row => row.id);
  if (!orderIds.length) throw new Error('No orders to verify');

  const items = await query(`
    SELECT order_id, product_id, quantity
    FROM shopdb.order_items WHERE order_id IN (?)
  `, [orderIds]);
  const payments = await query(`
    SELECT order_id, provider
    FROM shopdb.payments WHERE order_id IN (?)
  `, [orderIds]);
  const keys = await query(`
    SELECT account_id, request_key, order_id
    FROM souqly_app.checkout_idempotency WHERE account_id IN (?)
  `, [accountIds]);
  const stocks = await query(
    'SELECT id, stock_qty FROM shopdb.products WHERE id IN (?)', [productIds],
  );

  const allowedProducts = new Set(productIds.map(String));
  const linesByOrder = Map.groupBy(items, row => String(row.order_id));
  const paymentsByOrder = Map.groupBy(payments, row => String(row.order_id));
  const unitsByProduct = new Map(productIds.map(id => [String(id), 0]));
  const dbIds = new Set(orderIds.map(String));
  let invalidItems = 0;
  let invalidPayments = 0;
  let statusMismatches = 0;

  for (const order of orders) {
    const id = String(order.id);
    const isCancelled = order.status === 'cancelled';
    const lines = linesByOrder.get(id) ?? [];
    const orderPayments = paymentsByOrder.get(id) ?? [];
    if (isCancelled !== cancelledIds.has(id)) statusMismatches++;
    if (lines.length !== 1 || Number(lines[0]?.quantity) !== 1 ||
        !allowedProducts.has(String(lines[0]?.product_id))) {
      invalidItems++;
    } else if (!isCancelled) {
      const product = String(lines[0].product_id);
      unitsByProduct.set(product, unitsByProduct.get(product) + 1);
    }
    if (isCancelled ? orderPayments.length !== 0 :
      orderPayments.length !== 1 || orderPayments[0].provider !== 'cod') {
      invalidPayments++;
    }
  }

  const stock = stocks.map(row => ({
    productId: row.id,
    initial: initialStock,
    remaining: Number(row.stock_qty),
    sold: unitsByProduct.get(String(row.id)),
  }));
  const stockBalanced = stocks.length === productIds.length &&
    stock.every(row => row.remaining >= 0 && row.initial === row.remaining + row.sold);

  const uniqueKeys = new Set(keys.map(row => `${row.account_id}:${row.request_key}`));
  const keyedOrderIds = new Set(keys.map(row => String(row.order_id)));
  const duplicateKeys = keys.length - uniqueKeys.size;
  const idempotencyMatchesOrders = keys.length === dbIds.size &&
    keyedOrderIds.size === dbIds.size &&
    [...keyedOrderIds].every(id => dbIds.has(id));
  const responsesMatch = dbIds.size === checkoutIds.size &&
    [...dbIds].every(id => checkoutIds.has(id));

  console.table(stock);
  console.log({
    orders: orders.length, cancelled: cancelledIds.size, invalidItems,
    invalidPayments, statusMismatches, duplicateKeys, idempotencyMatchesOrders,
    responsesMatch, stockBalanced,
  });
  if (!stockBalanced || invalidItems || invalidPayments || statusMismatches ||
      duplicateKeys || !idempotencyMatchesOrders || !responsesMatch || !cancelledIds.size) {
    throw new Error('Mixed workload invariant failed');
  }
}

async function cleanup() {
  if (!accountIds.length && !productIds.length) return;

  const orderIds = await withTransaction(async tx => {
    const orders = await findOrders(tx.query);
    const ids = orders.map(order => order.id);
    if (ids.length) {
      await tx.query('DELETE FROM shopdb.payments WHERE order_id IN (?)', [ids]);
      await tx.query('DELETE FROM shopdb.order_items WHERE order_id IN (?)', [ids]);
      await tx.query('DELETE FROM shopdb.orders WHERE id IN (?)', [ids]);
    }
    if (accountIds.length) {
      const customers = await tx.query(`
        SELECT customer_id FROM souqly_app.account_customers WHERE account_id IN (?)
      `, [accountIds]);
      await tx.query(
        'DELETE FROM souqly_app.checkout_idempotency WHERE account_id IN (?)', [accountIds],
      );
      await tx.query('DELETE FROM souqly_app.account_customers WHERE account_id IN (?)', [accountIds]);
      if (customers.length) {
        await tx.query('DELETE FROM shopdb.customers WHERE id IN (?)',
          [customers.map(row => row.customer_id)]);
      }
      await tx.query('DELETE FROM souqly_app.accounts WHERE id IN (?)', [accountIds]);
    }
    if (productIds.length) {
      await tx.query('DELETE FROM shopdb.products WHERE id IN (?)', [productIds]);
    }
    return ids;
  });

  const keys = [
    ...accountIds.flatMap(id => [
      `cart:u:${id}`, `cart:u:${id}:revision`, `checkout:lock:${id}`,
    ]),
    ...orderIds.map(id => `checkout:cleaned:${id}`),
  ];
  if (keys.length) await redis.del(keys);
  console.log({ cleanup: 'complete', run, orders: orderIds.length });
}

async function main() {
  if (process.env.T05_LOCAL_TEST !== '1' ||
      !Number.isInteger(workerCount) || workerCount < 1 || workerCount > 100 ||
      !Number.isInteger(seconds) || seconds < 1 || seconds > 120) {
    throw new Error('Use T05_LOCAL_TEST=1 with 1–100 workers and 1–120 seconds');
  }

  const [session] = await query('SELECT DATABASE() AS db, VERSION() AS version');
  if (session.db !== 'shopdb') throw new Error('Expected local shopdb');
  const health = await fetch(`${baseUrl}/api/health`).then(response => response.json());
  if (health.data?.mysql !== 'up' || health.data?.redis !== 'up') {
    throw new Error('API requires MySQL and Redis up');
  }
  if (!redis.isOpen) await redis.connect();
  await redis.ping();

  console.log({ run, startedAt: new Date().toISOString(), mysqlVersion: session.version,
    workers: workerCount, seconds });
  for (let i = 1; i <= 2; i++) {
    const product = await query(`
      INSERT INTO shopdb.products
        (tenant_id, store_id, sku, title, category, price, stock_qty, is_active, created_at)
      VALUES (1, 1, ?, ?, 'Test', 1.00, ?, 1, NOW())
    `, [`TEST-T05-${run}-${i}`, `T05 test product ${i}`, initialStock]);
    productIds.push(product.insertId);
  }

  const hash = await bcrypt.hash(randomBytes(24).toString('hex'), 12);
  for (let i = 1; i <= workerCount; i++) {
    const account = await query(`
      INSERT INTO souqly_app.accounts
        (email, password_hash, role, first_name, last_name, country_code)
      VALUES (?, ?, 'customer', 'T05', ?, 'PS')
    `, [`t05-${run}-${i}@example.com`, hash, `Worker ${i}`]);
    accountIds.push(account.insertId);
  }

  const started = performance.now();
  await Promise.all(accountIds.map(id => worker(id, started + seconds * 1000)));
  const elapsed = (performance.now() - started) / 1000;
  console.log({
    elapsedSeconds: Number(elapsed.toFixed(2)),
    successfulCheckouts: checkoutIds.size,
    successfulCancellations: cancelledIds.size,
    successfulOrderOperationsPerSecond: Number(((checkoutIds.size + cancelledIds.size) / elapsed).toFixed(2)),
    p95Ms: Object.fromEntries(Object.entries(timings).map(([kind, samples]) => [kind, p95(samples)])),
    errors,
  });

  await verify();
  const unexpected = Object.keys(errors).filter(type => type !== 'checkout:INSUFFICIENT_STOCK');
  if (unexpected.length) throw new Error(`Unexpected errors: ${unexpected.join(', ')}`);
  console.log('PASS: mixed workload and SQL invariants');
}

try {
  await main();
} catch (error) {
  console.error(`[T05 ${run}]`, error.message);
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error(`[T05 ${run}] cleanup failed`, { accountIds, productIds }, error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
    if (redis.isOpen) await redis.quit();
  }
}

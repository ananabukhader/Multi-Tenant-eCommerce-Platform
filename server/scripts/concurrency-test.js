import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';

import { pool, query } from '../src/core/db.js';

const BASE_URL = 'http://localhost:4000';
const PRODUCT_ID = Number(process.env.TEST_PRODUCT_ID);
const STORE_ID = 1;
const CUSTOMER_COUNT = 20;

const runId = randomBytes(6).toString('hex');
const accounts = [];
async function createTestAccounts() {
  const password = randomBytes(24).toString('hex');
  const passwordHash = await bcrypt.hash(password, 12);

  for (let i = 1; i <= CUSTOMER_COUNT; i++) {
    const email = `concurrency-${runId}-${i}@example.com`;

    const result = await query(
      `INSERT INTO souqly_app.accounts (
         email,
         password_hash,
         role,
         first_name,
         last_name,
         country_code
       ) VALUES (?, ?, 'customer', 'Concurrency', ?, 'PS')`,
      [email, passwordHash, `Test ${i}`],
    );

    accounts.push({
      id: result.insertId,
      email,
    });

    console.log(`Created test account: ${result.insertId} (${email})`);
  }
}
async function addProductToCart(accountId) {
  const response = await fetch(
    `${BASE_URL}/api/cart/items/${PRODUCT_ID}`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Dev-User': `customer:${accountId}`,
      },
      body: JSON.stringify({ quantity: 1 }),
    },
  );

  const body = await response.json();

  if (!response.ok) {
    throw new Error(
      `Could not prepare cart for account ${accountId}: ` +
      JSON.stringify(body),
    );
  }
}

async function submitCheckout(accountId) {
  try {
    const response = await fetch(`${BASE_URL}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Dev-User': `customer:${accountId}`,
      },
      body: JSON.stringify({
        storeId: STORE_ID,
        shipping: {
          city: 'Nablus',
          countryCode: 'PS',
          phone: '0590000000',
        },
      }),
    });

    return {
      accountId,
      status: response.status,
      body: await response.json(),
    };
  } catch (err) {
    return {
      accountId,
      status: null,
      error: err.message,
    };
  }
}
async function main() {
  if (!Number.isSafeInteger(PRODUCT_ID) || PRODUCT_ID < 1) {
    throw new Error('Set TEST_PRODUCT_ID to a valid test product ID');
  }
  const products = await query(
   `SELECT id, store_id AS storeId, sku, title, category,
           stock_qty AS stockQty, is_active AS active
    FROM products
    WHERE id = ?`,
    [PRODUCT_ID],
  );

  const product = products[0];

  if (
    !product ||
    product.storeId !== STORE_ID ||
       product.stockQty !== 5 ||
       product.active !== 1 ||
       !product.sku.startsWith('TEST-') ||
       product.title !== 'Concurrency test product' ||
       product.category !== 'Test'
  ) {
    throw new Error(
'Use an active concurrency test product in store 1 with stock 5',
    );
  }

  console.log(`Test run: ${runId}`);
  await createTestAccounts();

  await Promise.all(
    accounts.map((account) => addProductToCart(account.id)),
  );

  console.log('All carts prepared. Starting concurrent checkouts...');

  const results = await Promise.all(
    accounts.map((account) => submitCheckout(account.id)),
  );

  const successful = results.filter((result) => result.status === 201);
  const insufficient = results.filter(
    (result) =>
      result.status === 409 &&
      result.body?.error?.code === 'INSUFFICIENT_STOCK',
  );
  const unexpected = results.filter(
    (result) =>
      result.status !== 201 &&
      !(
        result.status === 409 &&
        result.body?.error?.code === 'INSUFFICIENT_STOCK'
      ),
  );

  const stockRows = await query(
    'SELECT stock_qty AS stockQty FROM products WHERE id = ?',
    [PRODUCT_ID],
  );

  console.table(results.map((result) => ({
    accountId: result.accountId,
    status: result.status,
    orderId: result.body?.data?.id ?? null,
    error: result.body?.error?.code ?? result.error ?? '',
  })));

  console.log({
    successfulOrders: successful.length,
    insufficientStock: insufficient.length,
    unexpectedResponses: unexpected.length,
    remainingStock: stockRows[0].stockQty,
  });

  if (
    successful.length !== 5 ||
    insufficient.length !== 15 ||
    unexpected.length !== 0 ||
    stockRows[0].stockQty !== 0
  ) {
    throw new Error('Concurrency test did not meet expected results');
  }

  console.log('Concurrency response and stock checks passed.');
}

main()
  .catch((err) => {
    console.error('Concurrency test failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

import { conflict } from '../../core/errors.js';

export async function findCustomerAccount(tx, accountId) {
  const rows = await tx.query(
    `SELECT
       id,
       email,
       first_name AS firstName,
       last_name AS lastName
     FROM souqly_app.accounts
     WHERE id = ?
       AND role = 'customer'
       AND is_active = 1`,
    [accountId],
  );

  return rows[0] ?? null;
}

export async function findCheckoutStore(tx, storeId) {
  const rows = await tx.query(
    `SELECT
       s.id,
       s.tenant_id AS tenantId,
       s.currency
     FROM stores s
     LEFT JOIN souqly_app.store_settings ss
       ON ss.store_id = s.id
     WHERE s.id = ?
       AND (ss.status IS NULL OR ss.status = 'active')`,
    [storeId],
  );

  return rows[0] ?? null;
}
export async function upsertStoreCustomer(
  tx,
  account,
  store,
  shipping,
) {
  const result = await tx.query(
    `INSERT INTO customers (
       tenant_id,
       store_id,
       email,
       first_name,
       last_name,
       phone,
       city,
       country_code,
       created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       id = LAST_INSERT_ID(id),
       phone = VALUES(phone),
       city = VALUES(city),
       country_code = VALUES(country_code)`,
    [
      store.tenantId,
      store.id,
      account.email,
      account.firstName,
      account.lastName,
      shipping.phone,
      shipping.city,
      shipping.countryCode,
    ],
  );

  return result.insertId;
}
export async function linkAccountCustomer(
  tx,
  accountId,
  storeId,
  customerId,
) {
  await tx.query(
    `INSERT IGNORE INTO souqly_app.account_customers (
       account_id,
       store_id,
       customer_id
     ) VALUES (?, ?, ?)`,
    [accountId, storeId, customerId],
  );

  const rows = await tx.query(
    `SELECT customer_id
     FROM souqly_app.account_customers
     WHERE account_id = ?
       AND store_id = ?
       AND customer_id = ?`,
    [accountId, storeId, customerId],
  );

  if (rows.length === 0) {
    throw conflict(
      'CUSTOMER_LINK_CONFLICT',
      'Could not link the customer to this account',
    );
  }
}
export async function lockCheckoutProducts(
  tx,
  tenantId,
  storeId,
  productIds,
) {
  if (productIds.length === 0) return [];

  return tx.query(
    `SELECT
       id,
       title,
       price,
       stock_qty AS stockQty
     FROM products
     WHERE id IN (?)
       AND tenant_id = ?
       AND store_id = ?
       AND is_active = 1
     ORDER BY id
     FOR UPDATE`,
    [productIds, tenantId, storeId],
  );
}
export async function insertOrder(tx, {
  store,
  customerId,
  orderNumber,
  subtotal,
  itemCount,
  shipping,
}) {
  const result = await tx.query(
    `INSERT INTO orders (
       tenant_id,
       store_id,
       customer_id,
       order_number,
       status,
       channel,
       currency,
       subtotal,
       shipping_fee,
       discount,
       total,
       item_count,
       shipping_city,
       shipping_country,
       created_at,
       updated_at
     ) VALUES (
       ?, ?, ?, ?, 'pending', 'web', ?,
       ?, 0.00, 0.00, ?, ?, ?, ?, NOW(), NOW()
     )`,
    [
      store.tenantId,
      store.id,
      customerId,
      orderNumber,
      store.currency,
      subtotal,
      subtotal,
      itemCount,
      shipping.city,
      shipping.countryCode,
    ],
  );

  return result.insertId;
}
export async function insertOrderItems(
  tx,
  tenantId,
  orderId,
  items,
) {
  const rows = items.map((item) => [
    tenantId,
    orderId,
    item.productId,
    item.quantity,
    item.unitPrice,
    item.lineTotal,
  ]);

  await tx.query(
    `INSERT INTO order_items (
       tenant_id,
       order_id,
       product_id,
       quantity,
       unit_price,
       line_total
     ) VALUES ?`,
    [rows],
  );
}
export async function decreaseStock(
  tx,
  tenantId,
  storeId,
  productId,
  quantity,
) {
  const result = await tx.query(
    `UPDATE products
     SET stock_qty = stock_qty - ?
     WHERE id = ?
       AND tenant_id = ?
       AND store_id = ?
       AND is_active = 1
       AND stock_qty >= ?`,
    [quantity, productId, tenantId, storeId, quantity],
  );

  if (result.affectedRows !== 1) {
    throw conflict(
      'INSUFFICIENT_STOCK',
      'Stock changed during checkout',
    );
  }
}

export async function insertCodPayment(tx, store, orderId, total) {
  await tx.query(
    `INSERT INTO payments (
       tenant_id,
       order_id,
       provider,
       status,
       amount,
       currency,
       created_at
     ) VALUES (?, ?, 'cod', 'authorized', ?, ?, NOW())`,
    [
      store.tenantId,
      orderId,
      total,
      store.currency,
    ],
  );
}
export async function findStoreCartProductIds(
  tx,
  tenantId,
  storeId,
  productIds,
) {
  if (productIds.length === 0) return [];

  const rows = await tx.query(
    `SELECT id
     FROM products
     WHERE id IN (?)
       AND tenant_id = ?
       AND store_id = ?
     ORDER BY id`,
    [productIds, tenantId, storeId],
  );

  return rows.map((row) => String(row.id));
}
export async function findOwnedOrder(tx, accountId, orderId) {
  const rows = await tx.query(
    `SELECT
       o.id,
       o.order_number AS orderNumber,
       o.store_id AS storeId,
       s.name AS storeName,
       o.status,
       o.currency,
       o.subtotal,
       o.shipping_fee AS shippingFee,
       o.discount,
       o.total,
       o.item_count AS itemCount,
       o.shipping_city AS shippingCity,
       o.shipping_country AS shippingCountry,
       o.created_at AS createdAt
     FROM orders o
     JOIN souqly_app.account_customers ac
       ON ac.customer_id = o.customer_id
       AND ac.store_id = o.store_id
     JOIN stores s
       ON s.id = o.store_id
       AND s.tenant_id = o.tenant_id
     WHERE o.id = ?
       AND ac.account_id = ?`,
    [orderId, accountId],
  );

  return rows[0] ?? null;
}
export async function findOrderItems(tx, orderId) {
  return tx.query(
    `SELECT
       oi.product_id AS productId,
       p.title,
       oi.unit_price AS unitPrice,
       oi.quantity,
       oi.line_total AS lineTotal
     FROM order_items oi
     JOIN products p
       ON p.id = oi.product_id
       AND p.tenant_id = oi.tenant_id
     WHERE oi.order_id = ?
     ORDER BY oi.id`,
    [orderId],
  );
}

export async function findOrderPayment(tx, orderId) {
  const rows = await tx.query(
    `SELECT provider, status
     FROM payments
     WHERE order_id = ?
     ORDER BY id DESC
     LIMIT 1`,
    [orderId],
  );

  return rows[0] ?? null;
}
export async function findAccountCustomerIds(db, accountId) {
  const rows = await db.query(
    `SELECT customer_id
     FROM souqly_app.account_customers
     WHERE account_id = ?`,
    [accountId],
  );

  return rows.map((row) => row.customer_id);
}

export async function findCustomerOrders(
  db,
  customerIds,
  { status, cursorId, limit, excludedStoreIds = [] },
) {
  if (customerIds.length === 0) return [];

  let sql = `
    SELECT
      o.id,
      o.order_number AS orderNumber,
      o.store_id AS storeId,
      s.name AS storeName,
      o.status,
      o.currency,
      o.total,
      o.item_count AS itemCount,
      o.created_at AS createdAt
    FROM orders o
    JOIN stores s
      ON s.id = o.store_id
      AND s.tenant_id = o.tenant_id
    WHERE o.customer_id IN (?)
  `;

  const params = [customerIds];

  if (excludedStoreIds.length) {
    sql += ' AND o.store_id NOT IN (?)';
    params.push(excludedStoreIds);
  }

  if (status) {
    sql += ' AND o.status = ?';
    params.push(status);
  }

  if (cursorId !== null) {
    sql += ' AND o.id < ?';
    params.push(cursorId);
  }

  sql += ' ORDER BY o.id DESC LIMIT ?';
  params.push(limit + 1);

  return db.query(sql, params);
}
export async function lockOwnedOrder(tx, accountId, orderId) {
  const rows = await tx.query(
    `SELECT
       o.id,
       o.tenant_id AS tenantId,
       o.store_id AS storeId,
       o.status
     FROM orders o
     JOIN souqly_app.account_customers ac
       ON ac.customer_id = o.customer_id
       AND ac.store_id = o.store_id
     WHERE o.id = ?
       AND ac.account_id = ?
     FOR UPDATE`,
    [orderId, accountId],
  );

  return rows[0] ?? null;
}
export async function findItemsForCancellation(tx, orderId) {
  return tx.query(
    `SELECT
       product_id AS productId,
       quantity
     FROM order_items
     WHERE order_id = ?
     ORDER BY product_id`,
    [orderId],
  );
}

export async function markOrderCancelled(tx, orderId) {
  await tx.query(
    `UPDATE orders
     SET status = 'cancelled',
         updated_at = NOW()
     WHERE id = ?`,
    [orderId],
  );
}

export async function restoreStock(
  tx,
  tenantId,
  storeId,
  productId,
  quantity,
) {
  const result = await tx.query(
    `UPDATE products
     SET stock_qty = stock_qty + ?
     WHERE id = ?
       AND tenant_id = ?
       AND store_id = ?`,
    [quantity, productId, tenantId, storeId],
  );

  if (result.affectedRows !== 1) {
    throw conflict(
      'STOCK_RESTORE_FAILED',
      'Could not restore stock for a product',
    );
  }
}

export async function deleteAuthorizedCodPayment(tx, orderId) {
  await tx.query(
    `DELETE FROM payments
     WHERE order_id = ?
       AND provider = 'cod'
       AND status = 'authorized'`,
    [orderId],
  );
}
export async function lockIdempotencyRecord(
  tx,
  accountId,
  requestKey,
  requestHash,
) {
  await tx.query(
    `INSERT INTO souqly_app.checkout_idempotency (
       account_id,
       request_key,
       request_hash
     ) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE request_key = request_key`,
    [accountId, requestKey, requestHash],
  );

  const rows = await tx.query(
    `SELECT
       request_hash AS requestHash,
       order_id AS orderId,
       cart_revision AS cartRevision,
       purchased_items AS purchasedItems
     FROM souqly_app.checkout_idempotency
     WHERE account_id = ?
       AND request_key = ?
     FOR UPDATE`,
    [accountId, requestKey],
  );

  return rows[0];
}

export async function saveIdempotencyOrder(
  tx,
  accountId,
  requestKey,
  orderId,
  cartRevision,
  purchasedItems,
) {
  await tx.query(
    `UPDATE souqly_app.checkout_idempotency
     SET order_id = ?,
         cart_revision = ?,
         purchased_items = ?
     WHERE account_id = ?
       AND request_key = ?`,
    [
      orderId,
      cartRevision,
      JSON.stringify(purchasedItems),
      accountId,
      requestKey,
    ],
  );
}
import {
  AppError,
  badRequest,
  conflict,
  notFound,
} from '../../core/errors.js';
import { createHash, randomBytes } from 'node:crypto';
import {
  findStoreTenant, query, queryForTenant, withTransaction,
} from '../../core/db.js';
import { redis } from '../../core/redis.js';
import * as repository from './repository.js';
import { emit, EVENTS } from '../../core/events.js';
import { decodeCursor, page } from '../../core/pagination.js';
import { config } from '../../config.js';
import { canCustomerCancel } from '../../core/orderStatus.js';
import { logger } from '../../core/logger.js';
function toCents(price) {
  const [whole, fraction = ''] = String(price).split('.');

  return BigInt(whole) * 100n +
    BigInt(fraction.padEnd(2, '0'));
}

function formatMoney(cents) {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}

function prepareOrderItems(products, quantities) {
  const productsById = new Map(
    products.map((product) => [String(product.id), product]),
  );

  const shortages = [];
  const items = [];
  let subtotalCents = 0n;
  let itemCount = 0;

  for (const [productId, quantity] of Object.entries(quantities)) {
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 65535
    ) {
      throw badRequest(
        'INVALID_CART_QUANTITY',
        'Cart contains an invalid quantity',
      );
    }

    const product = productsById.get(productId);

    if (!product || quantity > product.stockQty) {
      shortages.push({
        productId: Number(productId),
        requested: quantity,
        available: product?.stockQty ?? 0,
      });

      continue;
    }

    const lineCents = toCents(product.price) * BigInt(quantity);

    items.push({
      productId: product.id,
      title: product.title,
      quantity,
      unitPrice: product.price,
      lineTotal: formatMoney(lineCents),
    });

    subtotalCents += lineCents;
    itemCount += quantity;
  }

  if (shortages.length > 0) {
    throw conflict(
      'INSUFFICIENT_STOCK',
      'Some products are unavailable or have insufficient stock',
      shortages,
    );
  }

  if (items.length === 0) {
    throw badRequest(
      'CART_EMPTY_FOR_STORE',
      'Your cart has no items for this store',
    );
  }

  if (itemCount > 65535 || subtotalCents > 999999999999n) {
    throw badRequest(
      'ORDER_LIMIT_EXCEEDED',
      'Order exceeds the supported quantity or total',
    );
  }

  return {
    items,
    itemCount,
    subtotal: formatMoney(subtotalCents),
  };
}

function orderDb(tenantId) {
  return {
    query: tenantId == null ? query : (sql, params) => queryForTenant(tenantId, sql, params),
  };
}

async function orderLocations() {
  if (!config.shardingEnabled) return [{ tenantId: null, excludedStoreIds: [] }];

  const rows = await query(`
    SELECT s.store_id AS storeId, m.tenant_id AS tenantId, m.shard_id AS shardId
    FROM souqly_app.shard_stores s
    JOIN souqly_app.tenant_shards m ON m.tenant_id = s.tenant_id
    WHERE m.shard_id <> 0
  `);
  const primary = { tenantId: null, excludedStoreIds: rows.map(row => Number(row.storeId)) };
  const byShard = new Map(rows.map(row => [
    row.shardId, { tenantId: row.tenantId, excludedStoreIds: [] },
  ]));
  return [primary, ...byShard.values()];
}

async function locateOwnedOrder(accountId, orderId) {
  for (const { tenantId, excludedStoreIds } of await orderLocations()) {
    const db = orderDb(tenantId);
    const order = await repository.findOwnedOrder(db, accountId, orderId);
    if (order && !excludedStoreIds.includes(Number(order.storeId))) {
      return { db, order, tenantId };
    }
  }
  throw notFound('Order');
}

export async function getOrder(accountId, orderId, tenantId) {
  const location = tenantId === undefined && config.shardingEnabled
    ? await locateOwnedOrder(accountId, orderId)
    : null;
  const db = location?.db ?? orderDb(tenantId);

  const order = location?.order ?? await repository.findOwnedOrder(
    db,
    accountId,
    orderId,
  );

  if (!order) {
    throw notFound('Order');
  }

  const items = await repository.findOrderItems(db, order.id);
  const payment = await repository.findOrderPayment(db, order.id);

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    store: {
      id: order.storeId,
      name: order.storeName,
    },
    status: order.status,
    currency: order.currency,
    subtotal: order.subtotal,
    shippingFee: order.shippingFee,
    discount: order.discount,
    total: order.total,
    itemCount: order.itemCount,
    createdAt: new Date(order.createdAt).toISOString(),
    items,
    shipping: {
      city: order.shippingCity,
      country: order.shippingCountry,
    },
    payment,
  };
}
function parseCartQuantities(cartItems) {
  const quantities = {};

  for (const [productId, value] of Object.entries(cartItems)) {
    const quantity = Number(value);

    if (
      !/^[1-9]\d*$/.test(productId) ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 65535
    ) {
      throw badRequest(
        'INVALID_CART_QUANTITY',
        'Cart contains an invalid product or quantity',
      );
    }

    quantities[productId] = quantity;
  }

  return quantities;
}
async function createOrderInTransaction(
  accountId,
  storeId,
  shipping,
  cartQuantities,
  idempotency,
    cartRevision,
    tenantId,
) {
  const centralAccount = tenantId == null
    ? null
    : await repository.findCustomerAccount({ query }, accountId);
  if (tenantId != null && !centralAccount) throw notFound('Customer account');

  return withTransaction(async (tx) => {
    if (idempotency) {
      const record = await repository.lockIdempotencyRecord(
        tx,
        accountId,
        idempotency.key,
        idempotency.hash,
      );

      if (record.requestHash !== idempotency.hash) {
        throw conflict(
          'IDEMPOTENCY_KEY_CONFLICT',
          'This idempotency key was used with different checkout details',
        );
      }

      if (record.orderId !== null) {
               const purchasedProductIds = record.purchasedItems
                 ? (
                     typeof record.purchasedItems === 'string'
                       ? JSON.parse(record.purchasedItems)
                       : record.purchasedItems
                   )
                 : [];

               return {
                 orderId: record.orderId,
                 purchasedProductIds,
                 cartRevision: record.cartRevision,
                 replayed: true,
               };
      }
    }
    const account = centralAccount ?? await repository.findCustomerAccount(tx, accountId);

    if (!account) {
      throw notFound('Customer account');
    }

    const store = await repository.findCheckoutStore(
      tx,
      storeId,
    );

    if (!store) {
      throw notFound('Store');
    }

    const cartProductIds = Object.keys(cartQuantities);

    const storeProductIds = await repository.findStoreCartProductIds(
      tx,
      store.tenantId,
      store.id,
      cartProductIds,
    );

    const storeQuantities = {};

    for (const productId of storeProductIds) {
      storeQuantities[productId] = cartQuantities[productId];
    }

    const products = await repository.lockCheckoutProducts(
      tx,
      store.tenantId,
      store.id,
      storeProductIds,
    );

    const { items, itemCount, subtotal } = prepareOrderItems(
      products,
      storeQuantities,
    );

    const customerId = await repository.upsertStoreCustomer(
      tx,
      account,
      store,
      shipping,
    );

    await repository.linkAccountCustomer(
      tx,
      accountId,
      store.id,
      customerId,
    );

    const orderNumber = `SQ-${randomBytes(10).toString('hex')}`;

    const orderId = await repository.insertOrder(tx, {
      store,
      customerId,
      orderNumber,
      subtotal,
      itemCount,
      shipping,
    });

    await repository.insertOrderItems(
      tx,
      store.tenantId,
      orderId,
      items,
    );

    for (const item of items) {
      await repository.decreaseStock(
        tx,
        store.tenantId,
        store.id,
        item.productId,
        item.quantity,
      );
    }

    await repository.insertCodPayment(
      tx,
      store,
      orderId,
      subtotal,
    );

    if (idempotency) {
            await repository.saveIdempotencyOrder(
              tx,
              accountId,
              idempotency.key,
              orderId,
              cartRevision,
              storeProductIds,
            );
    }
       return {
         orderId,
         purchasedProductIds: storeProductIds,
         cartRevision,
         replayed: false,
       };
  }, { tenantId });
}
export async function checkout(
  accountId,
  storeId,
  shipping,
  cartKey,
  requestKey,
) {
  const idempotency = requestKey
    ? {
        key: requestKey,
        hash: createHash('sha256')
          .update(JSON.stringify({
            storeId,
            shipping: {
              city: shipping.city,
              countryCode: shipping.countryCode,
              phone: shipping.phone,
            },
          }))
          .digest('hex'),
      }
    : null;

  const lockKey = `checkout:lock:${accountId}`;
  const lockToken = randomBytes(16).toString('hex');

  const locked = await redis.set(lockKey, lockToken, {
    NX: true,
    EX: 120,
  });

  if (!locked) {
    throw conflict(
      'CHECKOUT_IN_PROGRESS',
      'Another checkout is already in progress',
    );
  }

  try {
    const snapshot = await readCartSnapshot(cartKey);
    const cartQuantities = parseCartQuantities(snapshot.items);

    const tenantId = await findStoreTenant({ storeId });
    const result = await createOrderInTransaction(
      accountId,
      storeId,
      shipping,
      cartQuantities,
      idempotency,
      snapshot.revision,
      tenantId,
    );

    if (!result.replayed) {
      for (const productId of result.purchasedProductIds) {
        emit(EVENTS.STOCK_CHANGED, {
          productId: Number(productId),
          storeId,
        });
      }
    }

    let cartCleanup;

    try {
      cartCleanup = await cleanPurchasedItems(
        cartKey,
        result.orderId,
        result.cartRevision,
        result.purchasedProductIds,
      );
    } catch (err) {
      logger.error('Could not clean cart after checkout', {
        orderId: result.orderId,
        error: err.message,
      });

      throw new AppError(
        503,
        'CART_CLEANUP_PENDING',
        'Order may be saved; retry with the same idempotency key',
      );
    }

    const order = await getOrder(accountId, result.orderId, tenantId);

    return { order, cartCleanup };
  } finally {
    try {
      await redis.eval(RELEASE_CHECKOUT_LOCK, {
        keys: [lockKey],
        arguments: [lockToken],
      });
    } catch (err) {
      logger.error('Could not release checkout lock', {
        accountId,
        error: err.message,
      });
    }
  }
}
 export async function listOrders(accountId, options) {
   let cursorId = null;

   if (options.cursor) {
     const cursor = decodeCursor(options.cursor);

     if (
       !cursor ||
       !Number.isSafeInteger(cursor.id) ||
       cursor.id < 1
     ) {
       throw badRequest('INVALID_CURSOR', 'Invalid cursor');
     }

     cursorId = cursor.id;
   }

   const locations = await orderLocations();
   const pages = await Promise.all(locations.map(async ({ tenantId, excludedStoreIds }) => {
     const db = orderDb(tenantId);
     const customerIds = await repository.findAccountCustomerIds(db, accountId);
     return repository.findCustomerOrders(db, customerIds, {
       status: options.status,
       cursorId,
       limit: options.limit,
       excludedStoreIds,
     });
   }));
   const rows = pages.flat().sort((a, b) => Number(b.id) - Number(a.id));

   const result = page(
     rows,
     options.limit,
     (row) => ({ id: row.id }),
   );

   return {
     orders: result.items.map((order) => ({
       id: order.id,
       orderNumber: order.orderNumber,
       store: {
         id: order.storeId,
         name: order.storeName,
       },
       status: order.status,
       currency: order.currency,
       total: order.total,
       itemCount: order.itemCount,
       createdAt: new Date(order.createdAt).toISOString(),
     })),
     nextCursor: result.nextCursor,
   };
 }
 export async function cancelOrder(accountId, orderId) {
   const tenantId = config.shardingEnabled
     ? (await locateOwnedOrder(accountId, orderId)).tenantId
     : undefined;
   const result = await withTransaction(async (tx) => {
     const order = await repository.lockOwnedOrder(
       tx,
       accountId,
       orderId,
     );

     if (!order) {
       throw notFound('Order');
     }

     if (!canCustomerCancel(order.status)) {
       throw conflict(
         'INVALID_STATUS',
         'Only pending orders can be cancelled',
       );
     }

     const items = await repository.findItemsForCancellation(
       tx,
       order.id,
     );

     await repository.markOrderCancelled(tx, order.id);

     for (const item of items) {
       await repository.restoreStock(
         tx,
         order.tenantId,
         order.storeId,
         item.productId,
         item.quantity,
       );
     }

     await repository.deleteAuthorizedCodPayment(tx, order.id);

     return {
       storeId: order.storeId,
       productIds: items.map((item) => item.productId),
     };
   }, { tenantId });

   for (const productId of result.productIds) {
     emit(EVENTS.STOCK_CHANGED, {
       productId,
       storeId: result.storeId,
     });
   }

   return getOrder(accountId, orderId, tenantId);
 }
 const RELEASE_CHECKOUT_LOCK = `
   if redis.call('GET', KEYS[1]) == ARGV[1] then
     return redis.call('DEL', KEYS[1])
   end

   return 0
 `;
 const READ_CART_SNAPSHOT = `
   local items = redis.call('HGETALL', KEYS[1])
   local revision = redis.call('GET', KEYS[2])

   if #items > 0 and not revision then
     revision = ARGV[1]
     redis.call('SET', KEYS[2], revision, 'EX', ARGV[2])
   end

   return {revision or '', items}
 `;

 async function readCartSnapshot(cartKey) {
   const [revision, entries] = await redis.eval(READ_CART_SNAPSHOT, {
     keys: [cartKey, `${cartKey}:revision`],
     arguments: [
       randomBytes(16).toString('hex'),
       String(7 * 24 * 60 * 60),
     ],
   });

   const items = {};

   for (let i = 0; i < entries.length; i += 2) {
     items[entries[i]] = entries[i + 1];
   }

   return { revision, items };
 }
 const CLEAN_PURCHASED_ITEMS = `
   if redis.call('EXISTS', KEYS[3]) == 1 then
     return 2
   end

   local currentRevision = redis.call('GET', KEYS[2])

   if not currentRevision or currentRevision ~= ARGV[1] then
     return 0
   end

   for i = 4, #ARGV do
     redis.call('HDEL', KEYS[1], ARGV[i])
   end

   redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[3])
   redis.call('SET', KEYS[3], '1', 'EX', ARGV[3])

   return 1
 `;

 async function cleanPurchasedItems(
   cartKey,
   orderId,
   cartRevision,
   productIds,
 ) {
   if (!cartRevision || productIds.length === 0) {
     return 'unavailable';
   }

   const result = await redis.eval(CLEAN_PURCHASED_ITEMS, {
     keys: [
       cartKey,
       `${cartKey}:revision`,
       `checkout:cleaned:${orderId}`,
     ],
     arguments: [
       cartRevision,
       randomBytes(16).toString('hex'),
       String(7 * 24 * 60 * 60),
       ...productIds.map(String),
     ],
   });

   if (result === 0) return 'changed';
   if (result === 2) return 'already_cleaned';
   return 'cleaned';
 }
import {
  badRequest,
  conflict,
  notFound,
} from '../../core/errors.js';

import { randomBytes } from 'node:crypto';
import { query, withTransaction } from '../../core/db.js';
import { redis } from '../../core/redis.js';
import * as repository from './repository.js';
import { emit, EVENTS } from '../../core/events.js';
import { decodeCursor, page } from '../../core/pagination.js';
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

export async function getOrder(accountId, orderId) {
  const db = { query };

  const order = await repository.findOwnedOrder(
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
) {
  return withTransaction(async (tx) => {
    const account = await repository.findCustomerAccount(
      tx,
      accountId,
    );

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

    const orderNumber = randomBytes(10).toString('hex');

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

    return {
      orderId,
      purchasedProductIds: storeProductIds,
    };
  });
}
const REMOVE_PURCHASED_ITEMS = `
  for i = 1, #ARGV, 2 do
    local productId = ARGV[i]
    local purchasedQuantity = ARGV[i + 1]
    local currentQuantity = redis.call('HGET', KEYS[1], productId)

    if currentQuantity == purchasedQuantity then
      redis.call('HDEL', KEYS[1], productId)
    end
  end

  return 1
`;

async function removePurchasedItems(cartKey, productIds, cartSnapshot) {
  if (productIds.length === 0) return;

  const args = [];

  for (const productId of productIds) {
    args.push(productId, String(cartSnapshot[productId]));
  }

  await redis.eval(REMOVE_PURCHASED_ITEMS, {
    keys: [cartKey],
    arguments: args,
  });
}

export async function checkout(accountId, storeId, shipping, cartKey) {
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
    const cartSnapshot = await redis.hGetAll(cartKey);
    const cartQuantities = parseCartQuantities(cartSnapshot);

    const { orderId, purchasedProductIds } =
      await createOrderInTransaction(
        accountId,
        storeId,
        shipping,
        cartQuantities,
      );

    for (const productId of purchasedProductIds) {
      emit(EVENTS.STOCK_CHANGED, {
        productId: Number(productId),
        storeId,
      });
    }

    try {
      await removePurchasedItems(
        cartKey,
        purchasedProductIds,
        cartSnapshot,
      );
    } catch (err) {
    logger.error('Could not remove purchased items from cart', {
      orderId,
      error: err.message,
    });
    }

    return await getOrder(accountId, orderId);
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
});    }
  }
}
 export async function listOrders(accountId, options) {
   const db = { query };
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

   const customerIds = await repository.findAccountCustomerIds(
     db,
     accountId,
   );

   const rows = await repository.findCustomerOrders(
     db,
     customerIds,
     {
       status: options.status,
       cursorId,
       limit: options.limit,
     },
   );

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
   });

   for (const productId of result.productIds) {
     emit(EVENTS.STOCK_CHANGED, {
       productId,
       storeId: result.storeId,
     });
   }

   return getOrder(accountId, orderId);
 }
 const RELEASE_CHECKOUT_LOCK = `
   if redis.call('GET', KEYS[1]) == ARGV[1] then
     return redis.call('DEL', KEYS[1])
   end

   return 0
 `;
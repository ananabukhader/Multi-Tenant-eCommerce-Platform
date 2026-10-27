import {
  badRequest,
  conflict,
  notFound,
} from '../../core/errors.js';

import { randomBytes } from 'node:crypto';
import { query, withTransaction } from '../../core/db.js';
import { redis } from '../../core/redis.js';import * as repository from './repository.js';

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
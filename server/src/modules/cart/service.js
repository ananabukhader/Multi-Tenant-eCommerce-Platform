import { redis } from '../../core/redis.js';
import { notFound, conflict } from '../../core/errors.js';
import {
  findCartProducts,
  findAvailableProduct,
} from './repository.js';
import { randomUUID } from 'node:crypto';
const CART_TTL_SECONDS = 7 * 24 * 60 * 60;

export async function readCartItems(cartKey) {
  return redis.hGetAll(cartKey);
}

function toCents(price) {
  const [whole, fraction = ''] = String(price).split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

function formatMoney(cents) {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}

export async function getCart(cartKey) {
  const quantities = await readCartItems(cartKey);

  const entries = Object.entries(quantities).filter(([id, qty]) =>
    /^[1-9]\d*$/.test(id) &&
    Number.isSafeInteger(Number(qty)) &&
    Number(qty) > 0
  );

  const products = await findCartProducts(
    entries.map(([id]) => id),
  );

  const stores = new Map();
  let itemCount = 0;

  for (const product of products) {
    const quantity = Number(quantities[String(product.id)]);
    const lineCents = toCents(product.price) * BigInt(quantity);

    if (!stores.has(product.storeId)) {
      stores.set(product.storeId, {
        storeId: product.storeId,
        storeName: product.storeName,
        currency: product.currency,
        items: [],
        subtotalCents: 0n,
      });
    }

    const store = stores.get(product.storeId);

    store.items.push({
      productId: product.id,
      title: product.title,
      price: product.price,
      quantity,
      lineTotal: formatMoney(lineCents),
    });

    store.subtotalCents += lineCents;
    itemCount += quantity;
  }

  return {
    stores: [...stores.values()].map(
      ({ subtotalCents, ...store }) => ({
        ...store,
        subtotal: formatMoney(subtotalCents),
      }),
    ),
    itemCount,
  };
}

export async function setCartItem(cartKey, productId, quantity) {
  const product = await findAvailableProduct(productId);

  if (!product) {
    throw notFound('Product');
  }

  if (quantity > product.stockQty) {
    throw conflict(
      'INSUFFICIENT_STOCK',
      'Requested quantity exceeds available stock',
      [{
        productId,
        requested: quantity,
        available: product.stockQty,
      }],
    );
  }

  await redis.multi()
    .hSet(cartKey, String(productId), String(quantity))
    .expire(cartKey, CART_TTL_SECONDS)
    .set(`${cartKey}:revision`, randomUUID(), {
      EX: CART_TTL_SECONDS,
    })
    .exec();

  return getCart(cartKey);
}
export async function removeCartItem(cartKey, productId) {
  await redis.multi()
    .hDel(cartKey, String(productId))
    .expire(cartKey, CART_TTL_SECONDS)
    .set(`${cartKey}:revision`, randomUUID(), {
      EX: CART_TTL_SECONDS,
    })
    .exec();

  return getCart(cartKey);
}

export async function clearCart(cartKey) {
  await redis.multi()
    .del(cartKey)
    .set(`${cartKey}:revision`, randomUUID(), {
      EX: CART_TTL_SECONDS,
    })
    .exec();
}
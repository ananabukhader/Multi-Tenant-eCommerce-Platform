/**
 * In-memory stand-in for MySQL. Persisted to localStorage so demo changes
 * (new products, placed orders, edited settings) survive a page refresh.
 */
import type { Merchant, Order, Product, Store } from '@/types'
import { merchants as seedMerchants, stores as seedStores } from '@/data/stores'
import { products as seedProducts } from '@/data/products'
import { orders as seedOrders } from '@/data/orders'

interface DbShape {
  stores: Store[]
  merchants: Merchant[]
  products: Product[]
  orders: Order[]
}

const KEY = 'souqly.db.v2'

function seed(): DbShape {
  return structuredClone({ stores: seedStores, merchants: seedMerchants, products: seedProducts, orders: seedOrders })
}

function load(): DbShape {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DbShape>
      const valid = ['stores', 'merchants', 'products', 'orders'].every((k) => Array.isArray(parsed[k as keyof DbShape]))
      if (valid && parsed.products!.every((p) => typeof p.accent === 'string')) return parsed as DbShape
      localStorage.removeItem(KEY)
    }
  } catch {
    /* fall through to seed */
  }
  return seed()
}

export const db: DbShape = load()

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
  } catch {
    /* quota exceeded or storage disabled — keep working in memory */
  }
}

export function resetDb() {
  const fresh = seed()
  db.stores = fresh.stores
  db.merchants = fresh.merchants
  db.products = fresh.products
  db.orders = fresh.orders
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

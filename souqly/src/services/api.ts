/**
 * Service layer. Components only ever import from here.
 * Each function notes the REST endpoint it will map to in the NestJS API.
 * Merchant functions resolve the tenant from the session (the JWT on the
 * real backend) — a merchant can never pass another store's id.
 */
import type {
  AnalyticsSummary, CheckoutPayload, DailyPoint, DashboardData, DateRange, Metric, MerchantSession,
  Order, OrderStatus, Paginated, Product, SortOption, Store, StoreCategory, TopProduct,
} from '@/types'
import { dailySeries } from '@/data/analytics'
import { buildTimeline } from '@/data/orders'
import { CURRENT_CUSTOMER_ID } from '@/data/customers'
import { shippingFor } from '@/lib/utils'
import { ApiError, latency } from './http'
import { db, persist, resetDb } from './mockDb'
import { clearSession, getSession, saveSession } from './session'
import { ar } from '@/i18n/ar'

const clone = <T,>(v: T): T => structuredClone(v)

function paginate<T>(items: T[], page = 1, pageSize = 12): Paginated<T> {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const p = Math.min(Math.max(1, page), totalPages)
  return { items: items.slice((p - 1) * pageSize, p * pageSize), total: items.length, page: p, pageSize, totalPages }
}

function sortProducts(list: Product[], sort: SortOption = 'featured') {
  const arr = [...list]
  switch (sort) {
    case 'price-asc': return arr.sort((a, b) => a.price - b.price)
    case 'price-desc': return arr.sort((a, b) => b.price - a.price)
    case 'rating': return arr.sort((a, b) => b.rating - a.rating)
    case 'newest': return arr.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    default: return arr.sort((a, b) => b.sales - a.sales)
  }
}

/** Splits on anything that isn't a letter or digit, so Arabic and English both work. */
const normalizeAr = (s: string) => s.replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
const tokenize = (q: string) =>
  normalizeAr(q.toLowerCase())
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => (/^[a-z]+$/.test(w) && w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w))
    .map((w) => (/^ال/.test(w) && w.length > 4 ? w.slice(2) : w))

/** Searchable text in both languages, so Arabic queries find English-keyed data. */
const bi = (...parts: (string | undefined)[]) =>
  normalizeAr(parts.filter(Boolean).map((p) => `${p} ${ar[p as string] ?? ''}`).join(' ').toLowerCase())

const findStore = (idOrSlug: string) => db.stores.find((s) => s.id === idOrSlug || s.slug === idOrSlug)
const publicProducts = () => db.products.filter((p) => p.status === 'active')

/* ───────────────────────── Public: stores ───────────────────────── */

export interface StoreQuery { q?: string; category?: StoreCategory | 'all' }

export const storeService = {
  /** GET /api/stores?q=&category= */
  async list({ q = '', category = 'all' }: StoreQuery = {}): Promise<Store[]> {
    await latency()
    const terms = tokenize(q)
    return clone(
      db.stores.filter((s) => s.status === 'active')
        .filter((s) => category === 'all' || s.category === category)
        .filter((s) => terms.every((t) => bi(s.name, s.tagline, s.category).includes(t))),
    )
  },
  /** GET /api/stores/:idOrSlug */
  async get(idOrSlug: string): Promise<Store> {
    await latency(180)
    const store = findStore(idOrSlug)
    if (!store) throw new ApiError(404, 'Store not found')
    return clone(store)
  },
  /** Synchronous lookup for already-loaded UI (e.g. cart line labels). */
  peek(idOrSlug: string): Store | undefined {
    return findStore(idOrSlug)
  },
  productCount(storeId: string) {
    return publicProducts().filter((p) => p.storeId === storeId).length
  },
}

/* ───────────────────────── Public: products ───────────────────────── */

export type Availability = 'all' | 'in-stock' | 'out-of-stock'

export interface ProductQuery {
  storeId?: string
  q?: string
  category?: string
  minPrice?: number
  maxPrice?: number
  availability?: Availability
  sort?: SortOption
  page?: number
  pageSize?: number
}

function filterProducts(list: Product[], f: ProductQuery) {
  const terms = tokenize(f.q ?? '')
  return list
    .filter((p) => !f.category || f.category === 'all' || p.category === f.category)
    .filter((p) => f.minPrice == null || p.price >= f.minPrice)
    .filter((p) => f.maxPrice == null || p.price <= f.maxPrice)
    .filter((p) => !f.availability || f.availability === 'all' || (f.availability === 'in-stock' ? p.stock > 0 : p.stock === 0))
    .filter((p) => terms.every((t) => bi(p.name, p.category, p.description).includes(t)))
}

export const productService = {
  /** GET /api/stores/:storeId/products?… — always scoped by storeId when given */
  async list(query: ProductQuery = {}): Promise<Paginated<Product>> {
    await latency()
    const store = query.storeId ? findStore(query.storeId) : undefined
    if (query.storeId && !store) throw new ApiError(404, 'Store not found')
    const scoped = store ? publicProducts().filter((p) => p.storeId === store.id) : publicProducts()
    return clone(paginate(sortProducts(filterProducts(scoped, query), query.sort), query.page, query.pageSize))
  },
  /** GET /api/stores/:storeId/products/:productId */
  async get(storeIdOrSlug: string, productId: string): Promise<Product> {
    await latency(200)
    const store = findStore(storeIdOrSlug)
    const product = db.products.find((p) => p.id === productId && p.storeId === store?.id && p.status === 'active')
    if (!product) throw new ApiError(404, 'Product not found in this store')
    return clone(product)
  },
  /** GET /api/products/popular */
  async popular(limit = 8): Promise<Product[]> {
    await latency()
    // one or two per store so the home page shows the breadth of the marketplace
    const byStore = new Map<string, Product[]>()
    for (const p of sortProducts(publicProducts().filter((p) => p.stock > 0), 'featured')) {
      const arr = byStore.get(p.storeId) ?? []
      if (arr.length < 2) arr.push(p)
      byStore.set(p.storeId, arr)
    }
    const interleaved: Product[] = []
    for (let i = 0; i < 2; i++) for (const arr of byStore.values()) if (arr[i]) interleaved.push(arr[i])
    return clone(interleaved.slice(0, limit))
  },
  /** GET /api/stores/:storeId/products/:productId/related */
  async related(product: Product, limit = 4): Promise<Product[]> {
    await latency(200)
    const same = publicProducts().filter((p) => p.storeId === product.storeId && p.id !== product.id)
    return clone(same.sort((a, b) => Number(b.category === product.category) - Number(a.category === product.category)).slice(0, limit))
  },
  /** POST /api/products/batch  { ids } */
  async byIds(ids: string[]): Promise<Product[]> {
    await latency(120)
    return clone(ids.map((id) => db.products.find((p) => p.id === id)).filter((p): p is Product => !!p))
  },
  peek(productId: string): Product | undefined {
    return db.products.find((p) => p.id === productId)
  },
  categories(storeId?: string): string[] {
    const list = storeId ? publicProducts().filter((p) => p.storeId === storeId) : publicProducts()
    return Array.from(new Set(list.map((p) => p.category))).sort()
  },
}

/* ───────────────────────── Search (Elasticsearch-ready) ───────────────────────── */

export interface SearchQuery {
  q: string
  category?: string
  storeId?: string
  minPrice?: number
  maxPrice?: number
  inStockOnly?: boolean
  sort?: SortOption | 'relevance'
}

export interface SearchResult {
  query: string
  products: Product[]
  stores: Store[]
  total: number
  tookMs: number
  facets: { categories: { name: string; count: number }[]; stores: { id: string; name: string; count: number }[] }
}

export const searchService = {
  /** GET /api/search?q=&category=&store=&min=&max=&inStock=&sort= — backed by Elasticsearch later */
  async query(params: SearchQuery): Promise<SearchResult> {
    const started = performance.now()
    await latency(320)
    const terms = tokenize(params.q)
    if (terms.length === 0) {
      return { query: params.q, products: [], stores: [], total: 0, tookMs: 0, facets: { categories: [], stores: [] } }
    }
    const storeName = (id: string) => findStore(id)?.name ?? ''
    const scored = publicProducts()
      .map((p) => {
        const name = bi(p.name)
        const body = bi(p.category, p.description, storeName(p.storeId))
        let score = 0
        for (const t of terms) {
          if (name.includes(t)) score += 3
          else if (body.includes(t)) score += 1
        }
        if (terms.every((t) => name.includes(t))) score += 4
        return { p, score }
      })
      .filter((x) => x.score > 0)

    const matched = scored.map((x) => x.p)
    const facets = {
      categories: count(matched.map((p) => p.category)).map(([name, c]) => ({ name, count: c })),
      stores: count(matched.map((p) => p.storeId)).map(([id, c]) => ({ id, name: storeName(id), count: c })),
    }

    let products = scored
      .filter((x) => !params.category || params.category === 'all' || x.p.category === params.category)
      .filter((x) => !params.storeId || params.storeId === 'all' || x.p.storeId === params.storeId)
      .filter((x) => params.minPrice == null || x.p.price >= params.minPrice)
      .filter((x) => params.maxPrice == null || x.p.price <= params.maxPrice)
      .filter((x) => !params.inStockOnly || x.p.stock > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.p)
    if (params.sort && params.sort !== 'relevance') products = sortProducts(products, params.sort)

    const stores = db.stores.filter((s) =>
      terms.some((t) => bi(s.name, s.tagline, s.category, ...s.productCategories).includes(t)),
    )
    return clone({ query: params.q, products, stores, total: products.length + stores.length, tookMs: Math.round(performance.now() - started), facets })
  },
  /** GET /api/search/suggest?q= */
  suggest(q: string, limit = 5): { products: Product[]; stores: Store[] } {
    const terms = tokenize(q)
    if (!terms.length) return { products: [], stores: [] }
    const match = (s: string) => terms.every((t) => s.includes(t))
    return {
      products: publicProducts().filter((p) => match(bi(p.name, p.category))).slice(0, limit),
      stores: db.stores.filter((s) => match(bi(s.name, s.category))).slice(0, 3),
    }
  },
}

function count(values: string[]): [string, number][] {
  const m = new Map<string, number>()
  values.forEach((v) => m.set(v, (m.get(v) ?? 0) + 1))
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

/* ───────────────────────── Shopper: orders ───────────────────────── */

export const orderService = {
  /** GET /api/me/orders */
  async listMine(): Promise<Order[]> {
    await latency()
    return clone(db.orders.filter((o) => o.customerId === CURRENT_CUSTOMER_ID).sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
  },
  /** GET /api/me/orders/:orderId — returns every order created in the same checkout */
  async getCheckout(orderId: string): Promise<Order[]> {
    await latency(220)
    const order = db.orders.find((o) => o.id === orderId && o.customerId === CURRENT_CUSTOMER_ID)
    if (!order) throw new ApiError(404, 'Order not found')
    const group = order.checkoutId ? db.orders.filter((o) => o.checkoutId === order.checkoutId) : [order]
    return clone(group)
  },
  /**
   * POST /api/checkout
   * A cart can hold products from several stores; each store (tenant) gets its own order.
   */
  async place(payload: CheckoutPayload): Promise<Order[]> {
    await latency(900)
    if (!payload.items.length) throw new ApiError(400, 'Your cart is empty')
    const checkoutId = `chk-${Date.now().toString(36)}`
    const byStore = new Map<string, CheckoutPayload['items']>()
    payload.items.forEach((it) => byStore.set(it.storeId, [...(byStore.get(it.storeId) ?? []), it]))
    let seq = Math.max(...db.orders.map((o) => Number(o.id.replace('SQ-', '')) || 0), 10000) + 1
    const created: Order[] = []
    const createdAt = new Date().toISOString()

    for (const [storeId, lines] of byStore) {
      const items = lines.map((l) => {
        const p = db.products.find((x) => x.id === l.productId)
        if (!p) throw new ApiError(400, 'A product in your cart is no longer available')
        if (p.stock < l.quantity) throw new ApiError(409, `Only ${p.stock} left of ${p.name}`)
        return { productId: p.id, name: p.name, price: p.price, quantity: l.quantity, icon: p.icon, tone: p.tone, accent: p.accent, imageUrl: p.imageUrl }
      })
      items.forEach((it) => {
        const p = db.products.find((x) => x.id === it.productId)
        if (p) { p.stock -= it.quantity; p.sales += it.quantity }
      })
      const subtotal = items.reduce((s, it) => s + it.price * it.quantity, 0)
      const shippingCost = shippingFor(subtotal)
      const order: Order = {
        id: `SQ-${seq++}`,
        checkoutId,
        storeId,
        customerId: CURRENT_CUSTOMER_ID,
        customer: payload.customer,
        shippingAddress: payload.shippingAddress,
        items,
        subtotal,
        shippingCost,
        total: Math.round((subtotal + shippingCost) * 100) / 100,
        status: 'pending',
        paymentStatus: payload.paymentMethod === 'Cash on delivery' ? 'pending' : 'paid',
        paymentMethod: payload.paymentMethod,
        createdAt,
        timeline: buildTimeline('pending', createdAt, payload.paymentMethod),
      }
      db.orders.unshift(order)
      created.push(order)
    }
    persist()
    return clone(created)
  },
}

/* ───────────────────────── Merchant: auth ───────────────────────── */

function requireTenant(): MerchantSession {
  const session = getSession()
  if (!session) throw new ApiError(401, 'Your session has ended. Sign in again.')
  return session
}

export interface RegisterPayload {
  fullName: string
  storeName: string
  email: string
  password: string
  category: StoreCategory
}

const palette = ['#1f5fbf', '#2f6b4f', '#9a6b4f', '#b4506f', '#5b4bb7', '#0f766e', '#a06c12']
const tints = ['#e9f0fc', '#e8f3ec', '#f6efe9', '#fbecf1', '#eeebfa', '#e3f4f2', '#fbf3e2']

export const authService = {
  /** POST /api/auth/merchant/login */
  async login(email: string, password: string): Promise<MerchantSession> {
    await latency(650)
    const merchant = db.merchants.find((m) => m.email.toLowerCase() === email.trim().toLowerCase())
    if (!merchant || password.length < 6) throw new ApiError(401, 'Email or password is incorrect.')
    const session: MerchantSession = {
      merchantId: merchant.id, storeId: merchant.storeId, name: merchant.name, email: merchant.email,
      token: `mock.${btoa(merchant.id)}.${Date.now()}`,
    }
    saveSession(session)
    return session
  },
  /** POST /api/auth/merchant/register — creates a merchant and a new, empty tenant store */
  async register(p: RegisterPayload): Promise<MerchantSession> {
    await latency(800)
    if (db.merchants.some((m) => m.email.toLowerCase() === p.email.toLowerCase())) {
      throw new ApiError(409, 'An account with this email already exists.')
    }
    const n = db.stores.length + 1
    const storeId = `store-${String(n).padStart(3, '0')}`
    const merchantId = `merch-${String(n).padStart(3, '0')}`
    const slugBase = p.storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'store'
    const slug = db.stores.some((s) => s.slug === slugBase) ? `${slugBase}-${n}` : slugBase
    const store: Store = {
      id: storeId, slug, merchantId, name: p.storeName,
      monogram: p.storeName.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(),
      tagline: 'A new store on Souqly.', description: 'Tell shoppers what makes your store worth visiting.',
      category: p.category, color: palette[n % palette.length], tint: tints[n % tints.length],
      rating: 0, reviewCount: 0, followers: 0, location: '—', since: new Date().getFullYear(), featured: false,
      shippingNote: 'Ships in 3–5 days', email: p.email, phone: '', address: '',
      currency: 'USD', timezone: 'Asia/Hebron', status: 'active', productCategories: [],
    }
    db.stores.push(store)
    db.merchants.push({ id: merchantId, name: p.fullName, email: p.email, storeId })
    persist()
    const session: MerchantSession = { merchantId, storeId, name: p.fullName, email: p.email, token: `mock.${btoa(merchantId)}.${Date.now()}` }
    saveSession(session)
    return session
  },
  /** POST /api/auth/logout */
  logout() {
    clearSession()
  },
  demoAccounts() {
    return db.merchants.slice(0, 3).map((m) => ({ email: m.email, store: findStore(m.storeId)?.name ?? '' }))
  },
}

/* ───────────────────────── Merchant: tenant-scoped data ───────────────────────── */

const DAY = 86_400_000

function rangeDays(range: DateRange) {
  if (range === '7d') return 7
  if (range === '30d') return 30
  if (range === '90d') return 90
  const start = new Date(new Date().getFullYear(), 0, 1).getTime()
  return Math.min(365, Math.max(7, Math.ceil((Date.now() - start) / DAY)))
}

function pctChange(curr: number, prev: number) {
  if (prev === 0) return curr === 0 ? 0 : 100
  return ((curr - prev) / prev) * 100
}

function sum(points: DailyPoint[], key: keyof Omit<DailyPoint, 'date'>) {
  return points.reduce((s, p) => s + p[key], 0)
}

function bucketWeekly(points: DailyPoint[]): DailyPoint[] {
  const out: DailyPoint[] = []
  for (let i = 0; i < points.length; i += 7) {
    const chunk = points.slice(i, i + 7)
    out.push({ date: chunk[0].date, revenue: sum(chunk, 'revenue'), orders: sum(chunk, 'orders'), visitors: sum(chunk, 'visitors') })
  }
  return out
}

function topProductsFor(storeId: string, limit = 5): TopProduct[] {
  return db.products
    .filter((p) => p.storeId === storeId)
    .sort((a, b) => b.sales * b.price - a.sales * a.price)
    .slice(0, limit)
    .map((p) => ({ product: p, revenue: p.sales * p.price, units: p.sales }))
}

function metric(curr: number, prev: number): Metric {
  return { value: curr, change: pctChange(curr, prev) }
}

export interface MerchantOrderQuery {
  q?: string
  status?: OrderStatus | 'all'
  from?: string
  to?: string
  page?: number
  pageSize?: number
}

export type StockFilter = 'all' | 'in-stock' | 'low' | 'out'

export interface MerchantProductQuery {
  q?: string
  category?: string
  stock?: StockFilter
  status?: Product['status'] | 'all'
}

export type ProductInput = Omit<Product, 'id' | 'storeId' | 'rating' | 'reviewCount' | 'sales' | 'createdAt' | 'tone' | 'accent'>

export const LOW_STOCK_THRESHOLD = 10

export const merchantService = {
  /** GET /api/merchant/store */
  async getStore(): Promise<Store> {
    const { storeId } = requireTenant()
    await latency(150)
    const store = findStore(storeId)
    if (!store) throw new ApiError(404, 'Store not found')
    return clone(store)
  },
  /** PATCH /api/merchant/store */
  async updateStore(patch: Partial<Omit<Store, 'id' | 'merchantId'>>): Promise<Store> {
    const { storeId } = requireTenant()
    await latency(500)
    const store = findStore(storeId)
    if (!store) throw new ApiError(404, 'Store not found')
    Object.assign(store, patch)
    persist()
    return clone(store)
  },

  /** GET /api/merchant/dashboard */
  async dashboard(): Promise<DashboardData> {
    const { storeId } = requireTenant()
    await latency()
    const series = dailySeries(storeId)
    const curr = series.slice(-30)
    const prev = series.slice(-60, -30)
    const own = db.products.filter((p) => p.storeId === storeId)
    const newProducts = own.filter((p) => Date.now() - new Date(p.createdAt).getTime() < 30 * DAY).length
    return clone({
      revenue: metric(sum(curr, 'revenue'), sum(prev, 'revenue')),
      orders: metric(sum(curr, 'orders'), sum(prev, 'orders')),
      products: { value: own.length, change: pctChange(own.length, own.length - newProducts) },
      customers: metric(Math.round(sum(curr, 'orders') * 0.78), Math.round(sum(prev, 'orders') * 0.8)),
      series: curr,
      recentOrders: db.orders.filter((o) => o.storeId === storeId).slice(0, 6),
      topProducts: topProductsFor(storeId),
      lowStock: own.filter((p) => p.stock <= LOW_STOCK_THRESHOLD && p.status !== 'archived').sort((a, b) => a.stock - b.stock).slice(0, 5),
    })
  },

  /** GET /api/merchant/analytics?range= */
  async analytics(range: DateRange): Promise<AnalyticsSummary> {
    const { storeId } = requireTenant()
    await latency(380)
    const days = rangeDays(range)
    const all = dailySeries(storeId)
    const curr = all.slice(-days)
    const prev = all.slice(-days * 2, -days)
    const revenue = sum(curr, 'revenue')
    const orders = sum(curr, 'orders')
    const pRevenue = sum(prev, 'revenue')
    const pOrders = sum(prev, 'orders')
    const own = db.products.filter((p) => p.storeId === storeId)
    const weight = own.reduce((s, p) => s + p.sales * p.price, 0) || 1
    const catMap = new Map<string, number>()
    own.forEach((p) => catMap.set(p.category, (catMap.get(p.category) ?? 0) + (p.sales * p.price) / weight))
    return clone({
      revenue: metric(revenue, pRevenue),
      orders: metric(orders, pOrders),
      averageOrderValue: metric(orders ? revenue / orders : 0, pOrders ? pRevenue / pOrders : 0),
      customers: metric(Math.round(orders * 0.78), Math.round(pOrders * 0.8)),
      conversionRate: metric(
        sum(curr, 'visitors') ? (orders / sum(curr, 'visitors')) * 100 : 0,
        sum(prev, 'visitors') ? (pOrders / sum(prev, 'visitors')) * 100 : 0,
      ),
      series: days > 90 ? bucketWeekly(curr) : curr,
      byCategory: [...catMap.entries()].map(([name, share]) => ({ name, value: Math.round(share * revenue) })).sort((a, b) => b.value - a.value),
      topProducts: topProductsFor(storeId, 6).map((t) => ({ ...t, revenue: Math.round((t.revenue / weight) * revenue), units: Math.max(1, Math.round((t.units * days) / 365)) })),
    })
  },

  orders: {
    /** GET /api/merchant/orders?… */
    async list(query: MerchantOrderQuery = {}): Promise<Paginated<Order> & { counts: Record<OrderStatus | 'all', number> }> {
      const { storeId } = requireTenant()
      await latency()
      const own = db.orders.filter((o) => o.storeId === storeId)
      const q = (query.q ?? '').trim().toLowerCase()
      const from = query.from ? new Date(query.from).getTime() : null
      const to = query.to ? new Date(query.to).getTime() + DAY : null
      const base = own
        .filter((o) => !q || o.id.toLowerCase().includes(q) || o.customer.name.toLowerCase().includes(q) || o.customer.email.toLowerCase().includes(q))
        .filter((o) => from == null || new Date(o.createdAt).getTime() >= from)
        .filter((o) => to == null || new Date(o.createdAt).getTime() < to)
      const counts = { all: base.length, pending: 0, processing: 0, shipped: 0, completed: 0, cancelled: 0 }
      base.forEach((o) => counts[o.status]++)
      const filtered = base.filter((o) => !query.status || query.status === 'all' || o.status === query.status)
      return clone({ ...paginate(filtered, query.page, query.pageSize ?? 10), counts })
    },
    /** GET /api/merchant/orders/:orderId — 404 if the order belongs to another tenant */
    async get(orderId: string): Promise<Order> {
      const { storeId } = requireTenant()
      await latency(220)
      const order = db.orders.find((o) => o.id === orderId && o.storeId === storeId)
      if (!order) throw new ApiError(404, 'This order does not exist in your store.')
      return clone(order)
    },
    /** PATCH /api/merchant/orders/:orderId/status */
    async updateStatus(orderId: string, status: OrderStatus): Promise<Order> {
      const { storeId } = requireTenant()
      await latency(450)
      const order = db.orders.find((o) => o.id === orderId && o.storeId === storeId)
      if (!order) throw new ApiError(404, 'Order not found')
      const labels: Record<OrderStatus, string> = {
        pending: 'Marked as pending', processing: 'Packed and ready', shipped: 'Handed to courier',
        completed: 'Delivered', cancelled: 'Order cancelled',
      }
      order.status = status
      if (status === 'cancelled' && order.paymentStatus === 'paid') order.paymentStatus = 'refunded'
      if (status === 'completed' && order.paymentStatus === 'pending') order.paymentStatus = 'paid'
      order.timeline.push({ status, label: labels[status], date: new Date().toISOString(), note: 'Updated by store staff' })
      persist()
      return clone(order)
    },
  },

  products: {
    /** GET /api/merchant/products?… */
    async list(query: MerchantProductQuery = {}): Promise<Product[]> {
      const { storeId } = requireTenant()
      await latency()
      const q = (query.q ?? '').trim().toLowerCase()
      return clone(
        db.products
          .filter((p) => p.storeId === storeId)
          .filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
          .filter((p) => !query.category || query.category === 'all' || p.category === query.category)
          .filter((p) => !query.status || query.status === 'all' || p.status === query.status)
          .filter((p) => {
            switch (query.stock) {
              case 'in-stock': return p.stock > LOW_STOCK_THRESHOLD
              case 'low': return p.stock > 0 && p.stock <= LOW_STOCK_THRESHOLD
              case 'out': return p.stock === 0
              default: return true
            }
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      )
    },
    /** GET /api/merchant/products/:productId */
    async get(productId: string): Promise<Product> {
      const { storeId } = requireTenant()
      await latency(220)
      const p = db.products.find((x) => x.id === productId && x.storeId === storeId)
      if (!p) throw new ApiError(404, 'This product does not exist in your store.')
      return clone(p)
    },
    /** POST /api/merchant/products */
    async create(input: ProductInput): Promise<Product> {
      const { storeId } = requireTenant()
      await latency(600)
      const store = findStore(storeId)
      const product: Product = {
        ...input,
        id: `prod-${storeId.slice(-3)}-${Date.now().toString(36)}`,
        storeId,
        rating: 0,
        reviewCount: 0,
        sales: 0,
        tone: store?.tint ?? '#f1f1f3',
        accent: store?.color ?? '#3f3bbd',
        createdAt: new Date().toISOString(),
      }
      db.products.unshift(product)
      if (store && !store.productCategories.includes(product.category)) store.productCategories.push(product.category)
      persist()
      return clone(product)
    },
    /** PUT /api/merchant/products/:productId */
    async update(productId: string, input: ProductInput): Promise<Product> {
      const { storeId } = requireTenant()
      await latency(600)
      const p = db.products.find((x) => x.id === productId && x.storeId === storeId)
      if (!p) throw new ApiError(404, 'Product not found')
      Object.assign(p, input)
      persist()
      return clone(p)
    },
    /** DELETE /api/merchant/products/:productId */
    async remove(productId: string): Promise<void> {
      const { storeId } = requireTenant()
      await latency(400)
      const idx = db.products.findIndex((x) => x.id === productId && x.storeId === storeId)
      if (idx === -1) throw new ApiError(404, 'Product not found')
      db.products.splice(idx, 1)
      persist()
    },
    categories(): string[] {
      const session = getSession()
      const store = session ? findStore(session.storeId) : undefined
      const defaults = store?.productCategories ?? []
      const used = db.products.filter((p) => p.storeId === session?.storeId).map((p) => p.category)
      return Array.from(new Set([...defaults, ...used])).sort()
    },
  },

  resetDemoData() {
    resetDb()
    clearSession()
  },
}

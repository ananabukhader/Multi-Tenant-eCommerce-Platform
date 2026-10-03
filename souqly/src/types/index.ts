export type ID = string

export type StoreCategory =
  | 'Electronics'
  | 'Home & Living'
  | 'Outdoor'
  | 'Beauty'
  | 'Books & Stationery'
  | 'Food & Drink'
  | 'Fashion'
  | 'Kids & Toys'

export type StoreStatus = 'active' | 'paused'

export interface Store {
  id: ID
  slug: string
  merchantId: ID
  name: string
  monogram: string
  tagline: string
  description: string
  category: StoreCategory
  color: string
  tint: string
  rating: number
  reviewCount: number
  followers: number
  location: string
  since: number
  featured: boolean
  shippingNote: string
  email: string
  phone: string
  address: string
  currency: string
  timezone: string
  status: StoreStatus
  productCategories: string[]
  coverImage?: string
}

export type ProductStatus = 'active' | 'draft' | 'archived'

export interface ProductSpec {
  label: string
  value: string
}

export interface Product {
  id: ID
  storeId: ID
  name: string
  description: string
  price: number
  compareAtPrice?: number
  category: string
  stock: number
  sku: string
  rating: number
  reviewCount: number
  icon: string
  tone: string
  accent: string
  status: ProductStatus
  sales: number
  specs: ProductSpec[]
  createdAt: string
  imageUrl?: string
}

export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'completed' | 'cancelled'
export type PaymentStatus = 'paid' | 'pending' | 'refunded'

export interface Address {
  line1: string
  city: string
  country: string
  postalCode: string
}

export interface OrderItem {
  productId: ID
  name: string
  price: number
  quantity: number
  icon: string
  tone: string
  accent: string
  imageUrl?: string
}

export interface TimelineEvent {
  status: OrderStatus | 'placed' | 'paid'
  label: string
  date: string
  note?: string
}

export interface Order {
  id: ID
  checkoutId?: ID
  storeId: ID
  customerId: ID
  customer: { name: string; email: string; phone: string }
  shippingAddress: Address
  items: OrderItem[]
  subtotal: number
  shippingCost: number
  total: number
  status: OrderStatus
  paymentStatus: PaymentStatus
  paymentMethod: string
  createdAt: string
  timeline: TimelineEvent[]
}

export interface Customer {
  id: ID
  name: string
  email: string
  phone: string
  city: string
  country: string
}

export interface Merchant {
  id: ID
  name: string
  email: string
  storeId: ID
}

export interface MerchantSession {
  merchantId: ID
  storeId: ID
  name: string
  email: string
  token: string
}

export interface CartItem {
  productId: ID
  storeId: ID
  quantity: number
}

export type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'rating' | 'newest'

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type DateRange = '7d' | '30d' | '90d' | 'year'

export interface DailyPoint {
  date: string
  revenue: number
  orders: number
  visitors: number
}

export interface Metric {
  value: number
  change: number
}

export interface TopProduct {
  product: Product
  revenue: number
  units: number
}

export interface AnalyticsSummary {
  revenue: Metric
  orders: Metric
  averageOrderValue: Metric
  customers: Metric
  conversionRate: Metric
  series: DailyPoint[]
  byCategory: { name: string; value: number }[]
  topProducts: TopProduct[]
}

export interface DashboardData {
  revenue: Metric
  orders: Metric
  products: Metric
  customers: Metric
  series: DailyPoint[]
  recentOrders: Order[]
  topProducts: TopProduct[]
  lowStock: Product[]
}

export interface CheckoutPayload {
  customer: { name: string; email: string; phone: string }
  shippingAddress: Address
  items: CartItem[]
  paymentMethod: string
}

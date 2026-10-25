import type { Order, OrderItem, OrderStatus, PaymentStatus, TimelineEvent } from '@/types'
import { seeded, shippingFor } from '@/lib/utils'
import { CURRENT_CUSTOMER_ID, customers, streets } from './customers'
import { products } from './products'
import { stores } from './stores'

const DAY = 86_400_000
const paymentMethods = ['Visa •••• 4242', 'Mastercard •••• 1881', 'Apple Pay', 'Cash on delivery']

export function buildTimeline(status: OrderStatus, createdAt: string, paymentMethod: string): TimelineEvent[] {
  const t0 = new Date(createdAt).getTime()
  const at = (h: number) => new Date(t0 + h * 3_600_000).toISOString()
  const events: TimelineEvent[] = [{ status: 'placed', label: 'Order placed', date: at(0) }]
  if (paymentMethod !== 'Cash on delivery') events.push({ status: 'paid', label: 'Payment confirmed', date: at(0.05), note: paymentMethod })
  if (status === 'cancelled') {
    events.push({ status: 'cancelled', label: 'Order cancelled', date: at(5), note: 'Cancelled at customer request' })
    return events
  }
  if (status === 'pending') return events
  events.push({ status: 'processing', label: 'Packed and ready', date: at(14) })
  if (status === 'processing') return events
  events.push({ status: 'shipped', label: 'Handed to courier', date: at(30), note: 'Aramex · tracking SQ' + String(t0).slice(-8) })
  if (status === 'shipped') return events
  events.push({ status: 'completed', label: 'Delivered', date: at(76) })
  return events
}

function pickStatus(ageDays: number, r: number): OrderStatus {
  if (r < 0.06) return 'cancelled'
  if (ageDays < 1.5) return r < 0.6 ? 'pending' : 'processing'
  if (ageDays < 4) return r < 0.4 ? 'processing' : 'shipped'
  if (ageDays < 7) return r < 0.5 ? 'shipped' : 'completed'
  return 'completed'
}

function generateOrders(): Order[] {
  const rand = seeded(20260403)
  const now = Date.now()
  const orders: Order[] = []
  let seq = 10480

  // Store weights: the demo merchant (TechZone) gets more traffic.
  const storeWeights = stores.map((s) => (s.id === 'store-001' ? 4 : 1.4))
  const totalWeight = storeWeights.reduce((a, b) => a + b, 0)

  for (let n = 0; n < 140; n++) {
    let pick = rand() * totalWeight
    let storeIdx = 0
    while (pick > storeWeights[storeIdx]) pick -= storeWeights[storeIdx++]
    const store = stores[Math.min(storeIdx, stores.length - 1)]
    const storeProducts = products.filter((p) => p.storeId === store.id)

    // Every ~9th order belongs to the demo shopper, spread across stores.
    const customer = n % 9 === 0 ? customers[0] : customers[1 + Math.floor(rand() * (customers.length - 1))]
    const ageDays = Math.pow(rand(), 1.6) * 120
    const createdAt = new Date(now - ageDays * DAY - rand() * 3_600_000).toISOString()

    const lineCount = 1 + Math.floor(rand() * Math.min(3, storeProducts.length))
    const chosen = new Set<number>()
    while (chosen.size < lineCount) chosen.add(Math.floor(rand() * storeProducts.length))
    const items: OrderItem[] = [...chosen].map((i) => {
      const p = storeProducts[i]
      return { productId: p.id, name: p.name, price: p.price, quantity: p.price > 300 ? 1 : 1 + Math.floor(rand() * 2), icon: p.icon, tone: p.tone, accent: p.accent, imageUrl: p.imageUrl }
    })
    const subtotal = items.reduce((s, it) => s + it.price * it.quantity, 0)
    const shippingCost = shippingFor(subtotal)
    const status = pickStatus(ageDays, rand())
    const paymentMethod = paymentMethods[Math.floor(rand() * paymentMethods.length)]
    const paymentStatus: PaymentStatus =
      status === 'cancelled' ? (paymentMethod === 'Cash on delivery' ? 'pending' : 'refunded')
      : paymentMethod === 'Cash on delivery' && status !== 'completed' ? 'pending' : 'paid'

    orders.push({
      id: `SQ-${seq++}`,
      storeId: store.id,
      customerId: customer.id,
      customer: { name: customer.name, email: customer.email, phone: customer.phone },
      shippingAddress: {
        line1: streets[Math.floor(rand() * streets.length)],
        city: customer.city,
        country: customer.country,
        postalCode: String(10000 + Math.floor(rand() * 89999)),
      },
      items,
      subtotal,
      shippingCost,
      total: Math.round((subtotal + shippingCost) * 100) / 100,
      status,
      paymentStatus,
      paymentMethod,
      createdAt,
      timeline: buildTimeline(status, createdAt, paymentMethod),
    })
  }
  return orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export const orders: Order[] = generateOrders()
export const shopperOrders = () => orders.filter((o) => o.customerId === CURRENT_CUSTOMER_ID)

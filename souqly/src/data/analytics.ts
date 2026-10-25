import type { DailyPoint } from '@/types'
import { hashString, seeded } from '@/lib/utils'

const DAY = 86_400_000

const baseRevenue: Record<string, number> = {
  'store-001': 4200, 'store-002': 1650, 'store-003': 1900, 'store-004': 1400,
  'store-005': 620, 'store-006': 980, 'store-007': 1300, 'store-008': 540,
}
const avgOrder: Record<string, number> = {
  'store-001': 212, 'store-002': 118, 'store-003': 96, 'store-004': 54,
  'store-005': 38, 'store-006': 41, 'store-007': 88, 'store-008': 44,
}

const cache = new Map<string, DailyPoint[]>()

/** 365 days of daily metrics for one store — the tenant's private analytics. */
export function dailySeries(storeId: string): DailyPoint[] {
  const hit = cache.get(storeId)
  if (hit) return hit
  const rand = seeded(hashString(storeId))
  // Stores registered during the demo start with an empty history.
  const base = baseRevenue[storeId] ?? 0
  const aov = avgOrder[storeId] ?? 60
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const points: DailyPoint[] = []
  for (let i = 364; i >= 0; i--) {
    const d = new Date(today.getTime() - i * DAY)
    const growth = 0.62 + (364 - i) / 364 * 0.48
    const weekday = [0.82, 1.02, 1.0, 1.04, 1.12, 1.26, 0.94][d.getDay()]
    const season = 1 + 0.12 * Math.sin(((364 - i) / 365) * Math.PI * 2 - 1.2)
    const noise = 0.8 + rand() * 0.4
    const revenue = Math.round(base * growth * weekday * season * noise)
    const orders = base === 0 ? 0 : Math.max(1, Math.round(revenue / (aov * (0.85 + rand() * 0.3))))
    const visitors = Math.round(orders * (32 + rand() * 18))
    points.push({ date: d.toISOString(), revenue, orders, visitors })
  }
  cache.set(storeId, points)
  return points
}

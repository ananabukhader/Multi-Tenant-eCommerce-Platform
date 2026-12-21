import { redis } from '../../core/redis.js';
import { notFound } from '../../core/errors.js';
import { REVENUE_STATUSES } from '../../core/orderStatus.js';
import * as store from './repository.js';
import * as repo from './sales.repository.js';

const DAYS = { day: 1, week: 7, month: 30 };
const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 00:00:00`;
const cents = (v) => Math.round(Number(v) * 100);
const money = (c) => (c / 100).toFixed(2);

// Window = [anchor - (N-1) days, anchor + 1 day), anchor day included.
// "year" = the 12 months ending on the anchor day (anchor minus one year, plus one day).
export function rangeFor(period, anchor) {
  const [y, m, d] = anchor.split('-').map(Number);
  const end = new Date(y, m - 1, d + 1);
  const start = period === 'year'
    ? new Date(y - 1, m - 1, d + 1)
    : new Date(y, m - 1, d - (DAYS[period] - 1));
  return { from: fmt(start), to: fmt(end) };
}

// For the year view the daily series is summed per calendar month (at most 13 bars; the first and last month can be partial).
export function monthlySeries(series) {
  const byMonth = new Map();
  for (const r of series) {
    const month = r.date instanceof Date
      ? `${r.date.getFullYear()}-${pad(r.date.getMonth() + 1)}`
      : String(r.date).slice(0, 7);
    const cur = byMonth.get(month) || { revenueC: 0, orders: 0 };
    cur.revenueC += cents(r.revenue);
    cur.orders += Number(r.orders);
    byMonth.set(month, cur);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, v]) => ({ date, revenue: money(v.revenueC), orders: v.orders }));
}

async function compute(tenantId, storeId, period, anchor) {
  const st = await store.findStore(tenantId, storeId);
  if (!st) throw notFound('Store');
  const { from, to } = rangeFor(period, anchor);
  const [totals, top, series] = await Promise.all([
    repo.statusTotals(tenantId, storeId, from, to),
    repo.topProducts(tenantId, storeId, from, to, REVENUE_STATUSES),
    repo.dailySeries(tenantId, storeId, from, to, REVENUE_STATUSES),
  ]);
  const byStatus = {};
  let revenueC = 0;
  let orderCount = 0;
  for (const t of totals) {
    byStatus[t.status] = Number(t.orders);
    if (REVENUE_STATUSES.includes(t.status)) {
      revenueC += cents(t.revenue);
      orderCount += Number(t.orders);
    }
  }
  const points = series.map((r) => ({ date: r.date, revenue: String(r.revenue), orders: Number(r.orders) }));
  return {
    currency: st.currency,
    revenue: money(revenueC),
    orderCount,
    avgOrderValue: orderCount ? money(Math.round(revenueC / orderCount)) : '0.00',
    byStatus,
    topProducts: top.map((r) => ({ id: r.id, title: r.title, quantity: Number(r.quantity), revenue: String(r.revenue) })),
    seriesUnit: period === 'year' ? 'month' : 'day',
    series: period === 'year' ? monthlySeries(points) : points,
  };
}

const TTL_SECONDS = 300;

export async function getSales(tenantId, storeId, period, anchor) {
  const key = `sales:${tenantId}:${storeId}:${period}:${anchor}`;
  try {
    const hit = await redis.get(key);
    if (hit) return { data: JSON.parse(hit), cached: true };
  } catch { /* cache is optional */ }
  const data = await compute(tenantId, storeId, period, anchor);
  try {
    await redis.set(key, JSON.stringify(data), { EX: TTL_SECONDS });
  } catch { /* cache is optional */ }
  return { data, cached: false };
}

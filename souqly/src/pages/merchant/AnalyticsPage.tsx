import { useState } from 'react'
import { DollarSign, Percent, Receipt, ShoppingCart, Users } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DateRange } from '@/types'
import { merchantService } from '@/services/api'
import { useAuth } from '@/context/AuthContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn, formatCompactPrice, formatDate, formatNumber, formatPrice } from '@/lib/utils'
import { ChartCard, PageHeader, StatCard } from '@/components/merchant/Cards'
import { ChartTooltip } from '@/components/merchant/ChartTooltip'
import { ProductImage } from '@/components/shared/ProductImage'
import { EmptyState, ErrorState, Segmented, Skeleton } from '@/components/ui'
import { t } from '@/i18n'

const axis = { fontSize: 11, fill: '#8a8a92' }
const pieColors = ['#3f3bbd', '#6262e8', '#a3a9fb', '#1a1a1f', '#8a8a92', '#d6d3d1']
const ranges: { value: DateRange; label: string }[] = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'year', label: 'This year' },
]

export default function AnalyticsPage() {
  useDocumentTitle('Analytics')
  const { session } = useAuth()
  const [range, setRange] = useState<DateRange>('30d')
  const { data, loading, error, reload } = useAsync(() => merchantService.analytics(range), [range, session?.storeId])
  const weekly = range === 'year'
  const tickFmt = (d: string) => formatDate(d, { month: 'short', day: 'numeric' })

  return (
    <>
      <PageHeader
        title={t("Analytics")}
        description={weekly ? t("Weekly totals since January 1") : t("Daily performance for your store")}
        actions={<Segmented size="sm" value={range} onChange={setRange} items={ranges} />}
      />

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      ) : data ? (
        <div className={cn('space-y-6 transition-opacity', loading && 'opacity-60')}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label={t("Revenue")} value={formatCompactPrice(data.revenue.value)} change={data.revenue.change} icon={DollarSign} />
            <StatCard label={t("Orders")} value={formatNumber(data.orders.value)} change={data.orders.change} icon={ShoppingCart} />
            <StatCard label={t("Avg. order value")} value={formatPrice(data.averageOrderValue.value)} change={data.averageOrderValue.change} icon={Receipt} />
            <StatCard label={t("Customers")} value={formatNumber(data.customers.value)} change={data.customers.change} icon={Users} />
            <StatCard label={t("Conversion rate")} value={`${data.conversionRate.value.toFixed(2)}%`} change={data.conversionRate.change} icon={Percent} hint={t("of store visits")} />
          </div>

          <ChartCard title={t("Revenue over time")} description={weekly ? t("Per week") : t("Per day")}>
            <div className="h-80" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.series} margin={{ left: -8, right: 4, top: 4 }}>
                  <defs>
                    <linearGradient id="an-rev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--color-brand-600)" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="var(--color-brand-600)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#efedea" />
                  <XAxis dataKey="date" tick={axis} tickLine={false} axisLine={false} tickFormatter={tickFmt} minTickGap={32} />
                  <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatCompactPrice(v)} width={56} />
                  <Tooltip cursor={{ stroke: '#d6d3d1' }} content={<ChartTooltip format={(v) => formatPrice(v)} />} />
                  <Area type="monotone" dataKey="revenue" name="Revenue" stroke="var(--color-brand-700)" strokeWidth={2} fill="url(#an-rev)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          <div className="grid gap-6 xl:grid-cols-2">
            <ChartCard title={t("Orders over time")} description={weekly ? t("Per week") : t("Per day")}>
              <div className="h-72" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.series} margin={{ left: -20, right: 0, top: 4 }}>
                    <CartesianGrid vertical={false} stroke="#efedea" />
                    <XAxis dataKey="date" tick={axis} tickLine={false} axisLine={false} tickFormatter={tickFmt} minTickGap={24} />
                    <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip cursor={{ fill: '#f5f5f4' }} content={<ChartTooltip />} />
                    <Bar dataKey="orders" name="Orders" fill="var(--color-ink)" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title={t("Sales by category")} description={t("Share of revenue")}>
              {data.byCategory.length === 0 ? (
                <EmptyState compact icon={DollarSign} title={t("No sales in this period")} />
              ) : (
                <div className="flex flex-col items-center gap-6 sm:flex-row">
                  <div className="relative h-56 w-56 shrink-0" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={data.byCategory} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="100%" paddingAngle={2} stroke="none">
                          {data.byCategory.map((c, i) => <Cell key={t(c.name)} fill={pieColors[i % pieColors.length]} />)}
                        </Pie>
                        <Tooltip content={<ChartTooltip dateLabel={false} format={(v) => formatPrice(v)} />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xs text-muted">{t("Total")}</span>
                      <span className="font-display text-xl font-semibold">{formatCompactPrice(data.revenue.value)}</span>
                    </div>
                  </div>
                  <ul className="w-full space-y-2.5">
                    {data.byCategory.map((c, i) => (
                      <li key={t(c.name)} className="flex items-center gap-3 text-sm">
                        <span className="size-2.5 rounded-sm" style={{ backgroundColor: pieColors[i % pieColors.length] }} />
                        <span className="flex-1 text-stone-700">{t(c.name)}</span>
                        <span className="text-muted tabular-nums">{Math.round((c.value / (data.revenue.value || 1)) * 100)}%</span>
                        <span className="w-20 text-end font-medium tabular-nums">{formatCompactPrice(c.value)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </ChartCard>
          </div>

          <ChartCard title={t("Top products")} description={t("By revenue in this period")}>
            {data.topProducts.length === 0 ? (
              <EmptyState compact icon={ShoppingCart} title={t("No product sales yet")} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="border-b border-line text-start text-xs text-muted">
                      <th className="pb-3 font-medium">{t("Product")}</th>
                      <th className="pb-3 text-end font-medium">{t("Units")}</th>
                      <th className="pb-3 text-end font-medium">{t("Revenue")}</th>
                      <th className="w-40 pb-3 ps-6 font-medium">{t("Share")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/70">
                    {data.topProducts.map((tp) => (
                      <tr key={tp.product.id}>
                        <td className="py-3">
                          <div className="flex items-center gap-3">
                            <ProductImage product={tp.product} className="size-10 rounded-lg" />
                            <span className="font-medium text-ink">{t(tp.product.name)}</span>
                          </div>
                        </td>
                        <td className="py-3 text-end tabular-nums">{formatNumber(tp.units)}</td>
                        <td className="py-3 text-end font-medium tabular-nums">{formatPrice(tp.revenue)}</td>
                        <td className="py-3 ps-6">
                          <div className="h-1.5 overflow-hidden rounded-full bg-stone-100">
                            <div className="h-full rounded-full bg-brand-600" style={{ width: `${(tp.revenue / data.topProducts[0].revenue) * 100}%` }} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ChartCard>
        </div>
      ) : null}
    </>
  )
}

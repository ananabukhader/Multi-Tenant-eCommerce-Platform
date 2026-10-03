import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowRight, DollarSign, Package, PackagePlus, ShoppingCart, Users } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Order } from '@/types'
import { merchantService } from '@/services/api'
import { useAuth } from '@/context/AuthContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatCompactPrice, formatDate, formatNumber, formatPrice } from '@/lib/utils'
import { ChartCard, PageHeader, Panel, PanelHeader, StatCard } from '@/components/merchant/Cards'
import { ChartTooltip } from '@/components/merchant/ChartTooltip'
import { OrderStatusBadge } from '@/components/shared/OrderStatus'
import { ProductImage } from '@/components/shared/ProductImage'
import { ButtonLink, DataTable, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import type { Column } from '@/components/ui'
import { t } from '@/i18n'

const axis = { fontSize: 11, fill: '#8a8a92' }
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}</div>
      <div className="grid gap-4 xl:grid-cols-3"><Skeleton className="h-80 rounded-2xl xl:col-span-2" /><Skeleton className="h-80 rounded-2xl" /></div>
    </div>
  )
}

export default function DashboardPage() {
  useDocumentTitle('Dashboard')
  const { session } = useAuth()
  const navigate = useNavigate()
  const { data, loading, error, reload } = useAsync(() => merchantService.dashboard(), [session?.storeId])

  const weekdaySales = useMemo(() => {
    const totals = weekdays.map((d) => ({ day: d, revenue: 0 }))
    data?.series.forEach((p) => (totals[new Date(p.date).getDay()].revenue += p.revenue))
    return [...totals.slice(1), totals[0]]
  }, [data])

  const orderColumns: Column<Order>[] = [
    { key: 'id', header: 'Order', cell: (o) => <span className="font-medium text-ink">{o.id}</span> },
    { key: 'customer', header: 'Customer', cell: (o) => <span className="text-stone-700">{o.customer.name}</span> },
    { key: 'date', header: 'Date', cell: (o) => <span className="text-muted">{formatDate(o.createdAt, { month: 'short', day: 'numeric' })}</span> },
    { key: 'status', header: 'Status', cell: (o) => <OrderStatusBadge status={o.status} /> },
    { key: 'total', header: 'Total', headerClassName: 'text-end', className: 'text-end font-medium tabular-nums', cell: (o) => formatPrice(o.total) },
  ]

  if (error) return <ErrorState message={error} onRetry={reload} />

  return (
    <>
      <PageHeader
        title={t('{greeting}, {name}', { greeting: t(greeting()), name: session?.name.split(' ')[0] ?? '' })}
        description={`${t('Here’s how your store did in the last 30 days')} · ${formatDate(new Date().toISOString(), { weekday: 'long', month: 'long', day: 'numeric' })}`}
        actions={
          <>
            <ButtonLink to="/merchant/analytics" variant="outline">{t("View analytics")}</ButtonLink>
            <ButtonLink to="/merchant/products/new" leftIcon={<PackagePlus className="size-4" />}>{t("Add product")}</ButtonLink>
          </>
        }
      />

      {loading && !data ? (
        <DashboardSkeleton />
      ) : data ? (
        <div className="space-y-6">
          {data.products.value === 0 && (
            <Panel className="flex flex-col items-start gap-4 border-brand-200 bg-brand-50/60 sm:flex-row sm:items-center">
              <span className="flex size-11 items-center justify-center rounded-xl bg-brand-700 text-white"><PackagePlus className="size-5" /></span>
              <div className="flex-1">
                <p className="font-semibold text-ink">{t("Your store is ready. Add your first product.")}</p>
                <p className="text-sm text-muted">{t("Shoppers will see it on your storefront as soon as you publish.")}</p>
              </div>
              <ButtonLink to="/merchant/products/new">{t("Add product")}</ButtonLink>
            </Panel>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={t("Revenue")} value={formatPrice(data.revenue.value, 0)} change={data.revenue.change} icon={DollarSign} trend={data.series.map((p) => p.revenue)} />
            <StatCard label={t("Orders")} value={formatNumber(data.orders.value)} change={data.orders.change} icon={ShoppingCart} trend={data.series.map((p) => p.orders)} />
            <StatCard label={t("Products")} value={formatNumber(data.products.value)} change={data.products.change} icon={Package} hint={t("new this month")} />
            <StatCard label={t("Customers")} value={formatNumber(data.customers.value)} change={data.customers.change} icon={Users} trend={data.series.map((p) => p.visitors)} />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <ChartCard title={t("Revenue")} description={t("Daily revenue, last 30 days")} className="xl:col-span-2">
              <div className="h-72" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.series} margin={{ left: -12, right: 4, top: 4 }}>
                    <defs>
                      <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-brand-600)" stopOpacity={0.22} />
                        <stop offset="100%" stopColor="var(--color-brand-600)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#efedea" />
                    <XAxis dataKey="date" tick={axis} tickLine={false} axisLine={false} tickFormatter={(d: string) => formatDate(d, { month: 'short', day: 'numeric' })} minTickGap={28} />
                    <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatCompactPrice(v)} width={56} />
                    <Tooltip cursor={{ stroke: '#d6d3d1' }} content={<ChartTooltip format={(v) => formatPrice(v)} />} />
                    <Area type="monotone" dataKey="revenue" name="Revenue" stroke="var(--color-brand-700)" strokeWidth={2} fill="url(#rev)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title={t("Orders")} description={t("Orders per day")}>
              <div className="h-72" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.series.slice(-14)} margin={{ left: -24, right: 0, top: 4 }}>
                    <CartesianGrid vertical={false} stroke="#efedea" />
                    <XAxis dataKey="date" tick={axis} tickLine={false} axisLine={false} tickFormatter={(d: string) => formatDate(d, { day: 'numeric' })} />
                    <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip cursor={{ fill: '#f5f5f4' }} content={<ChartTooltip />} />
                    <Bar dataKey="orders" name="Orders" fill="var(--color-ink)" radius={[5, 5, 0, 0]} maxBarSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Panel padded={false} className="overflow-hidden xl:col-span-2">
              <PanelHeader
                title={t("Recent orders")}
                className="p-5 sm:px-6"
                action={<Link to="/merchant/orders" className="flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">{t("All orders")} <ArrowRight className="rtl:-scale-x-100 size-3.5" /></Link>}
              />
              {data.recentOrders.length === 0 ? (
                <EmptyState compact icon={ShoppingCart} title={t("No orders yet")} description={t("New orders appear here the moment a shopper checks out.")} />
              ) : (
                <DataTable
                  columns={orderColumns}
                  rows={data.recentOrders}
                  rowKey={(o) => o.id}
                  onRowClick={(o) => navigate(`/merchant/orders/${o.id}`)}
                  mobileCard={(o) => (
                    <Link to={`/merchant/orders/${o.id}`} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div>
                        <p className="text-sm font-medium">{o.id} <span className="font-normal text-muted">· {o.customer.name}</span></p>
                        <p className="mt-1"><OrderStatusBadge status={o.status} /></p>
                      </div>
                      <span className="text-sm font-semibold tabular-nums">{formatPrice(o.total)}</span>
                    </Link>
                  )}
                />
              )}
            </Panel>

            <ChartCard title={t("Sales by weekday")} description={t("Where your revenue lands in a week")}>
              <div className="h-56" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekdaySales} margin={{ left: -4, right: 0, top: 4 }}>
                    <XAxis dataKey="day" tick={axis} tickLine={false} axisLine={false} tickFormatter={(d: string) => t(d)} />
                    <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatCompactPrice(v)} width={52} />
                    <Tooltip cursor={{ fill: '#f5f5f4' }} content={<ChartTooltip dateLabel={false} format={(v) => formatPrice(v)} />} />
                    <Bar dataKey="revenue" name="Revenue" fill="var(--color-brand-300)" activeBar={{ fill: 'var(--color-brand-700)' }} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel>
              <PanelHeader title={t("Top products")} description={t("By lifetime revenue")} className="mb-4" />
              {data.topProducts.length === 0 ? (
                <EmptyState compact icon={Package} title={t("No sales yet")} />
              ) : (
                <ul className="space-y-1">
                  {data.topProducts.map((tp, i) => {
                    const share = tp.revenue / data.topProducts[0].revenue
                    return (
                      <li key={tp.product.id}>
                        <Link to={`/merchant/products/${tp.product.id}/edit`} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-stone-50">
                          <span className="w-4 text-xs text-muted tabular-nums">{i + 1}</span>
                          <ProductImage product={tp.product} className="size-10 shrink-0 rounded-lg" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-ink">{t(tp.product.name)}</p>
                            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-100">
                              <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.max(6, share * 100)}%` }} />
                            </div>
                          </div>
                          <div className="text-end">
                            <p className="text-sm font-semibold tabular-nums">{formatCompactPrice(tp.revenue)}</p>
                            <p className="text-xs text-muted">{formatNumber(tp.units)} {t("sold")}</p>
                          </div>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Panel>

            <Panel>
              <PanelHeader
                title={t("Low stock")}
                description={t("10 units or fewer")}
                className="mb-4"
                action={<Link to="/merchant/products?stock=low" className="text-sm font-medium text-brand-700 hover:underline">{t("Manage")}</Link>}
              />
              {data.lowStock.length === 0 ? (
                <EmptyState compact icon={Package} title={t("Stock looks healthy")} description={t("Nothing is running low right now.")} />
              ) : (
                <ul className="divide-y divide-line">
                  {data.lowStock.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 py-3">
                      <ProductImage product={p} className="size-10 shrink-0 rounded-lg" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{t(p.name)}</p>
                        <p className="text-xs text-muted">{p.sku}</p>
                      </div>
                      <span className={p.stock === 0 ? 'flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700' : 'flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800'}>
                        {p.stock === 0 && <AlertTriangle className="size-3" />}
                        {p.stock === 0 ? t("Sold out") : t('{n} left', { n: p.stock })}
                      </span>
                      <Link to={`/merchant/products/${p.id}/edit`} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-stone-100">{t("Restock")}</Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      ) : null}
    </>
  )
}

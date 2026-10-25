import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Eye, Inbox, MoreHorizontal, Search, X } from 'lucide-react'
import type { Order, OrderStatus } from '@/types'
import { merchantService } from '@/services/api'
import { useAuth } from '@/context/AuthContext'
import { useAsync } from '@/hooks/useAsync'
import { useDebounce } from '@/hooks/useDebounce'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDate, formatPrice } from '@/lib/utils'
import { PageHeader, Panel } from '@/components/merchant/Cards'
import { OrderStatusBadge, PaymentStatusBadge, orderStatusMeta, orderStatuses } from '@/components/shared/OrderStatus'
import { Button, DataTable, Dropdown, EmptyState, ErrorState, Input, Pagination, Segmented, TableSkeleton } from '@/components/ui'
import type { Column } from '@/components/ui'
import { t } from '@/i18n'

const PAGE_SIZE = 10

export default function OrdersPage() {
  useDocumentTitle('Orders')
  const { session } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const status = (params.get('status') ?? 'all') as OrderStatus | 'all'
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const page = Number(params.get('page') ?? 1)
  const dq = useDebounce(q, 250)

  const { data, loading, error, reload } = useAsync(
    () => merchantService.orders.list({ q: dq, status, from, to, page, pageSize: PAGE_SIZE }),
    [session?.storeId, dq, status, from, to, page],
  )

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v && v !== 'all' ? next.set(k, v) : next.delete(k)))
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }

  const columns: Column<Order>[] = [
    { key: 'order', header: 'Order', cell: (o) => <span className="font-semibold text-ink">{o.id}</span> },
    {
      key: 'customer', header: 'Customer', cell: (o) => (
        <div>
          <p className="font-medium text-ink">{o.customer.name}</p>
          <p className="text-xs text-muted">{o.customer.email}</p>
        </div>
      ),
    },
    { key: 'date', header: 'Date', cell: (o) => <span className="whitespace-nowrap text-stone-600">{formatDate(o.createdAt)}</span> },
    { key: 'items', header: 'Items', cell: (o) => <span className="text-stone-600 tabular-nums">{o.items.reduce((s, i) => s + i.quantity, 0)}</span> },
    { key: 'total', header: 'Total', cell: (o) => <span className="font-medium tabular-nums">{formatPrice(o.total)}</span> },
    { key: 'payment', header: 'Payment', cell: (o) => <PaymentStatusBadge status={o.paymentStatus} /> },
    { key: 'status', header: 'Status', cell: (o) => <OrderStatusBadge status={o.status} /> },
    {
      key: 'actions', header: <span className="sr-only">{t("Actions")}</span>, className: 'text-end', cell: (o) => (
        <div onClick={(e) => e.stopPropagation()} className="flex justify-end">
          <Dropdown
            items={[
              { label: t("View details"), icon: <Eye />, onSelect: () => navigate(`/merchant/orders/${o.id}`) },
              { label: t("Copy order number"), icon: <ChevronRight className="rtl:-scale-x-100" />, onSelect: () => navigator.clipboard?.writeText(o.id) },
            ]}
            trigger={({ toggle }) => (
              <button onClick={toggle} className="rounded-lg p-1.5 text-muted transition hover:bg-stone-100 hover:text-ink" aria-label={`Actions for ${o.id}`}>
                <MoreHorizontal className="size-4" />
              </button>
            )}
          />
        </div>
      ),
    },
  ]

  const hasFilters = !!(q || from || to || status !== 'all')

  return (
    <>
      <PageHeader title={t("Orders")} description={data ? t('{n} orders in your store', { n: data.counts.all }) : t("Orders placed with your store")} />

      <Segmented
        value={status}
        onChange={(v) => set({ status: v })}
        items={[{ value: 'all' as const, label: t("All"), count: data?.counts.all }, ...orderStatuses.map((s) => ({ value: s, label: orderStatusMeta[s].label, count: data?.counts[s] }))]}
      />

      <Panel padded={false} className="mt-4 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row md:items-end">
          <Input containerClassName="md:w-80" leftIcon={<Search />} placeholder={t("Search by order, customer or email")} value={q} onChange={(e) => set({ q: e.target.value })} className="h-10" aria-label={t("Search orders")} />
          <div className="flex gap-2 md:ms-auto">
            <Input type="date" aria-label={t("From date")} value={from} onChange={(e) => set({ from: e.target.value })} className="h-10" containerClassName="flex-1 md:w-40" />
            <Input type="date" aria-label={t("To date")} value={to} onChange={(e) => set({ to: e.target.value })} className="h-10" containerClassName="flex-1 md:w-40" />
            {hasFilters && (
              <Button variant="ghost" className="h-10" onClick={() => setParams({}, { replace: true })} leftIcon={<X className="size-4" />}>
                <span className="hidden sm:inline">{t("Clear")}</span>
              </Button>
            )}
          </div>
        </div>

        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <TableSkeleton rows={8} />
        ) : data && data.items.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title={hasFilters ? t("No orders match these filters") : t("No orders yet")}
            description={hasFilters ? t("Try a different status, date range or search term.") : t("When shoppers buy from your store, orders land here.")}
            action={hasFilters ? <Button variant="outline" onClick={() => setParams({}, { replace: true })}>{t("Clear filters")}</Button> : undefined}
          />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={data?.items ?? []}
              rowKey={(o) => o.id}
              loading={loading}
              onRowClick={(o) => navigate(`/merchant/orders/${o.id}`)}
              mobileCard={(o) => (
                <Link to={`/merchant/orders/${o.id}`} className="block px-4 py-4 active:bg-stone-50">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-ink">{o.id}</p>
                      <p className="mt-0.5 text-sm text-stone-600">{o.customer.name}</p>
                    </div>
                    <p className="font-semibold tabular-nums">{formatPrice(o.total)}</p>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <OrderStatusBadge status={o.status} />
                    <PaymentStatusBadge status={o.paymentStatus} />
                    <span className="ms-auto text-xs text-muted">{formatDate(o.createdAt, { month: 'short', day: 'numeric' })} · {o.items.length} {t("items")}</span>
                  </div>
                </Link>
              )}
            />
            <div className="border-t border-line px-4 py-3 sm:px-5">
              {data && data.totalPages > 1 ? (
                <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={PAGE_SIZE} onChange={(p) => set({ page: String(p) })} />
              ) : (
                <p className="text-sm text-muted">{data?.total} {data?.total === 1 ? t("order") : t("orders")}</p>
              )}
            </div>
          </>
        )}
      </Panel>
    </>
  )
}

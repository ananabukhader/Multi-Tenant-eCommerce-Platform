import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, MapPin, PackageOpen, Search } from 'lucide-react'
import type { Order, OrderStatus } from '@/types'
import { orderService, storeService } from '@/services/api'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDate, formatPrice } from '@/lib/utils'
import { ProductImage } from '@/components/shared/ProductImage'
import { StoreLogo } from '@/components/shared/Brand'
import { OrderProgress, OrderStatusBadge, OrderTimeline, orderStatusMeta, orderStatuses } from '@/components/shared/OrderStatus'
import { ButtonLink, EmptyState, ErrorState, Input, Modal, Segmented, Skeleton } from '@/components/ui'
import { SummaryRow } from '@/components/shopper/SummaryRow'
import { t } from '@/i18n'

function OrderCard({ order, onOpen }: { order: Order; onOpen: () => void }) {
  const store = storeService.peek(order.storeId)
  const units = order.items.reduce((s, i) => s + i.quantity, 0)
  return (
    <article className="rounded-2xl border border-line bg-surface transition hover:border-stone-300 hover:shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex items-center gap-3">
          {store && <StoreLogo store={store} size="sm" />}
          <div>
            <p className="text-sm font-semibold text-ink">{store?.name}</p>
            <p className="text-xs text-muted">{t("Order")} {order.id} · {formatDate(order.createdAt)}</p>
          </div>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>
      <div className="grid gap-5 px-5 py-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex -space-x-3">
            {order.items.slice(0, 3).map((it) => (
              <ProductImage key={it.productId} product={it} className="size-14 rounded-xl ring-2 ring-surface" />
            ))}
          </div>
          <div className="min-w-0">
            <p className="line-clamp-1 text-sm text-ink">{order.items.map((i) => t(i.name)).join('، ')}</p>
            <p className="mt-0.5 text-xs text-muted">{units} {units === 1 ? t("item") : t("items")} · {formatPrice(order.total)}</p>
          </div>
        </div>
        <button onClick={onOpen} className="flex items-center justify-center gap-1 rounded-xl border border-line px-4 py-2 text-sm font-medium text-ink transition hover:bg-stone-50">
          {t("View order")} <ChevronRight className="rtl:-scale-x-100 size-4" />
        </button>
      </div>
      {order.status !== 'cancelled' && order.status !== 'completed' && (
        <div className="border-t border-line px-5 py-4"><OrderProgress status={order.status} /></div>
      )}
    </article>
  )
}

export default function MyOrdersPage() {
  useDocumentTitle('My orders')
  const { data, loading, error, reload } = useAsync(() => orderService.listMine(), [])
  const [status, setStatus] = useState<OrderStatus | 'all'>('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Order | null>(null)

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (data ?? [])
      .filter((o) => status === 'all' || o.status === status)
      .filter((o) => !term || o.id.toLowerCase().includes(term) || storeService.peek(o.storeId)?.name.toLowerCase().includes(term) || o.items.some((i) => i.name.toLowerCase().includes(term)))
  }, [data, status, q])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: data?.length ?? 0 }
    orderStatuses.forEach((s) => (c[s] = data?.filter((o) => o.status === s).length ?? 0))
    return c
  }, [data])

  const openStore = open ? storeService.peek(open.storeId) : undefined

  return (
    <div className="container-page max-w-4xl py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-4xl font-semibold">{t("My orders")}</h1>
          <p className="mt-2 text-sm text-muted">{t("Track deliveries and review past purchases from every store.")}</p>
        </div>
        <Input containerClassName="sm:w-72" leftIcon={<Search />} placeholder={t("Search orders, stores, products")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("Search orders")} />
      </div>

      <Segmented
        className="mt-8"
        value={status}
        onChange={setStatus}
        items={[{ value: 'all' as const, label: t("All"), count: counts.all }, ...orderStatuses.map((s) => ({ value: s, label: orderStatusMeta[s].label, count: counts[s] }))]}
      />

      <div className="mt-6 space-y-4">
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-2xl" />)
        ) : data?.length === 0 ? (
          <EmptyState icon={PackageOpen} title={t("You haven't placed any orders yet.")} description={t("When you buy from a store, your orders show up here.")} action={<ButtonLink to="/stores">{t("Start shopping")}</ButtonLink>} />
        ) : filtered.length === 0 ? (
          <EmptyState compact icon={Search} title={t("No orders match")} description={t("Try another status or search term.")} />
        ) : (
          filtered.map((o) => <OrderCard key={o.id} order={o} onOpen={() => setOpen(o)} />)
        )}
      </div>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? t('Order {id}', { id: open.id }) : ''} description={open ? t('Placed {date} at {store}', { date: formatDate(open.createdAt), store: openStore?.name ?? '' }) : ''} size="lg">
        {open && (
          <div className="grid max-h-[65dvh] gap-6 overflow-y-auto sm:grid-cols-[1.2fr_1fr]">
            <div>
              <ul className="space-y-3">
                {open.items.map((it) => (
                  <li key={it.productId} className="flex items-center gap-3">
                    <ProductImage product={it} className="size-12 rounded-lg" />
                    <Link to={`/store/${openStore?.slug}/product/${it.productId}`} className="flex-1 text-sm hover:text-brand-700">{t(it.name)} <span className="text-muted">× {it.quantity}</span></Link>
                    <span className="text-sm tabular-nums">{formatPrice(it.price * it.quantity)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 space-y-2.5 border-t border-line pt-4">
                <SummaryRow label={t("Subtotal")} value={formatPrice(open.subtotal)} />
                <SummaryRow label={t("Shipping")} value={open.shippingCost ? formatPrice(open.shippingCost) : t('Free')} />
                <SummaryRow label={t("Total")} value={formatPrice(open.total)} strong />
              </div>
              <p className="mt-5 flex items-start gap-2 text-sm text-muted">
                <MapPin className="mt-0.5 size-4 shrink-0" />
                {open.shippingAddress.line1}، {t(open.shippingAddress.city)}، {t(open.shippingAddress.country)}
              </p>
            </div>
            <div>
              <p className="mb-4 text-sm font-semibold">{t("Tracking")}</p>
              <OrderTimeline events={open.timeline} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

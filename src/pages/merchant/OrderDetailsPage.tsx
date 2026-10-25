import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CreditCard, Mail, MapPin, Phone, Printer, ShieldOff } from 'lucide-react'
import type { OrderStatus } from '@/types'
import { merchantService } from '@/services/api'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDateTime, formatPrice, initials } from '@/lib/utils'
import { Panel, PanelHeader } from '@/components/merchant/Cards'
import { OrderStatusBadge, OrderTimeline, PaymentStatusBadge, orderStatusMeta } from '@/components/shared/OrderStatus'
import { ProductImage } from '@/components/shared/ProductImage'
import { SummaryRow } from '@/components/shopper/SummaryRow'
import { Button, ButtonLink, ConfirmDialog, EmptyState, LoadingState, Select } from '@/components/ui'
import { t } from '@/i18n'

const next: Record<OrderStatus, OrderStatus | null> = { pending: 'processing', processing: 'shipped', shipped: 'completed', completed: null, cancelled: null }
const nextLabel: Record<OrderStatus, string> = { pending: 'Mark as processing', processing: 'Mark as shipped', shipped: 'Mark as delivered', completed: '', cancelled: '' }

export default function OrderDetailsPage() {
  const { orderId = '' } = useParams()
  const { session } = useAuth()
  const { toast } = useToast()
  useDocumentTitle(t('Order {id}', { id: orderId }))
  const { data: order, error, setData } = useAsync(() => merchantService.orders.get(orderId), [orderId, session?.storeId])
  const [saving, setSaving] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [selected, setSelected] = useState<OrderStatus | ''>('')

  if (error) {
    return (
      <EmptyState
        icon={ShieldOff}
        title={t("Order not available")}
        description={`${t(error)} ${t('Orders from other stores are never visible here.')}`}
        action={<ButtonLink to="/merchant/orders" variant="outline">{t("Back to orders")}</ButtonLink>}
      />
    )
  }
  if (!order) return <LoadingState label={t("Loading order")} />

  const update = async (status: OrderStatus) => {
    setSaving(true)
    try {
      const updated = await merchantService.orders.updateStatus(order.id, status)
      setData(updated)
      setSelected('')
      toast({ title: status === 'cancelled' ? t('Order cancelled') : t('Order updated'), description: t('{id} is now {status}.', { id: order.id, status: t(orderStatusMeta[status].label) }) })
    } catch (e) {
      toast({ title: t("Update failed"), description: e instanceof Error ? e.message : undefined, variant: 'error' })
    } finally {
      setSaving(false)
      setConfirmCancel(false)
    }
  }

  const closed = order.status === 'completed' || order.status === 'cancelled'
  const units = order.items.reduce((s, i) => s + i.quantity, 0)

  return (
    <>
      <Link to="/merchant/orders" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="rtl:-scale-x-100 size-4" /> {t("Orders")}</Link>

      <div className="mb-6 flex flex-col gap-4 sm:mb-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold sm:text-[28px]">{t("Order")} {order.id}</h1>
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.paymentStatus} />
          </div>
          <p className="mt-1 text-sm text-muted">{t("Placed")} {formatDateTime(order.createdAt)} · {units} {t("items")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" leftIcon={<Printer className="size-4" />} onClick={() => window.print()}>{t("Print")}</Button>
          {!closed && <Button variant="outline" className="text-red-600 hover:border-red-200 hover:bg-red-50" onClick={() => setConfirmCancel(true)}>{t("Cancel order")}</Button>}
          {next[order.status] && <Button loading={saving} onClick={() => update(next[order.status]!)}>{t(nextLabel[order.status])}</Button>}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Panel padded={false}>
            <PanelHeader title={t("Products")} description={t('{n} line items', { n: order.items.length })} className="p-5 sm:px-6" />
            <ul className="divide-y divide-line border-t border-line">
              {order.items.map((it) => (
                <li key={it.productId} className="flex items-center gap-4 px-5 py-4 sm:px-6">
                  <ProductImage product={it} className="size-14 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <Link to={`/merchant/products/${it.productId}/edit`} className="line-clamp-1 font-medium text-ink hover:text-brand-700">{t(it.name)}</Link>
                    <p className="text-sm text-muted tabular-nums">{formatPrice(it.price)} × {it.quantity}</p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatPrice(it.price * it.quantity)}</p>
                </li>
              ))}
            </ul>
            <div className="space-y-2.5 border-t border-line bg-stone-50/50 px-5 py-5 sm:px-6">
              <SummaryRow label={t("Subtotal")} value={formatPrice(order.subtotal)} />
              <SummaryRow label={t("Shipping")} value={order.shippingCost ? formatPrice(order.shippingCost) : t('Free')} />
              <SummaryRow label={t("Tax")} value="Included" muted />
              <div className="border-t border-line pt-3"><SummaryRow label={t("Total")} value={formatPrice(order.total)} strong /></div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title={t("Timeline")} description={t("Every change to this order")} className="mb-6" />
            <OrderTimeline events={order.timeline} />
          </Panel>
        </div>

        <div className="space-y-6">
          {!closed && (
            <Panel>
              <PanelHeader title={t("Update status")} className="mb-4" />
              <div className="flex gap-2">
                <Select
                  aria-label={t("New status")}
                  containerClassName="flex-1"
                  className="h-10"
                  value={selected}
                  onChange={(e) => setSelected(e.target.value as OrderStatus)}
                  placeholder={t("Choose status")}
                  options={(['pending', 'processing', 'shipped', 'completed'] as OrderStatus[]).filter((s) => s !== order.status).map((s) => ({ value: s, label: orderStatusMeta[s].label }))}
                />
                <Button className="h-10" disabled={!selected} loading={saving} onClick={() => selected && update(selected)}>{t("Update")}</Button>
              </div>
            </Panel>
          )}

          <Panel>
            <PanelHeader title={t("Customer")} className="mb-4" />
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">{initials(order.customer.name)}</span>
              <p className="font-medium text-ink">{order.customer.name}</p>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-stone-600">
              <li className="flex items-center gap-2.5"><Mail className="size-4 text-muted" /><a href={`mailto:${order.customer.email}`} className="hover:text-ink">{order.customer.email}</a></li>
              <li className="flex items-center gap-2.5"><Phone className="size-4 text-muted" />{order.customer.phone}</li>
            </ul>
          </Panel>

          <Panel>
            <PanelHeader title={t("Shipping address")} className="mb-4" />
            <p className="flex gap-2.5 text-sm leading-relaxed text-stone-600">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted" />
              <span>{order.customer.name}<br />{order.shippingAddress.line1}<br />{t(order.shippingAddress.city)} {order.shippingAddress.postalCode}<br />{t(order.shippingAddress.country)}</span>
            </p>
          </Panel>

          <Panel>
            <PanelHeader title={t("Payment")} className="mb-4" />
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2.5 text-stone-600"><CreditCard className="size-4 text-muted" />{t(order.paymentMethod)}</span>
              <PaymentStatusBadge status={order.paymentStatus} />
            </div>
            <p className="mt-3 text-sm text-muted">{t("Amount:")} <span className="font-medium text-ink tabular-nums">{formatPrice(order.total)}</span></p>
          </Panel>
        </div>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title={t('Cancel order {id}?', { id: order.id })}
        description={order.paymentStatus === 'paid' ? t("The customer will be refunded and notified by email. This can’t be undone.") : t("The customer will be notified by email. This can’t be undone.")}
        confirmLabel={t("Cancel order")}
        cancelLabel={t("Keep order")}
        loading={saving}
        onConfirm={() => update('cancelled')}
        onClose={() => setConfirmCancel(false)}
      />
    </>
  )
}

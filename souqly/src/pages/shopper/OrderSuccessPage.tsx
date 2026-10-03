import { Link, useParams } from 'react-router-dom'
import { Check, MapPin, Package, Truck } from 'lucide-react'
import { orderService, storeService } from '@/services/api'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDate, formatPrice } from '@/lib/utils'
import { ProductImage } from '@/components/shared/ProductImage'
import { StoreLogo } from '@/components/shared/Brand'
import { ButtonLink, ErrorState, LoadingState } from '@/components/ui'
import { SummaryRow } from '@/components/shopper/SummaryRow'
import { t } from '@/i18n'

export default function OrderSuccessPage() {
  const { orderId = '' } = useParams()
  useDocumentTitle('Order confirmed')
  const { data, error, reload } = useAsync(() => orderService.getCheckout(orderId), [orderId])

  if (error) return <ErrorState title={t("Order not found")} message={error} onRetry={reload} className="py-32" />
  if (!data) return <LoadingState label={t("Loading your order")} />

  const first = data[0]
  const total = data.reduce((s, o) => s + o.total, 0)
  const subtotal = data.reduce((s, o) => s + o.subtotal, 0)
  const shipping = data.reduce((s, o) => s + o.shippingCost, 0)
  const eta = new Date(new Date(first.createdAt).getTime() + 4 * 86_400_000).toISOString()

  return (
    <div className="container-page max-w-3xl py-14">
      <div className="text-center">
        <div className="relative mx-auto flex size-20 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-emerald-200 opacity-40 [animation-iteration-count:2]" />
          <span className="relative flex size-16 animate-pop items-center justify-center rounded-full bg-emerald-600 text-white shadow-lift">
            <Check className="size-8" strokeWidth={2.5} />
          </span>
        </div>
        <h1 className="mt-6 text-4xl font-semibold">{t('Thank you, {name}.', { name: first.customer.name.split(' ')[0] })}</h1>
        <p className="mx-auto mt-3 max-w-md text-[15px] text-muted">
          {t('Your order is confirmed. A receipt is on its way to {email}.', { email: first.customer.email })}
          {data.length > 1 && ` ${t('{n} stores will ship your items separately.', { n: data.length })}`}
        </p>
        <div className="mt-6 inline-flex flex-wrap justify-center gap-2">
          {data.map((o) => <span key={o.id} className="rounded-full border border-line bg-surface px-3 py-1 text-sm font-medium tabular-nums">{o.id}</span>)}
        </div>
      </div>

      <div className="mt-12 overflow-hidden rounded-2xl border border-line bg-surface">
        {data.map((o) => {
          const store = storeService.peek(o.storeId)
          return (
            <section key={o.id} className="border-b border-line p-6 last:border-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {store && <StoreLogo store={store} size="sm" />}
                  <span className="text-sm font-semibold">{store?.name}</span>
                </div>
                <span className="text-xs text-muted">{t("Order")} {o.id}</span>
              </div>
              <ul className="mt-4 space-y-3">
                {o.items.map((it) => (
                  <li key={it.productId} className="flex items-center gap-3">
                    <ProductImage product={it} className="size-12 rounded-lg" />
                    <span className="flex-1 text-sm text-ink">{t(it.name)} <span className="text-muted">× {it.quantity}</span></span>
                    <span className="text-sm tabular-nums">{formatPrice(it.price * it.quantity)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        <div className="space-y-3 bg-stone-50/60 p-6">
          <SummaryRow label={t("Subtotal")} value={formatPrice(subtotal)} />
          <SummaryRow label={t("Shipping")} value={shipping === 0 ? t('Free') : formatPrice(shipping)} />
          <div className="border-t border-line pt-3"><SummaryRow label={t("Total paid")} value={formatPrice(total)} strong /></div>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          { icon: MapPin, title: t("Delivering to"), body: `${first.shippingAddress.line1}، ${t(first.shippingAddress.city)}` },
          { icon: Truck, title: t("Estimated arrival"), body: formatDate(eta, { weekday: 'long', month: 'short', day: 'numeric' }) },
          { icon: Package, title: t("Payment"), body: t(first.paymentMethod) },
        ].map((b) => (
          <div key={t(b.title)} className="rounded-2xl border border-line bg-surface p-5">
            <b.icon className="size-4 text-muted" />
            <p className="mt-3 text-xs text-muted">{t(b.title)}</p>
            <p className="mt-0.5 text-sm font-medium text-ink">{t(b.body)}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
        <ButtonLink to="/orders" variant="dark" size="lg">{t("View orders")}</ButtonLink>
        <ButtonLink to="/stores" variant="outline" size="lg">{t("Continue shopping")}</ButtonLink>
      </div>
      <p className="mt-6 text-center text-xs text-muted">
        {t("Questions?")} <Link to="/orders" className="underline underline-offset-2">{t("Track this order")}</Link> {t("any time.")}
      </p>
    </div>
  )
}

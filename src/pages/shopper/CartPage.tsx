import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Lock, ShoppingBag, Trash2, Truck } from 'lucide-react'
import { useCart } from '@/context/CartContext'
import type { CartLine } from '@/context/CartContext'
import { useToast } from '@/context/ToastContext'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { FREE_SHIPPING_THRESHOLD, formatPrice, shippingFor } from '@/lib/utils'
import { ProductImage } from '@/components/shared/ProductImage'
import { QuantitySelector } from '@/components/shared/QuantitySelector'
import { StoreLogo } from '@/components/shared/Brand'
import { Button, ButtonLink, EmptyState } from '@/components/ui'
import { SummaryRow } from '@/components/shopper/SummaryRow'
import { t, tn } from '@/i18n'

export default function CartPage() {
  useDocumentTitle('Cart')
  const { lines, count, subtotal, shipping, total, update, remove } = useCart()
  const { toast } = useToast()
  const navigate = useNavigate()

  if (lines.length === 0) {
    return (
      <div className="container-page">
        <EmptyState
          icon={ShoppingBag}
          title={t("Your cart is empty")}
          description={t("Add products from any store on Souqly — they all check out together.")}
          action={<ButtonLink to="/stores">{t("Browse stores")}</ButtonLink>}
          className="py-32"
        />
      </div>
    )
  }

  // Group lines by store (tenant) — each group becomes its own order.
  const groups = lines.reduce<Map<string, CartLine[]>>((m, l) => m.set(l.storeId, [...(m.get(l.storeId) ?? []), l]), new Map())

  return (
    <div className="container-page py-10">
      <h1 className="text-4xl font-semibold">{t("Cart")}</h1>
      <p className="mt-2 text-sm text-muted">{tn(count, '{n} item', '{n} items')} {tn(groups.size, 'from {n} store', 'from {n} stores')}</p>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {[...groups.entries()].map(([storeId, items]) => {
            const store = items[0].store
            const storeSubtotal = items.reduce((s, l) => s + l.lineTotal, 0)
            const storeShipping = shippingFor(storeSubtotal)
            return (
              <section key={storeId} className="overflow-hidden rounded-2xl border border-line bg-surface">
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-stone-50/60 px-5 py-3">
                  {store && (
                    <Link to={`/store/${store.slug}`} className="flex items-center gap-2.5 text-sm font-semibold text-ink hover:text-brand-700">
                      <StoreLogo store={store} size="sm" className="size-7" /> {t(store.name)}
                    </Link>
                  )}
                  <span className="flex items-center gap-1.5 text-xs text-muted">
                    <Truck className="size-3.5" />
                    {storeShipping === 0 ? t("Free shipping") : t('{amount} away from free shipping', { amount: formatPrice(FREE_SHIPPING_THRESHOLD - storeSubtotal) })}
                  </span>
                </header>
                <ul className="divide-y divide-line">
                  {items.map((l) => (
                    <li key={l.productId} className="flex gap-4 p-5">
                      <Link to={`/store/${store?.slug ?? storeId}/product/${l.productId}`} className="shrink-0">
                        <ProductImage product={l.product} className="size-24 rounded-xl sm:size-28" />
                      </Link>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex justify-between gap-4">
                          <div className="min-w-0">
                            <Link to={`/store/${store?.slug ?? storeId}/product/${l.productId}`} className="line-clamp-2 font-medium text-ink hover:text-brand-700">{t(l.product.name)}</Link>
                            <p className="mt-0.5 text-[13px] text-muted">{t(l.product.category)} · {formatPrice(l.product.price)} {t("each")}</p>
                          </div>
                          <p className="font-semibold text-ink tabular-nums">{formatPrice(l.lineTotal)}</p>
                        </div>
                        <div className="mt-auto flex items-center justify-between pt-3">
                          <QuantitySelector size="sm" value={l.quantity} max={Math.max(1, l.product.stock)} onChange={(v) => update(l.productId, v)} />
                          <button
                            onClick={() => {
                              remove(l.productId)
                              toast({ title: t("Removed from cart"), description: l.product.name, variant: 'info' })
                            }}
                            className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] text-muted transition hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-3.5" /> {t("Remove")}
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
          <Link to="/stores" className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink">
            <ArrowLeft className="rtl:-scale-x-100 size-4" /> {t("Continue shopping")}
          </Link>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-soft">
            <h2 className="font-sans text-base font-semibold">{t("Order summary")}</h2>
            <div className="mt-5 space-y-3">
              <SummaryRow label={t("Subtotal")} value={formatPrice(subtotal)} />
              <SummaryRow label={tn(groups.size, 'Estimated shipping ({n} store)', 'Estimated shipping ({n} stores)')} value={shipping === 0 ? t('Free') : formatPrice(shipping)} />
              <SummaryRow label={t("Tax")} value="Included" muted />
            </div>
            <div className="my-5 border-t border-line" />
            <SummaryRow label={t("Total")} value={formatPrice(total)} strong />
            <Button size="lg" className="mt-6 w-full" onClick={() => navigate('/checkout')} leftIcon={<Lock className="size-4" />}>
              {t("Checkout")}
            </Button>
            <p className="mt-4 text-center text-xs leading-relaxed text-muted">
              {t('Free shipping on store orders over {amount}. Each store ships its items separately.', { amount: formatPrice(FREE_SHIPPING_THRESHOLD) })}
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}

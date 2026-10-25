import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, PackageX, RotateCcw, ShieldCheck, ShoppingBag, Truck, Zap } from 'lucide-react'
import { productService, storeService } from '@/services/api'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useRecentlyViewed } from '@/hooks/useRecentlyViewed'
import { useCart } from '@/context/CartContext'
import { useToast } from '@/context/ToastContext'
import { cn } from '@/lib/utils'
import { StoreHeader } from '@/components/shopper/StoreHeader'
import { ProductGrid } from '@/components/shopper/ProductGrid'
import { SectionHeader } from '@/components/shopper/SectionHeader'
import { StockLabel } from '@/components/shopper/ProductCard'
import { Breadcrumbs } from '@/components/shared/Breadcrumbs'
import { ProductImage } from '@/components/shared/ProductImage'
import { PriceDisplay } from '@/components/shared/PriceDisplay'
import { Rating } from '@/components/shared/Rating'
import { QuantitySelector } from '@/components/shared/QuantitySelector'
import { StoreLogo } from '@/components/shared/Brand'
import { Button, ButtonLink, EmptyState, LoadingState, Skeleton, UnderlineTabs } from '@/components/ui'
import { t } from '@/i18n'

export default function ProductDetailsPage() {
  const { storeId = '', productId = '' } = useParams()
  const navigate = useNavigate()
  const { add } = useCart()
  const { toast } = useToast()
  const { ids: recentIds, track } = useRecentlyViewed()
  const [qty, setQty] = useState(1)
  const [image, setImage] = useState(0)
  const [tab, setTab] = useState<'description' | 'specs' | 'shipping'>('description')
  const [justAdded, setJustAdded] = useState(false)

  const store = useAsync(() => storeService.get(storeId), [storeId])
  const product = useAsync(() => productService.get(storeId, productId), [storeId, productId])
  const related = useAsync(() => (product.data ? productService.related(product.data) : Promise.resolve([])), [product.data?.id])
  const recentList = recentIds.filter((id) => id !== productId).slice(0, 4)
  const recent = useAsync(() => productService.byIds(recentList), [recentList.join()])

  useDocumentTitle(product.data?.name)

  useEffect(() => {
    setQty(1)
    setImage(0)
    setTab('description')
    track(productId)
  }, [productId, track])

  if (store.error || product.error) {
    return (
      <EmptyState
        icon={PackageX}
        title={t("Product not found")}
        description={t("It may have been removed by the store, or it belongs to a different store.")}
        action={<ButtonLink to={store.data ? `/store/${store.data.slug}/products` : '/stores'} variant="outline">{t("Back to the store")}</ButtonLink>}
        className="py-32"
      />
    )
  }
  if (!store.data) return <LoadingState label={t("Loading product")} />

  const s = store.data
  const p = product.data

  const addToCart = () => {
    if (!p) return
    add(p, qty)
    setJustAdded(true)
    setTimeout(() => setJustAdded(false), 1600)
    toast({ title: t("Added to cart"), description: `${qty} × ${t(p.name)}` })
  }

  const buyNow = () => {
    if (!p) return
    add(p, qty)
    navigate('/checkout')
  }

  return (
    <>
      <StoreHeader store={s} compact />
      <div className="container-page py-8">
        <Breadcrumbs items={[{ label: s.name, to: `/store/${s.slug}` }, ...(p ? [{ label: p.category, to: `/store/${s.slug}/products?category=${encodeURIComponent(p.category)}` }, { label: p.name }] : [])]} />

        {!p ? (
          <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-2">
            <Skeleton className="aspect-square rounded-3xl" />
            <div className="space-y-4 pt-4"><Skeleton className="h-8 w-3/4" /><Skeleton className="h-5 w-1/3" /><Skeleton className="h-10 w-1/4" /><Skeleton className="h-24 w-full" /></div>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
            {/* Gallery */}
            <div className="lg:sticky lg:top-24 lg:self-start">
              <ProductImage key={image} product={p} variant={image} className="aspect-square w-full animate-fade rounded-3xl" />
              <div className="mt-3 grid grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((v) => (
                  <button
                    key={v}
                    onClick={() => setImage(v)}
                    aria-label={t('View image {n}', { n: v + 1 })}
                    aria-pressed={image === v}
                    className={cn('overflow-hidden rounded-2xl ring-2 ring-offset-2 ring-offset-canvas transition', image === v ? 'ring-ink' : 'ring-transparent hover:ring-stone-300')}
                  >
                    <ProductImage product={p} variant={v} className="aspect-square w-full" />
                  </button>
                ))}
              </div>
            </div>

            {/* Info */}
            <div>
              <Link to={`/store/${s.slug}`} className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-ink">
                <StoreLogo store={s} size="sm" className="size-6 rounded-md text-[9px]" /> {t(s.name)}
              </Link>
              <h1 className="mt-3 text-3xl leading-tight font-semibold text-ink sm:text-4xl">{t(p.name)}</h1>
              <div className="mt-3 flex items-center gap-3">
                <Rating value={p.rating} count={p.reviewCount} size="md" showStars />
                <span className="text-stone-300">|</span>
                <span className="text-sm text-muted">{p.sales.toLocaleString()} {t("sold")}</span>
              </div>

              <PriceDisplay price={p.price} compareAtPrice={p.compareAtPrice} size="lg" showDiscount className="mt-6" />
              <p className="mt-1 text-[13px] text-muted">{t("Tax included. Shipping calculated at checkout.")}</p>

              <p className="mt-6 text-[15px] leading-relaxed text-stone-600">{t(p.description)}</p>

              <div className="mt-8 rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-ink">{t("Quantity")}</span>
                  <StockLabel stock={p.stock} className="text-sm" />
                </div>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                  <QuantitySelector value={qty} onChange={setQty} max={Math.max(1, p.stock)} />
                  <Button size="lg" variant="dark" className="flex-1" disabled={p.stock === 0} onClick={addToCart} leftIcon={justAdded ? <Check className="size-4" /> : <ShoppingBag className="size-4" />}>
                    {p.stock === 0 ? t("Out of stock") : justAdded ? t("Added to cart") : t("Add to cart")}
                  </Button>
                </div>
                <Button size="lg" className="mt-3 w-full" disabled={p.stock === 0} onClick={buyNow} leftIcon={<Zap className="size-4" />}>{t("Buy now")}</Button>
              </div>

              <ul className="mt-6 grid gap-3 text-sm text-stone-600 sm:grid-cols-3">
                <li className="flex items-center gap-2"><Truck className="size-4 text-muted" />{t(s.shippingNote)}</li>
                <li className="flex items-center gap-2"><RotateCcw className="size-4 text-muted" />{t("30-day returns")}</li>
                <li className="flex items-center gap-2"><ShieldCheck className="size-4 text-muted" />{t("Secure checkout")}</li>
              </ul>

              <div className="mt-10">
                <UnderlineTabs
                  value={tab}
                  onChange={setTab}
                  items={[{ value: 'description', label: t("Description") }, { value: 'specs', label: t("Specifications") }, { value: 'shipping', label: t("Shipping & returns") }]}
                />
                <div className="pt-6 text-[15px] leading-relaxed text-stone-600">
                  {tab === 'description' && (
                    <p>{t(p.description)} {t('Sold and shipped by {name}, an independent store based in {city}.', { name: s.name, city: t(s.location) })}</p>
                  )}
                  {tab === 'specs' && (
                    <dl className="divide-y divide-line rounded-2xl border border-line">
                      {[...p.specs, { label: t("SKU"), value: p.sku }, { label: t("Category"), value: p.category }].map((sp) => (
                        <div key={t(sp.label)} className="flex justify-between gap-4 px-4 py-3 text-sm">
                          <dt className="text-muted">{t(sp.label)}</dt>
                          <dd className="text-end font-medium text-ink">{sp.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {tab === 'shipping' && (
                    <p>{t('{name} dispatches within 1–2 business days.', { name: s.name })} {t(s.shippingNote)}. {t('Unused items can be returned within 30 days; contact the store at {email}.', { email: s.email })}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {related.data && related.data.length > 0 && (
          <section className="pt-24">
            <SectionHeader title={t('More from {name}', { name: s.name })} />
            <ProductGrid products={related.data} />
          </section>
        )}

        {recent.data && recent.data.length > 0 && (
          <section className="pt-20">
            <SectionHeader title={t("Recently viewed")} description={t("Across every store you visited.")} />
            <ProductGrid products={recent.data} showStore />
          </section>
        )}
      </div>
    </>
  )
}

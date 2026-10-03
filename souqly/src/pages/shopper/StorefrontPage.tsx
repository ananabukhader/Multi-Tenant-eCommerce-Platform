import { Link, useParams } from 'react-router-dom'
import { ArrowRight, PackageSearch, RotateCcw, ShieldCheck, Truck } from 'lucide-react'
import { productService, storeService } from '@/services/api'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatNumber } from '@/lib/utils'
import { StoreHeader } from '@/components/shopper/StoreHeader'
import { ProductGrid } from '@/components/shopper/ProductGrid'
import { SectionHeader } from '@/components/shopper/SectionHeader'
import { ProductImage } from '@/components/shared/ProductImage'
import { Awning } from '@/components/shared/Brand'
import { ButtonLink, EmptyState, ErrorState, LoadingState, ProductGridSkeleton } from '@/components/ui'
import { t } from '@/i18n'

export default function StorefrontPage() {
  const { storeId = '' } = useParams()
  const store = useAsync(() => storeService.get(storeId), [storeId])
  // Multi-tenant: only products where product.storeId === this store
  const products = useAsync(() => productService.list({ storeId, pageSize: 100 }), [storeId])
  useDocumentTitle(store.data?.name)

  if (store.error) {
    return <ErrorState title={t("Store not found")} message="This store may have closed or the link is wrong." className="py-32" />
  }
  if (!store.data) return <LoadingState label={t("Opening store")} />

  const s = store.data
  const all = products.data?.items ?? []
  const featured = all.slice(0, 4)
  const onSale = all.filter((p) => p.compareAtPrice).slice(0, 4)
  const categories = s.productCategories.map((c) => ({ name: c, items: all.filter((p) => p.category === c) })).filter((c) => c.items.length)

  return (
    <>
      <StoreHeader store={s} />

      <div className="container-page">
        {products.error ? (
          <ErrorState message={products.error} onRetry={products.reload} />
        ) : products.loading && !products.data ? (
          <div className="pt-14"><ProductGridSkeleton count={4} /></div>
        ) : all.length === 0 ? (
          <EmptyState icon={PackageSearch} title={t("No products yet")} description={t('{name} is still stocking its shelves. Check back soon.', { name: s.name })} action={<ButtonLink to="/stores" variant="outline">{t("Browse other stores")}</ButtonLink>} />
        ) : (
          <>
            {categories.length > 1 && (
              <section className="pt-12">
                <div className="-mx-4 flex gap-3 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-5">
                  {categories.map((c, i) => (
                    <Link
                      key={t(c.name)}
                      to={`/store/${s.slug}/products?category=${encodeURIComponent(c.name)}`}
                      className="group flex w-44 shrink-0 items-center gap-3 rounded-2xl border border-line bg-surface p-3 transition hover:border-stone-300 hover:shadow-soft sm:w-auto"
                    >
                      <ProductImage product={c.items[0]} variant={i + 1} className="size-14 shrink-0 rounded-xl" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{t(c.name)}</p>
                        <p className="text-xs text-muted">{c.items.length} {c.items.length === 1 ? t("item") : t("items")}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <section className="pt-14">
              <SectionHeader
                title={t("Best sellers")}
                description={t('What {name} customers order most.', { name: s.name })}
                action={<ButtonLink to={`/store/${s.slug}/products`} variant="outline" size="sm" rightIcon={<ArrowRight className="rtl:-scale-x-100 size-3.5" />}>{t('All {n} products', { n: all.length })}</ButtonLink>}
              />
              <ProductGrid products={featured} />
            </section>

            <section className="pt-16">
              <div className="relative overflow-hidden rounded-[28px] text-white" style={{ backgroundColor: s.color }}>
                <Awning color="#ffffff" className="h-4 opacity-20" stripe={18} />
                <div className="grid items-center gap-8 p-8 sm:p-12 md:grid-cols-[1.2fr_1fr]">
                  <div>
                    <h2 className="text-3xl leading-tight font-semibold sm:text-4xl">{onSale.length ? t("Seasonal prices, while stock lasts.") : s.shippingNote}</h2>
                    <p className="mt-3 max-w-md text-[15px] text-white/80">
                      {onSale.length ? `${t('{n} products are marked down this week.', { n: onSale.length })} ${t(s.shippingNote)}.` : t(s.description)}
                    </p>
                    <ButtonLink to={`/store/${s.slug}/products?sort=price-asc`} variant="outline" className="mt-7 border-transparent bg-white text-ink hover:bg-white/90">
                      {t("Shop the offers")}
                    </ButtonLink>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {(onSale.length ? onSale : featured).slice(0, 2).map((p, i) => (
                      <Link key={p.id} to={`/store/${s.slug}/product/${p.id}`} className="overflow-hidden rounded-2xl bg-white/95 p-2 text-ink transition hover:-translate-y-0.5">
                        <ProductImage product={p} variant={i} className="aspect-square rounded-xl" />
                        <p className="truncate px-1.5 pt-2 text-[13px] font-medium">{t(p.name)}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {all.length > 4 && (
              <section className="pt-16">
                <SectionHeader title={t("More from the shelves")} />
                <ProductGrid products={all.slice(4, 8)} />
              </section>
            )}

            <section className="pt-20">
              <div className="grid gap-10 border-t border-line pt-12 md:grid-cols-[1.3fr_1fr]">
                <div>
                  <h2 className="text-2xl font-semibold">{t("About")} {t(s.name)}</h2>
                  <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-stone-600">{t(s.description)}</p>
                  <p className="mt-4 text-sm text-muted">{t("Selling on Souqly since")} {s.since} · {formatNumber(s.followers)} {t("followers")}</p>
                </div>
                <ul className="space-y-4">
                  {[
                    { icon: Truck, label: s.shippingNote },
                    { icon: RotateCcw, label: t("30-day returns on unused items") },
                    { icon: ShieldCheck, label: t("Payments protected by Souqly") },
                  ].map((f) => (
                    <li key={t(f.label)} className="flex items-center gap-3 text-sm text-stone-700">
                      <span className="flex size-9 items-center justify-center rounded-xl" style={{ backgroundColor: s.tint, color: s.color }}><f.icon className="size-4" /></span>
                      {t(f.label)}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </>
        )}
      </div>
    </>
  )
}

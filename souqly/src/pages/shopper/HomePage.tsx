import { Link } from 'react-router-dom'
import { ArrowRight, Boxes, ShieldCheck, ShoppingBag } from 'lucide-react'
import { productService, storeService } from '@/services/api'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { allStoreCategories, storeCategoryMeta } from '@/lib/categories'
import type { Store } from '@/types'
import { Awning, StoreLogo } from '@/components/shared/Brand'
import { ProductImage, StoreCover } from '@/components/shared/ProductImage'
import { SearchBar } from '@/components/shared/SearchBar'
import { ProductGrid } from '@/components/shopper/ProductGrid'
import { StoreCard } from '@/components/shopper/StoreCard'
import { SectionHeader } from '@/components/shopper/SectionHeader'
import { ButtonLink, ErrorState, ProductGridSkeleton, Skeleton } from '@/components/ui'
import { t } from '@/i18n'

const popularSearches = ['wireless headphones', 'linen', 'coffee beans', 'notebook', 'trail shoes']

function Shopfront({ store, index }: { store: Store; index: number }) {
  const items = productService.categories(store.id).length
  const sample = storeService.productCount(store.id)
  const preview = { icon: ['headphones', 'bed', 'tent', 'droplet', 'notebook', 'bean'][index] ?? 'package', tone: '#ffffff', accent: store.color, name: store.name }
  return (
    <Link
      to={`/store/${store.slug}`}
      className="group block animate-pop overflow-hidden rounded-2xl bg-surface shadow-soft ring-1 ring-black/[0.04] transition duration-300 hover:-translate-y-1 hover:shadow-lift"
      style={{ animationDelay: `${120 + index * 70}ms` }}
    >
      <Awning color={store.color} className="h-5" stripe={13} />
      <div className="p-3.5" style={{ backgroundColor: store.tint }}>
        <div className="relative aspect-[5/3] overflow-hidden rounded-xl">
          <StoreCover src={store.coverImage} color={store.color} overlay={false} className="transition duration-500 group-hover:scale-105" />
          {!store.coverImage && <ProductImage product={preview} variant={index} className="absolute inset-0" />}
        </div>
      </div>
      <div className="flex items-center gap-2.5 px-3.5 py-3">
        <StoreLogo store={store} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{t(store.name)}</p>
          <p className="truncate text-[11px] text-muted">{t('{n} products', { n: sample })} · {t('{n} aisles', { n: items })}</p>
        </div>
      </div>
    </Link>
  )
}

export default function HomePage() {
  useDocumentTitle()
  const stores = useAsync(() => storeService.list(), [])
  const popular = useAsync(() => productService.popular(8), [])
  const featured = stores.data?.filter((s) => s.featured).slice(0, 4) ?? []
  const street = stores.data?.filter((s) => s.featured).concat(stores.data.filter((s) => !s.featured)).slice(0, 6) ?? []

  return (
    <>
      {/* Hero: the market street */}
      <section className="relative overflow-hidden border-b border-line bg-surface">
        <div className="absolute inset-0 opacity-60" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #e8e6e3 1px, transparent 0)', backgroundSize: '24px 24px' }} />
        <div className="container-page relative grid items-center gap-12 py-14 lg:grid-cols-[1fr_1.1fr] lg:py-20">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[13px] text-muted shadow-soft">
              <span className="size-1.5 rounded-full bg-emerald-500" /> {t("8 independent stores open today")}
            </span>
            <h1 className="mt-6 text-[44px] leading-[1.02] font-semibold tracking-[-0.03em] text-ink sm:text-6xl lg:text-[68px]">
              {t("Independent shops, one checkout.")}
            </h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">
              {t("Souqly brings together small stores that each run their own catalogue. Browse them all, fill one cart, pay once.")}
            </p>
            <SearchBar size="lg" className="mt-8" placeholder={t("Try “wireless headphones”")} />
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
              <span className="text-muted">{t("Popular:")}</span>
              {popularSearches.map((s) => (
                <Link key={s} to={`/search?q=${encodeURIComponent(t(s))}`} className="rounded-full border border-line bg-surface px-3 py-1 text-stone-700 transition hover:border-stone-300 hover:text-ink">
                  {t(s)}
                </Link>
              ))}
            </div>
          </div>

          <div className="relative">
            {stores.loading && !stores.data ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] rounded-2xl" />)}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {street.map((s, i) => (
                  <div key={s.id} className={i % 3 === 1 ? 'sm:translate-y-8' : ''}>
                    <Shopfront store={s} index={i} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="container-page pt-16">
        <SectionHeader title={t("Shop by category")} description={t("Every category is a street of independent stores.")} />
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 lg:grid-cols-8">
          {allStoreCategories.map((c) => {
            const { icon: Icon, blurb } = storeCategoryMeta[c]
            return (
              <Link
                key={c}
                to={`/stores?category=${encodeURIComponent(c)}`}
                className="group flex w-40 shrink-0 snap-start flex-col rounded-2xl border border-line bg-surface p-4 transition hover:border-stone-300 hover:shadow-soft sm:w-auto"
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-stone-100 text-stone-700 transition group-hover:bg-brand-700 group-hover:text-white">
                  <Icon className="size-5" strokeWidth={1.75} />
                </span>
                <span className="mt-4 text-sm font-semibold text-ink">{t(c)}</span>
                <span className="mt-0.5 text-xs text-muted">{t(blurb)}</span>
              </Link>
            )
          })}
        </div>
      </section>

      {/* Featured stores */}
      <section className="container-page pt-20">
        <SectionHeader
          title={t("Featured stores")}
          description={t("Picked for great reviews and fast dispatch this month.")}
          action={<ButtonLink to="/stores" variant="outline" size="sm" rightIcon={<ArrowRight className="rtl:-scale-x-100 size-3.5" />}>{t("All stores")}</ButtonLink>}
        />
        {stores.error ? (
          <ErrorState message={stores.error} onRetry={stores.reload} />
        ) : stores.loading && !stores.data ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-3xl" />)}</div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{featured.map((s) => <StoreCard key={s.id} store={s} />)}</div>
        )}
      </section>

      {/* Popular products */}
      <section className="container-page pt-20">
        <SectionHeader title={t("Popular right now")} description={t("Best sellers from across the marketplace, two per store.")} />
        {popular.error ? (
          <ErrorState message={popular.error} onRetry={popular.reload} />
        ) : popular.loading && !popular.data ? (
          <ProductGridSkeleton />
        ) : (
          <ProductGrid products={popular.data ?? []} showStore />
        )}
      </section>

      {/* Value proposition */}
      <section className="container-page pt-24">
        <div className="grid overflow-hidden rounded-[28px] bg-brand-950 text-white lg:grid-cols-[1.1fr_1fr]">
          <div className="p-8 sm:p-12">
            <h2 className="text-3xl leading-tight font-semibold sm:text-4xl">{t("Run your shop. We run the marketplace.")}</h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-brand-200">
              {t("Open a store in minutes and get your own storefront, product catalogue, order inbox and sales analytics — kept private from every other seller.")}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/merchant/register" variant="outline" className="border-transparent bg-white text-brand-950 hover:bg-brand-50">{t("Open a store")}</ButtonLink>
              <ButtonLink to="/merchant/login" variant="ghost" className="text-white hover:bg-white/10">{t("Merchant sign in")}</ButtonLink>
            </div>
          </div>
          <ul className="grid gap-px bg-white/10 sm:grid-cols-3 lg:grid-cols-1">
            {[
              { icon: ShoppingBag, title: t("One cart across stores"), body: t("Shoppers check out once; each store receives only its own order.") },
              { icon: ShieldCheck, title: t("Private by design"), body: t("Every store is a separate tenant. Sales and customers never leak between sellers.") },
              { icon: Boxes, title: t("Tools that grow with you"), body: t("Products, inventory alerts, order tracking and analytics from day one.") },
            ].map((f) => (
              <li key={t(f.title)} className="flex gap-4 bg-brand-950 p-6 sm:p-8">
                <f.icon className="mt-0.5 size-5 shrink-0 text-brand-300" />
                <div>
                  <p className="font-semibold">{t(f.title)}</p>
                  <p className="mt-1 text-sm leading-relaxed text-brand-200">{t(f.body)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  )
}

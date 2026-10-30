import { Link } from 'react-router-dom';
import { ArrowRight, Boxes, ShieldCheck, ShoppingBag } from 'lucide-react';
import { listAllStores, listCategories, listProducts } from '../catalogApi.js';
import { useAsync, useDocumentTitle, errorMessage } from '../ui/hooks.js';
import { metaFor, storeLook } from '../ui/media.js';
import { t } from '../ui/i18n.js';
import { formatNumber } from '../ui/utils.js';
import { Awning, StoreLogo } from '../ui/Brand.jsx';
import { StoreCover } from '../ui/ProductImage.jsx';
import { ProductGrid } from '../ui/ProductCard.jsx';
import { StoreCard } from '../ui/StoreCard.jsx';
import { SectionHeader } from '../ui/bits.jsx';
import { ButtonLink, ErrorState, ProductGridSkeleton, Skeleton } from '../ui/ui.jsx';
import { SearchBar } from '../../search/SearchBar.jsx';

const popularSearches = ['leather', 'boots', 'cotton', 'steel', 'wooden'];

function Shopfront({ store, index }) {
  const look = storeLook(store);
  return (
    <Link
      to={`/stores/${store.slug}`}
      className="group block animate-pop overflow-hidden rounded-2xl bg-surface shadow-soft ring-1 ring-black/[0.04] transition duration-300 hover:-translate-y-1 hover:shadow-lift"
      style={{ animationDelay: `${120 + index * 70}ms` }}
    >
      <Awning color={look.color} className="h-5" stripe={13} />
      <div className="p-3.5" style={{ backgroundColor: look.tint }}>
        <div className="relative aspect-[5/3] overflow-hidden rounded-xl">
          <StoreCover src={look.cover} color={look.color} overlay={false} className="transition duration-500 group-hover:scale-105" />
        </div>
      </div>
      <div className="flex items-center gap-2.5 px-3.5 py-3">
        <StoreLogo store={store} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{store.name}</p>
          <p className="truncate text-[11px] text-muted">{t('Independent store')}</p>
        </div>
      </div>
    </Link>
  );
}

/** One product from each of eight categories, so the home page shows the range of the marketplace. */
async function picksAcrossCategories(categories) {
  const pages = await Promise.all(categories.slice(0, 8).map((c) => listProducts({ category: c.name, limit: 1 })));
  return pages.flatMap((p) => p.items);
}

export default function HomePage() {
  useDocumentTitle();
  const stores = useAsync(() => listAllStores(), []);
  const categories = useAsync(() => listCategories(), []);
  const picks = useAsync(() => (categories.data ? picksAcrossCategories(categories.data) : new Promise(() => {})), [categories.data]);
  const street = stores.data?.slice(0, 6) ?? [];
  const featured = stores.data?.slice(6, 10) ?? [];
  const productTotal = categories.data?.reduce((sum, c) => sum + c.productCount, 0);

  return (
    <>
      {/* Hero: the market street */}
      <section className="sq-bleed relative overflow-hidden border-y border-line bg-surface">
        <div className="absolute inset-0 opacity-60" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #e8e6e3 1px, transparent 0)', backgroundSize: '24px 24px' }} />
        <div className="sq-bleed-inner relative grid items-center gap-12 py-14 lg:grid-cols-[1fr_1.1fr] lg:py-20">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[13px] text-muted shadow-soft">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              {stores.data ? t('{n} independent stores open today', { n: formatNumber(stores.data.length) }) : t('Independent stores open today')}
            </span>
            <h1 className="mt-6 text-[44px] leading-[1.02] font-semibold tracking-[-0.03em] text-ink sm:text-6xl lg:text-[64px]">
              {t('Independent shops, one checkout.')}
            </h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">
              {t('Souqly brings together small stores that each run their own catalogue. Browse them all, fill one cart, pay once.')}
            </p>
            <SearchBar size="lg" className="mt-8" placeholder={t('Try “leather boots”')} />
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
              <span className="text-muted">{t('Popular:')}</span>
              {popularSearches.map((s) => (
                <Link key={s} to={`/search?q=${encodeURIComponent(s)}`} className="rounded-full border border-line bg-surface px-3 py-1 text-stone-700 transition hover:border-stone-300 hover:text-ink">
                  {s}
                </Link>
              ))}
            </div>
          </div>

          <div className="relative">
            {!stores.data ? (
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
        <SectionHeader
          title={t('Shop by category')}
          description={productTotal ? t('{n} products across every store.', { n: formatNumber(productTotal) }) : t('Every category is a street of independent stores.')}
          action={<ButtonLink to="/products" variant="outline" size="sm" rightIcon={<ArrowRight className="size-3.5 rtl:-scale-x-100" />}>{t('All products')}</ButtonLink>}
        />
        {categories.error ? (
          <ErrorState message={errorMessage(categories.error)} onRetry={categories.reload} />
        ) : (
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 lg:grid-cols-6">
            {(categories.data ?? Array.from({ length: 12 }, () => null)).map((c, i) => {
              if (!c) return <Skeleton key={i} className="h-36 w-40 shrink-0 rounded-2xl sm:w-auto" />;
              const { icon: Icon, blurb } = metaFor(c.name);
              return (
                <Link
                  key={c.name}
                  to={`/products?category=${encodeURIComponent(c.name)}`}
                  className="group flex w-40 shrink-0 snap-start flex-col rounded-2xl border border-line bg-surface p-4 transition hover:border-stone-300 hover:shadow-soft sm:w-auto"
                >
                  <span className="flex size-10 items-center justify-center rounded-xl bg-stone-100 text-stone-700 transition group-hover:bg-brand-700 group-hover:text-white">
                    <Icon className="size-5" strokeWidth={1.75} />
                  </span>
                  <span className="mt-4 text-sm font-semibold text-ink">{t(c.name)}</span>
                  <span className="mt-0.5 text-xs text-muted">{t(blurb)}</span>
                  <span className="mt-2 text-xs text-stone-400 tabular-nums">{t('{n} products', { n: formatNumber(c.productCount) })}</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Stores */}
      <section className="container-page pt-20">
        <SectionHeader
          title={t('Featured stores')}
          description={t('A few of the independent sellers on Souqly.')}
          action={<ButtonLink to="/stores" variant="outline" size="sm" rightIcon={<ArrowRight className="size-3.5 rtl:-scale-x-100" />}>{t('All stores')}</ButtonLink>}
        />
        {stores.error ? (
          <ErrorState message={errorMessage(stores.error)} onRetry={stores.reload} />
        ) : !stores.data ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-3xl" />)}</div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{featured.map((s) => <StoreCard key={s.id} store={s} />)}</div>
        )}
      </section>

      {/* Picks */}
      <section className="container-page pt-20">
        <SectionHeader title={t('Picks from across the marketplace')} description={t('One product from each of eight categories.')} />
        {picks.error ? (
          <ErrorState message={errorMessage(picks.error)} onRetry={picks.reload} />
        ) : !picks.data ? (
          <ProductGridSkeleton />
        ) : (
          <ProductGrid products={picks.data} showStore />
        )}
      </section>

      {/* Value proposition */}
      <section className="container-page pt-24">
        <div className="grid overflow-hidden rounded-[28px] bg-brand-950 text-white lg:grid-cols-[1.1fr_1fr]">
          <div className="p-8 sm:p-12">
            <h2 className="text-3xl leading-tight font-semibold sm:text-4xl">{t('Run your shop. We run the marketplace.')}</h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-brand-200">
              {t('Every store gets its own storefront, product catalogue and order inbox — kept private from every other seller.')}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/register" variant="outline" className="border-transparent bg-white text-brand-950 hover:bg-brand-50">{t('Create an account')}</ButtonLink>
              <ButtonLink to="/login" variant="ghost" className="text-white hover:bg-white/10">{t('Sign in')}</ButtonLink>
            </div>
          </div>
          <ul className="grid gap-px bg-white/10 sm:grid-cols-3 lg:grid-cols-1">
            {[
              { icon: ShoppingBag, title: t('One cart across stores'), body: t('Shoppers fill one cart; each store receives only its own order.') },
              { icon: ShieldCheck, title: t('Private by design'), body: t('Every store is a separate tenant. Sales and customers never leak between sellers.') },
              { icon: Boxes, title: t('Fast search'), body: t('Search every store at once, with typo-tolerant matching.') },
            ].map((f) => (
              <li key={f.title} className="flex gap-4 bg-brand-950 p-6 sm:p-8">
                <f.icon className="mt-0.5 size-5 shrink-0 text-brand-300" />
                <div>
                  <p className="font-semibold">{f.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-brand-200">{f.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

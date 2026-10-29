import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Coins, PackageSearch, ShieldCheck, Store as StoreIcon } from 'lucide-react';
import { getStore, listProducts } from '../catalogApi.js';
import { useAsync, useDocumentTitle, errorMessage } from '../ui/hooks.js';
import { storeLook } from '../ui/media.js';
import { t, tn } from '../ui/i18n.js';
import { StoreHeader } from '../ui/StoreHeader.jsx';
import { ProductGrid } from '../ui/ProductCard.jsx';
import { SectionHeader } from '../ui/bits.jsx';
import { ProductImage } from '../ui/ProductImage.jsx';
import { Awning } from '../ui/Brand.jsx';
import { ButtonLink, EmptyState, ErrorState, LoadingState, ProductGridSkeleton } from '../ui/ui.jsx';

/** Aisles of a store, taken from the products on its first page. */
export const aislesOf = (products) => [...new Set(products.map((p) => p.category))];

export default function StorefrontPage() {
  const { slug = '' } = useParams();
  const store = useAsync(() => getStore(slug), [slug]);
  const products = useAsync(() => (store.data ? listProducts({ storeId: store.data.id, limit: 100 }) : new Promise(() => {})), [store.data?.id]);
  useDocumentTitle(store.data?.name);

  if (store.error) {
    return (
      <EmptyState
        icon={StoreIcon}
        title={t('Store not found')}
        description={errorMessage(store.error)}
        action={<ButtonLink to="/stores" variant="outline">{t('Browse other stores')}</ButtonLink>}
        className="py-32"
      />
    );
  }
  if (!store.data) return <LoadingState label={t('Opening store')} />;

  const s = store.data;
  const look = storeLook(s);
  const all = products.data?.items ?? [];
  const more = !!products.data?.nextCursor;
  const featured = all.slice(0, 4);
  const aisles = aislesOf(all).map((name) => ({ name, items: all.filter((p) => p.category === name) }));

  return (
    <>
      <StoreHeader store={s} categories={aisles.map((a) => a.name)} />

      <div className="container-page">
        {products.error ? (
          <ErrorState message={errorMessage(products.error)} onRetry={products.reload} />
        ) : !products.data ? (
          <div className="pt-14"><ProductGridSkeleton count={4} /></div>
        ) : all.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title={t('No products yet')}
            description={t('{name} is still stocking its shelves. Check back soon.', { name: s.name })}
            action={<ButtonLink to="/stores" variant="outline">{t('Browse other stores')}</ButtonLink>}
          />
        ) : (
          <>
            {aisles.length > 1 && (
              <section className="pt-12">
                <div className="-mx-4 flex gap-3 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-4">
                  {aisles.map((c, i) => (
                    <Link
                      key={c.name}
                      to={`/stores/${s.slug}/products?category=${encodeURIComponent(c.name)}`}
                      className="group flex w-44 shrink-0 items-center gap-3 rounded-2xl border border-line bg-surface p-3 transition hover:border-stone-300 hover:shadow-soft sm:w-auto"
                    >
                      <ProductImage product={c.items[0]} variant={i + 1} className="size-14 shrink-0 rounded-xl" width={200} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{t(c.name)}</p>
                        <p className="text-xs text-muted">{more ? t('Browse') : tn(c.items.length, '{n} item', '{n} items')}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <section className="pt-14">
              <SectionHeader
                title={t('New on the shelves')}
                description={t('The latest products from {name}.', { name: s.name })}
                action={<ButtonLink to={`/stores/${s.slug}/products`} variant="outline" size="sm" rightIcon={<ArrowRight className="size-3.5 rtl:-scale-x-100" />}>{t('All products')}</ButtonLink>}
              />
              <ProductGrid products={featured} />
            </section>

            <section className="pt-16">
              <div className="relative overflow-hidden rounded-[28px] text-white" style={{ backgroundColor: look.color }}>
                <Awning color="#ffffff" className="h-4 opacity-20" stripe={18} />
                <div className="grid items-center gap-8 p-8 sm:p-12 md:grid-cols-[1.2fr_1fr]">
                  <div>
                    <h2 className="text-3xl leading-tight font-semibold sm:text-4xl">{t('Looking for something specific?')}</h2>
                    <p className="mt-3 max-w-md text-[15px] text-white/80">{t('Every product of {name}, aisle by aisle.', { name: s.name })}</p>
                    <ButtonLink to={`/stores/${s.slug}/products`} variant="outline" className="mt-7 border-transparent bg-white text-ink hover:bg-white/90">
                      {t('Browse the catalogue')}
                    </ButtonLink>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {all.slice(4, 6).map((p, i) => (
                      <Link key={p.id} to={`/products/${p.id}`} className="overflow-hidden rounded-2xl bg-white/95 p-2 text-ink transition hover:-translate-y-0.5">
                        <ProductImage product={p} variant={i} className="aspect-square rounded-xl" width={400} />
                        <p className="truncate px-1.5 pt-2 text-[13px] font-medium">{p.title}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {all.length > 6 && (
              <section className="pt-16">
                <SectionHeader title={t('More from the shelves')} />
                <ProductGrid products={all.slice(6, 14)} />
              </section>
            )}

            <section className="pt-20">
              <div className="grid gap-10 border-t border-line pt-12 md:grid-cols-[1.3fr_1fr]">
                <div>
                  <h2 className="text-2xl font-semibold">{t('About {name}', { name: s.name })}</h2>
                  <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-stone-600">{s.description || t('An independent store on Souqly with its own catalogue and prices.')}</p>
                </div>
                <ul className="space-y-4">
                  {[
                    { icon: Coins, label: t('Prices in {c}', { c: s.currency }) },
                    { icon: StoreIcon, label: t('Ships its own orders') },
                    { icon: ShieldCheck, label: t('Payments protected by Souqly') },
                  ].map((f) => (
                    <li key={f.label} className="flex items-center gap-3 text-sm text-stone-700">
                      <span className="flex size-9 items-center justify-center rounded-xl" style={{ backgroundColor: look.tint, color: look.color }}><f.icon className="size-4" /></span>
                      {f.label}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </>
        )}
      </div>
    </>
  );
}

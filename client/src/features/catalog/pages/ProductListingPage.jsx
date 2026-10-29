import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PackageSearch, Search, SlidersHorizontal } from 'lucide-react';
import { getStore, listCategories, listProducts } from '../catalogApi.js';
import { useAsync, useCursorList, useDocumentTitle, errorMessage } from '../ui/hooks.js';
import { cn, formatNumber } from '../ui/utils.js';
import { t } from '../ui/i18n.js';
import { StoreHeader } from '../ui/StoreHeader.jsx';
import { ProductGrid } from '../ui/ProductCard.jsx';
import { Breadcrumbs } from '../ui/bits.jsx';
import { FilterGroup, FilterOption, FilterSheet } from '../ui/Filters.jsx';
import { Button, EmptyState, ErrorState, Input, LoadMore, LoadingState, ProductGridSkeleton } from '../ui/ui.jsx';
import { aislesOf } from './StorefrontPage.jsx';

const PAGE_SIZE = 24;

/** All products (/products) or one store's products (/stores/:slug/products), filtered by category. */
export default function ProductListingPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [q, setQ] = useState('');
  const category = params.get('category') ?? '';

  const store = useAsync(() => (slug ? getStore(slug) : Promise.resolve(null)), [slug]);
  const storeId = store.data?.id;
  const ready = !slug || !!storeId;

  // Category options: the 12 marketplace categories with counts, or the aisles found in this store.
  const options = useAsync(
    () => (slug ? (storeId ? listProducts({ storeId, limit: 100 }).then((r) => aislesOf(r.items).sort().map((name) => ({ name }))) : new Promise(() => {})) : listCategories()),
    [slug, storeId],
  );

  const list = useCursorList(
    (cursor) => (ready ? listProducts({ category: category || undefined, storeId, limit: PAGE_SIZE, cursor }) : new Promise(() => {})),
    [ready, storeId, category],
  );

  const title = category ? t(category) : t('All products');
  useDocumentTitle(store.data ? `${title} — ${store.data.name}` : title);

  const setCategory = (value) => {
    const next = new URLSearchParams(params);
    if (value) next.set('category', value);
    else next.delete('category');
    setParams(next, { replace: true });
    setFiltersOpen(false);
  };

  const submitSearch = (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    const extra = [category && `category=${encodeURIComponent(category)}`, storeId && `storeId=${storeId}`].filter(Boolean).join('&');
    navigate(`/search?q=${encodeURIComponent(q.trim())}${extra ? `&${extra}` : ''}`);
  };

  if (store.error) return <ErrorState title={t('Store not found')} message={errorMessage(store.error)} className="py-32" />;
  if (slug && !store.data) return <LoadingState label={t('Opening store')} />;
  const s = store.data;

  const filters = (
    <FilterGroup title={t('Category')}>
      <FilterOption active={!category} onClick={() => setCategory('')} label={t('All categories')} />
      {(options.data ?? []).map((c) => (
        <FilterOption key={c.name} active={category === c.name} onClick={() => setCategory(c.name)} label={t(c.name)} count={c.productCount != null ? formatNumber(c.productCount) : undefined} />
      ))}
    </FilterGroup>
  );

  return (
    <>
      {s && <StoreHeader store={s} categories={(options.data ?? []).map((c) => c.name)} compact />}
      <div className="container-page py-8">
        <Breadcrumbs
          items={
            s
              ? [{ label: t('Stores'), to: '/stores' }, { label: s.name, to: `/stores/${s.slug}` }, { label: title }]
              : [{ label: t('Souqly'), to: '/' }, { label: t('All products'), to: category ? '/products' : undefined }, ...(category ? [{ label: title }] : [])]
          }
        />
        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
            <p className="mt-1.5 text-sm text-muted">{s ? t('Products from {store}', { store: s.name }) : t('From every store on Souqly')}</p>
          </div>
          <div className="flex gap-2">
            <form onSubmit={submitSearch} role="search" className="flex-1 sm:w-64">
              <Input leftIcon={<Search />} placeholder={s ? t('Search this store') : t('Search products')} value={q} onChange={(e) => setQ(e.target.value)} className="h-10" aria-label={t('Search')} maxLength={100} />
            </form>
            <Button variant="outline" className="lg:hidden" leftIcon={<SlidersHorizontal className="size-4" />} onClick={() => setFiltersOpen(true)}>
              {t('Filters')}{category ? ' (1)' : ''}
            </Button>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[220px_1fr]">
          <aside className="hidden lg:block">{filters}</aside>
          <div className="min-w-0">
            {list.error && !list.items.length ? (
              <ErrorState message={errorMessage(list.error)} onRetry={list.reload} />
            ) : list.loading && !list.loaded ? (
              <ProductGridSkeleton count={6} className="lg:grid-cols-3" />
            ) : list.items.length === 0 ? (
              <EmptyState
                icon={PackageSearch}
                title={t('No products found')}
                description={t('Try another category or clear the filter.')}
                action={<Button variant="outline" onClick={() => setCategory('')}>{t('Clear filters')}</Button>}
              />
            ) : (
              <div className={cn('transition-opacity', list.loading && 'opacity-60')}>
                <ProductGrid products={list.items} columns={3} showStore={!s} />
                <LoadMore className="mt-12 border-t border-line pt-6" hasMore={list.hasMore} loading={list.loadingMore} onClick={list.loadMore} shown={list.items.length} />
              </div>
            )}
          </div>
        </div>
      </div>

      <FilterSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title={t('Filters')}>
        {filters}
      </FilterSheet>
    </>
  );
}

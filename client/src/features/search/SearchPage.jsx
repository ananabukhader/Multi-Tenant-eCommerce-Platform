import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SearchX, SlidersHorizontal, Sparkles } from 'lucide-react';
import { listAllStores, listCategories } from '../catalog/catalogApi.js';
import { useAsync, useDocumentTitle, errorMessage } from '../catalog/ui/hooks.js';
import { cn, formatNumber } from '../catalog/ui/utils.js';
import { t } from '../catalog/ui/i18n.js';
import { ProductGrid } from '../catalog/ui/ProductCard.jsx';
import { FilterGroup, FilterOption, FilterSheet } from '../catalog/ui/Filters.jsx';
import { Badge, Button, EmptyState, ErrorState, Pagination, ProductGridSkeleton } from '../catalog/ui/ui.jsx';
import { SearchBar } from './SearchBar.jsx';
import { searchProducts } from './searchApi.js';

const PAGE_SIZE = 24;
const suggestions = ['leather boots', 'cotton', 'steel', 'wooden', 'granite', 'bootz'];

// Prices are compared as stored, in each store's own currency (see the API contract).
const pricePresets = [
  { label: 'Any price', min: '', max: '' },
  { label: 'Under 25', min: '', max: '25' },
  { label: '25 – 75', min: '25', max: '75' },
  { label: '75 – 200', min: '75', max: '200' },
  { label: '200 and up', min: '200', max: '' },
];

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const q = (params.get('q') ?? '').trim();
  const category = params.get('category') ?? '';
  const storeId = params.get('storeId') ?? '';
  const min = params.get('minPrice') ?? '';
  const max = params.get('maxPrice') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  useDocumentTitle(q ? `“${q}”` : t('Search'));

  const categories = useAsync(() => listCategories(), []);
  const stores = useAsync(() => (storeId ? listAllStores() : Promise.resolve([])), [storeId]);
  const storeName = stores.data?.find((s) => String(s.id) === storeId)?.name;

  const result = useAsync(
    () => (q ? searchProducts({ q, category: category || undefined, storeId: storeId || undefined, minPrice: min || undefined, maxPrice: max || undefined, page, size: PAGE_SIZE }) : Promise.resolve(null)),
    [q, category, storeId, min, max, page],
  );
  const data = result.data;

  const set = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };
  const clearFilters = () => setParams({ q }, { replace: true });
  const hasFilters = !!(category || storeId || min || max);
  const totalPages = data ? Math.min(Math.ceil(data.total / PAGE_SIZE), Math.floor(10000 / PAGE_SIZE)) : 0;

  const filters = (
    <div>
      <FilterGroup title={t('Category')}>
        <FilterOption active={!category} onClick={() => set({ category: '' })} label={t('All categories')} />
        {(categories.data ?? []).map((c) => <FilterOption key={c.name} active={category === c.name} onClick={() => set({ category: c.name })} label={t(c.name)} />)}
      </FilterGroup>
      <FilterGroup title={t('Price')}>
        {pricePresets.map((p) => <FilterOption key={p.label} active={min === p.min && max === p.max} onClick={() => set({ minPrice: p.min, maxPrice: p.max })} label={t(p.label)} />)}
      </FilterGroup>
    </div>
  );

  return (
    <div className="container-page py-6 sm:py-10">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="sr-only">{t('Search')}</h1>
        <SearchBar size="lg" initialQuery={q} autoFocus={!q} placeholder={t('Search every store on Souqly')} extraParams={storeId ? `&storeId=${storeId}` : ''} />
      </div>

      {!q ? (
        <div className="mx-auto mt-16 max-w-xl text-center">
          <p className="text-sm font-medium text-ink">{t('Try searching for')}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {suggestions.map((s) => (
              <Link key={s} to={`/search?q=${encodeURIComponent(s)}`} className="rounded-full border border-line bg-surface px-4 py-2 text-sm text-stone-700 transition hover:border-stone-300 hover:text-ink">{s}</Link>
            ))}
          </div>
        </div>
      ) : result.error ? (
        <ErrorState message={errorMessage(result.error)} onRetry={result.reload} />
      ) : (
        <>
          <div className="mt-10 flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm text-muted">{t('Results for')}</p>
              <h2 className="mt-1 text-3xl font-semibold">“{q}”</h2>
              <p className="mt-2 text-sm text-muted">{data ? t('{n} products', { n: formatNumber(data.total) }) : t('Searching…')}</p>
            </div>
            <Button variant="outline" size="sm" className="w-fit lg:hidden" leftIcon={<SlidersHorizontal className="size-3.5" />} onClick={() => setFiltersOpen(true)}>{t('Filters')}</Button>
          </div>

          {hasFilters && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {category && <Badge tone="brand">{t(category)}</Badge>}
              {storeId && <Badge tone="brand">{storeName ?? t('Store #{id}', { id: storeId })}</Badge>}
              {(min || max) && <Badge tone="brand">{min || '0'} – {max || t('any')}</Badge>}
              <button onClick={clearFilters} className="text-[13px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline">{t('Clear all')}</button>
            </div>
          )}

          <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[220px_1fr]">
            <aside className="hidden lg:block">{filters}</aside>
            <div className={cn('min-w-0 transition-opacity', result.loading && data && 'opacity-60')}>
              {!data ? (
                <ProductGridSkeleton count={6} className="lg:grid-cols-3" />
              ) : data.items.length === 0 ? (
                <EmptyState
                  icon={SearchX}
                  title={t('No results for “{q}”', { q })}
                  description={t('Check the spelling, use fewer words, or remove a filter.')}
                  action={
                    <div className="flex flex-col items-center gap-4">
                      {data.suggestions?.length > 0 && (
                        <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-ink">
                          <Sparkles className="size-4 text-brand-700" />
                          {t('Did you mean')}
                          {data.suggestions.map((s) => (
                            <Link key={s} to={`/search?q=${encodeURIComponent(s)}`} className="font-semibold text-brand-700 hover:underline">{s}</Link>
                          ))}
                        </p>
                      )}
                      {hasFilters ? (
                        <Button variant="outline" onClick={clearFilters}>{t('Clear filters')}</Button>
                      ) : (
                        <Link to="/products" className="text-sm font-medium text-brand-700 hover:underline">{t('Browse all products')}</Link>
                      )}
                    </div>
                  }
                />
              ) : (
                <>
                  <ProductGrid products={data.items} showStore columns={3} />
                  <Pagination
                    className="mt-12 border-t border-line pt-6"
                    page={page}
                    totalPages={totalPages}
                    total={Math.min(data.total, totalPages * PAGE_SIZE)}
                    pageSize={PAGE_SIZE}
                    onChange={(p) => {
                      set({ page: String(p) });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                </>
              )}
            </div>
          </div>
        </>
      )}

      <FilterSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t('Filters')}
        footer={<Button className="mt-4 w-full" onClick={() => setFiltersOpen(false)}>{t('Show {n} results', { n: formatNumber(data?.total ?? 0) })}</Button>}
      >
        {filters}
      </FilterSheet>
    </div>
  );
}

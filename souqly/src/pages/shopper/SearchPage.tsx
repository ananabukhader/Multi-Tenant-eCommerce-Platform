import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SearchX, SlidersHorizontal, X } from 'lucide-react'
import type { SortOption } from '@/types'
import { searchService } from '@/services/api'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/utils'
import { SearchBar } from '@/components/shared/SearchBar'
import { StoreLogo } from '@/components/shared/Brand'
import { ProductGrid } from '@/components/shopper/ProductGrid'
import { FilterGroup, FilterOption, pricePresets, sortOptions } from '@/components/shopper/Filters'
import { Badge, Button, EmptyState, ErrorState, ProductGridSkeleton, Segmented, Select } from '@/components/ui'
import { t } from '@/i18n'

const suggestions = ['wireless headphones', 'linen', 'espresso', 'running shoes', 'serum', 'wooden toys']

type View = 'all' | 'products' | 'stores'

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? 'all'
  const store = params.get('store') ?? 'all'
  const min = params.get('min') ?? ''
  const max = params.get('max') ?? ''
  const inStock = params.get('inStock') === '1'
  const sort = (params.get('sort') ?? 'relevance') as SortOption | 'relevance'
  const view = (params.get('view') ?? 'all') as View
  useDocumentTitle(q ? `“${q}”` : t('Search'))

  const { data, loading, error, reload } = useAsync(
    () => searchService.query({ q, category, storeId: store, minPrice: min ? Number(min) : undefined, maxPrice: max ? Number(max) : undefined, inStockOnly: inStock, sort }),
    [q, category, store, min, max, inStock, sort],
  )

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v && v !== 'all' ? next.set(k, v) : next.delete(k)))
    setParams(next, { replace: true })
  }
  const clearFilters = () => setParams(q ? { q } : {}, { replace: true })
  const hasFilters = category !== 'all' || store !== 'all' || !!min || !!max || inStock

  const filters = data && (
    <div>
      <FilterGroup title={t("Category")}>
        <FilterOption active={category === 'all'} onClick={() => set({ category: 'all' })} label={t("All categories")} />
        {data.facets.categories.map((c) => <FilterOption key={t(c.name)} active={category === c.name} onClick={() => set({ category: c.name })} label={t(c.name)} count={c.count} />)}
      </FilterGroup>
      <FilterGroup title={t("Store")}>
        <FilterOption active={store === 'all'} onClick={() => set({ store: 'all' })} label={t("All stores")} />
        {data.facets.stores.map((s) => <FilterOption key={s.id} active={store === s.id} onClick={() => set({ store: s.id })} label={t(s.name)} count={s.count} />)}
      </FilterGroup>
      <FilterGroup title={t("Price")}>
        {pricePresets.map((p) => <FilterOption key={t(p.label)} active={min === p.min && max === p.max} onClick={() => set({ min: p.min, max: p.max })} label={t(p.label)} />)}
      </FilterGroup>
      <FilterGroup title={t("Availability")}>
        <FilterOption active={!inStock} onClick={() => set({ inStock: '' })} label={t("Show all")} />
        <FilterOption active={inStock} onClick={() => set({ inStock: '1' })} label={t("In stock only")} />
      </FilterGroup>
    </div>
  )

  const productCount = data?.products.length ?? 0
  const storeCount = data?.stores.length ?? 0

  return (
    <div className="container-page py-10">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="sr-only">{t("Search")}</h1>
        <SearchBar size="lg" initialQuery={q} autoFocus={!q} placeholder={t("Search every store on Souqly")} />
      </div>

      {!q ? (
        <div className="mx-auto mt-16 max-w-xl text-center">
          <p className="text-sm font-medium text-ink">{t("Try searching for")}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {suggestions.map((s) => (
              <Link key={s} to={`/search?q=${encodeURIComponent(t(s))}`} className="rounded-full border border-line bg-surface px-4 py-2 text-sm text-stone-700 transition hover:border-stone-300 hover:text-ink">{t(s)}</Link>
            ))}
          </div>
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <>
          <div className="mt-10 flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm text-muted">{t("Results for")}</p>
              <h2 className="mt-1 text-3xl font-semibold">“{q}”</h2>
              <p className="mt-2 text-sm text-muted">
                {data ? <>{t('{p} products and {s} stores', { p: productCount, s: storeCount })} <span className="text-stone-400">· {data.tookMs} {t("ms")}</span></> : t("Searching…")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Segmented size="sm" value={view} onChange={(v) => set({ view: v })} items={[{ value: 'all' as const, label: t("All") }, { value: 'products' as const, label: t("Products"), count: productCount }, { value: 'stores' as const, label: t("Stores"), count: storeCount }]} />
              <Button variant="outline" size="sm" className="lg:hidden" leftIcon={<SlidersHorizontal className="size-3.5" />} onClick={() => setFiltersOpen(true)}>{t("Filters")}</Button>
              <Select aria-label={t("Sort results")} size="sm" containerClassName="w-44" value={sort} onChange={(e) => set({ sort: e.target.value })} options={[{ value: 'relevance', label: t("Most relevant") }, ...sortOptions]} />
            </div>
          </div>

          {hasFilters && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {category !== 'all' && <Badge tone="brand">{category}</Badge>}
              {store !== 'all' && <Badge tone="brand">{data?.facets.stores.find((s) => s.id === store)?.name ?? store}</Badge>}
              {(min || max) && <Badge tone="brand">{min ? `$${min}` : '$0'} – {max ? `$${max}` : t("any")}</Badge>}
              {inStock && <Badge tone="brand">{t("In stock")}</Badge>}
              <button onClick={clearFilters} className="text-[13px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline">{t("Clear all")}</button>
            </div>
          )}

          <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[220px_1fr]">
            <aside className="hidden lg:block">{filters}</aside>
            <div className={cn('min-w-0 transition-opacity', loading && data && 'opacity-60')}>
              {loading && !data ? (
                <ProductGridSkeleton count={6} className="lg:grid-cols-3" />
              ) : productCount + storeCount === 0 ? (
                <EmptyState
                  icon={SearchX}
                  title={t('No results for “{q}”', { q })}
                  description={t("Check the spelling, use fewer words, or remove a filter.")}
                  action={hasFilters ? <Button variant="outline" onClick={clearFilters}>{t("Clear filters")}</Button> : <Link to="/stores" className="text-sm font-medium text-brand-700 hover:underline">{t("Browse all stores")}</Link>}
                />
              ) : (
                <div className="space-y-12">
                  {view !== 'products' && storeCount > 0 && (
                    <section>
                      <h3 className="mb-4 font-sans text-sm font-semibold text-ink">{t("Stores")}</h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {data?.stores.map((s) => (
                          <Link key={s.id} to={`/store/${s.slug}`} className="flex min-w-0 items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition hover:border-stone-300 hover:shadow-soft">
                            <StoreLogo store={s} size="md" />
                            <div className="min-w-0">
                              <p className="font-semibold text-ink">{t(s.name)}</p>
                              <p className="truncate text-[13px] text-muted">{t(s.tagline)}</p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </section>
                  )}
                  {view !== 'stores' && productCount > 0 && (
                    <section>
                      {view === 'all' && <h3 className="mb-4 font-sans text-sm font-semibold text-ink">{t("Products")}</h3>}
                      <ProductGrid products={data?.products ?? []} showStore columns={3} />
                    </section>
                  )}
                  {view === 'stores' && storeCount === 0 && <EmptyState compact icon={SearchX} title={t("No stores match this search")} />}
                  {view === 'products' && productCount === 0 && <EmptyState compact icon={SearchX} title={t("No products match these filters")} />}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {filtersOpen && filters && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade bg-stone-900/40" onClick={() => setFiltersOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] animate-pop overflow-y-auto rounded-t-3xl bg-surface p-6">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t("Filters")}</h2>
              <button onClick={() => setFiltersOpen(false)} className="rounded-lg p-2 hover:bg-stone-100" aria-label={t("Close filters")}><X className="size-5" /></button>
            </div>
            {filters}
            <Button className="mt-4 w-full" onClick={() => setFiltersOpen(false)}>{t('Show {n} results', { n: productCount })}</Button>
          </div>
        </div>
      )}
    </div>
  )
}

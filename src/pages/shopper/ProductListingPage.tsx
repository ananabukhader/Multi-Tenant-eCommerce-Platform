import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { PackageSearch, Search, SlidersHorizontal, X } from 'lucide-react'
import type { SortOption } from '@/types'
import { productService, storeService } from '@/services/api'
import type { Availability } from '@/services/api'
import { useAsync } from '@/hooks/useAsync'
import { useDebounce } from '@/hooks/useDebounce'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/utils'
import { StoreHeader } from '@/components/shopper/StoreHeader'
import { ProductGrid } from '@/components/shopper/ProductGrid'
import { Breadcrumbs } from '@/components/shared/Breadcrumbs'
import { FilterGroup, FilterOption, pricePresets, sortOptions } from '@/components/shopper/Filters'
import { Button, EmptyState, ErrorState, Input, LoadingState, Pagination, ProductGridSkeleton, Select } from '@/components/ui'
import { t, tn } from '@/i18n'

const PAGE_SIZE = 8

export default function ProductListingPage() {
  const { storeId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const [filtersOpen, setFiltersOpen] = useState(false)

  const q = params.get('q') ?? ''
  const category = params.get('category') ?? 'all'
  const min = params.get('min') ?? ''
  const max = params.get('max') ?? ''
  const availability = (params.get('stock') ?? 'all') as Availability
  const sort = (params.get('sort') ?? 'featured') as SortOption
  const page = Number(params.get('page') ?? 1)
  const dq = useDebounce(q, 250)

  const store = useAsync(() => storeService.get(storeId), [storeId])
  const result = useAsync(
    () => productService.list({ storeId, q: dq, category, minPrice: min ? Number(min) : undefined, maxPrice: max ? Number(max) : undefined, availability, sort, page, pageSize: PAGE_SIZE }),
    [storeId, dq, category, min, max, availability, sort, page],
  )
  useDocumentTitle(store.data ? `${t(category !== 'all' ? category : 'All products')} — ${store.data.name}` : undefined)

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v && v !== 'all' ? next.set(k, v) : next.delete(k)))
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }

  if (store.error) return <ErrorState title={t("Store not found")} message={store.error} className="py-32" />
  if (!store.data) return <LoadingState label={t("Opening store")} />
  const s = store.data
  const categories = productService.categories(s.id)
  const activeFilters = [category !== 'all', !!(min || max), availability !== 'all', !!q].filter(Boolean).length

  const filters = (
    <div>
      <FilterGroup title={t("Category")}>
        <FilterOption active={category === 'all'} onClick={() => set({ category: 'all' })} label={t("All categories")} />
        {categories.map((c) => <FilterOption key={c} active={category === c} onClick={() => set({ category: c })} label={c} />)}
      </FilterGroup>
      <FilterGroup title={t("Price")}>
        {pricePresets.map((p) => (
          <FilterOption key={t(p.label)} active={min === p.min && max === p.max} onClick={() => set({ min: p.min, max: p.max })} label={t(p.label)} />
        ))}
        <div className="flex items-center gap-2 pt-2">
          <Input aria-label={t("Minimum price")} placeholder={t("Min")} type="number" value={min} onChange={(e) => set({ min: e.target.value })} className="h-9" />
          <span className="text-muted">–</span>
          <Input aria-label={t("Maximum price")} placeholder={t("Max")} type="number" value={max} onChange={(e) => set({ max: e.target.value })} className="h-9" />
        </div>
      </FilterGroup>
      <FilterGroup title={t("Availability")}>
        <FilterOption active={availability === 'all'} onClick={() => set({ stock: 'all' })} label={t("Show all")} />
        <FilterOption active={availability === 'in-stock'} onClick={() => set({ stock: 'in-stock' })} label={t("In stock")} />
        <FilterOption active={availability === 'out-of-stock'} onClick={() => set({ stock: 'out-of-stock' })} label={t("Out of stock")} />
      </FilterGroup>
    </div>
  )

  return (
    <>
      <StoreHeader store={s} compact />
      <div className="container-page py-8">
        <Breadcrumbs items={[{ label: t("Stores"), to: '/stores' }, { label: s.name, to: `/store/${s.slug}` }, { label: t(category !== 'all' ? category : 'All products') }]} />
        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold sm:text-4xl">{t(category !== 'all' ? category : 'All products')}</h1>
            <p className="mt-1.5 text-sm text-muted">{result.data ? tn(result.data.total, '{n} product from {store}', '{n} products from {store}').replace('{store}', s.name) : t('Loading products')}</p>
          </div>
          <div className="flex gap-2">
            <Input containerClassName="flex-1 sm:w-56" leftIcon={<Search />} placeholder={t("Search this store")} value={q} onChange={(e) => set({ q: e.target.value })} className="h-10" aria-label={t("Search this store")} />
            <Button variant="outline" className="lg:hidden" leftIcon={<SlidersHorizontal className="size-4" />} onClick={() => setFiltersOpen(true)}>
              {t("Filters")}{activeFilters ? ` (${activeFilters})` : ''}
            </Button>
            <Select aria-label={t("Sort products")} containerClassName="hidden w-48 sm:block" className="h-10" value={sort} onChange={(e) => set({ sort: e.target.value })} options={sortOptions} />
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[220px_1fr]">
          <aside className="hidden lg:block">{filters}</aside>
          <div>
            {result.error ? (
              <ErrorState message={result.error} onRetry={result.reload} />
            ) : result.loading && !result.data ? (
              <ProductGridSkeleton count={6} className="lg:grid-cols-3" />
            ) : result.data && result.data.items.length === 0 ? (
              <EmptyState
                icon={PackageSearch}
                title={t("No products found")}
                description={t("Try a different search, widen the price range or clear your filters.")}
                action={<Button variant="outline" onClick={() => setParams({}, { replace: true })}>{t("Clear filters")}</Button>}
              />
            ) : (
              <div className={cn('transition-opacity', result.loading && 'opacity-60')}>
                <ProductGrid products={result.data?.items ?? []} columns={3} />
                <Pagination
                  className="mt-12 border-t border-line pt-6"
                  page={result.data?.page ?? 1}
                  totalPages={result.data?.totalPages ?? 1}
                  total={result.data?.total}
                  pageSize={PAGE_SIZE}
                  onChange={(p) => {
                    set({ page: String(p) })
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {filtersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade bg-stone-900/40" onClick={() => setFiltersOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] animate-pop overflow-y-auto rounded-t-3xl bg-surface p-6">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t("Filters")}</h2>
              <button onClick={() => setFiltersOpen(false)} className="rounded-lg p-2 hover:bg-stone-100" aria-label={t("Close filters")}><X className="size-5" /></button>
            </div>
            <Select label={t("Sort by")} containerClassName="mb-5 sm:hidden" value={sort} onChange={(e) => set({ sort: e.target.value })} options={sortOptions} />
            {filters}
            <div className="sticky bottom-0 mt-4 flex gap-2 bg-surface pt-3">
              <Button variant="outline" className="flex-1" onClick={() => setParams({}, { replace: true })}>{t("Reset")}</Button>
              <Button className="flex-1" onClick={() => setFiltersOpen(false)}>{t('Show {n} results', { n: result.data?.total ?? 0 })}</Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

import { useSearchParams } from 'react-router-dom'
import { Search, StoreIcon } from 'lucide-react'
import type { StoreCategory } from '@/types'
import { storeService } from '@/services/api'
import { useAsync } from '@/hooks/useAsync'
import { useDebounce } from '@/hooks/useDebounce'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { allStoreCategories } from '@/lib/categories'
import { StoreCard } from '@/components/shopper/StoreCard'
import { Button, EmptyState, ErrorState, Input, Segmented, Skeleton } from '@/components/ui'
import { t } from '@/i18n'

export default function StoresPage() {
  useDocumentTitle('Stores')
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const category = (params.get('category') ?? 'all') as StoreCategory | 'all'
  const debouncedQ = useDebounce(q, 200)
  const { data, loading, error, reload } = useAsync(() => storeService.list({ q: debouncedQ, category }), [debouncedQ, category])

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (!value || value === 'all') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  const featured = data?.filter((s) => s.featured) ?? []
  const showFeatured = !q && category === 'all' && featured.length > 0
  const rest = showFeatured ? data?.filter((s) => !s.featured) ?? [] : data ?? []

  return (
    <div className="container-page py-10 sm:py-14">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-4xl font-semibold text-ink sm:text-5xl">{t("Stores")}</h1>
          <p className="mt-3 max-w-lg text-[15px] text-muted">{t("Independent sellers, each with their own catalogue, prices and shipping.")}</p>
        </div>
        <Input
          containerClassName="w-full lg:w-80"
          leftIcon={<Search />}
          placeholder={t("Search stores")}
          value={q}
          onChange={(e) => update('q', e.target.value)}
          aria-label={t("Search stores")}
        />
      </div>

      <Segmented
        className="mt-8"
        value={category}
        onChange={(v) => update('category', v)}
        items={[{ value: 'all' as const, label: t("All stores") }, ...allStoreCategories.map((c) => ({ value: c, label: c }))]}
      />

      <div className="mt-10">
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-3xl" />)}
          </div>
        ) : data && data.length === 0 ? (
          <EmptyState
            icon={StoreIcon}
            title={t("No stores match")}
            description={t('Nothing found for “{q}”. Check the spelling or browse every category.', { q: q || t(category) })}
            action={<Button variant="outline" onClick={() => setParams({}, { replace: true })}>{t("Show all stores")}</Button>}
          />
        ) : (
          <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
            {showFeatured && (
              <>
                <h2 className="mb-5 font-sans text-sm font-semibold text-ink">{t("Featured this month")}</h2>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {featured.map((s) => <StoreCard key={s.id} store={s} />)}
                </div>
                <h2 className="mt-14 mb-5 font-sans text-sm font-semibold text-ink">{t("More stores")}</h2>
              </>
            )}
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {rest.map((s) => <StoreCard key={s.id} store={s} />)}
            </div>
            <p className="mt-10 text-sm text-muted">{data?.length} {data?.length === 1 ? t("store") : t("stores")}</p>
          </div>
        )}
      </div>
    </div>
  )
}

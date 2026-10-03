import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ExternalLink, MoreHorizontal, PackagePlus, PackageSearch, Pencil, Search, Trash2 } from 'lucide-react'
import type { Product } from '@/types'
import { LOW_STOCK_THRESHOLD, merchantService, storeService } from '@/services/api'
import type { StockFilter } from '@/services/api'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDebounce } from '@/hooks/useDebounce'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn, formatNumber, formatPrice } from '@/lib/utils'
import { PageHeader, Panel } from '@/components/merchant/Cards'
import { ProductImage } from '@/components/shared/ProductImage'
import { Badge, ButtonLink, Button, ConfirmDialog, DataTable, Dropdown, EmptyState, ErrorState, Input, Pagination, Select, TableSkeleton } from '@/components/ui'
import type { Column } from '@/components/ui'
import { t } from '@/i18n'

const PAGE_SIZE = 10

function StockCell({ stock }: { stock: number }) {
  const tone = stock === 0 ? 'bg-red-500' : stock <= LOW_STOCK_THRESHOLD ? 'bg-amber-500' : 'bg-emerald-500'
  return (
    <span className="flex items-center gap-2 tabular-nums">
      <span className={cn('size-1.5 rounded-full', tone)} />
      <span className={stock === 0 ? 'text-red-700' : 'text-stone-700'}>{stock === 0 ? t("Out of stock") : t('{n} in stock', { n: stock })}</span>
    </span>
  )
}

function StatusBadge({ status }: { status: Product['status'] }) {
  return status === 'active' ? <Badge tone="success" dot>{t("Active")}</Badge> : status === 'draft' ? <Badge tone="neutral" dot>{t("Draft")}</Badge> : <Badge tone="warning">{t("Archived")}</Badge>
}

export default function ProductsPage() {
  useDocumentTitle('Products')
  const { session } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? 'all'
  const stock = (params.get('stock') ?? 'all') as StockFilter
  const page = Number(params.get('page') ?? 1)
  const dq = useDebounce(q, 200)
  const [toDelete, setToDelete] = useState<Product | null>(null)
  const [deleting, setDeleting] = useState(false)

  const { data, loading, error, reload, setData } = useAsync(
    () => merchantService.products.list({ q: dq, category, stock }),
    [session?.storeId, dq, category, stock],
  )
  const total = useAsync(() => merchantService.products.list(), [session?.storeId, data?.length])
  const store = storeService.peek(session?.storeId ?? '')

  const pages = Math.max(1, Math.ceil((data?.length ?? 0) / PAGE_SIZE))
  const rows = useMemo(() => (data ?? []).slice((Math.min(page, pages) - 1) * PAGE_SIZE, Math.min(page, pages) * PAGE_SIZE), [data, page, pages])

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v && v !== 'all' ? next.set(k, v) : next.delete(k)))
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    try {
      await merchantService.products.remove(toDelete.id)
      setData((data ?? []).filter((p) => p.id !== toDelete.id))
      toast({ title: t("Product deleted"), description: toDelete.name })
      setToDelete(null)
    } catch (e) {
      toast({ title: t("Couldn’t delete product"), description: e instanceof Error ? e.message : undefined, variant: 'error' })
    } finally {
      setDeleting(false)
    }
  }

  const actions = (p: Product) => (
    <div onClick={(e) => e.stopPropagation()} className="flex justify-end">
      <Dropdown
        items={[
          { label: t("View in store"), icon: <ExternalLink />, onSelect: () => navigate(`/store/${store?.slug}/product/${p.id}`), disabled: p.status !== 'active' },
          { label: t("Edit"), icon: <Pencil />, onSelect: () => navigate(`/merchant/products/${p.id}/edit`) },
          { label: t("Delete"), icon: <Trash2 />, danger: true, onSelect: () => setToDelete(p) },
        ]}
        trigger={({ toggle }) => (
          <button onClick={toggle} className="rounded-lg p-1.5 text-muted transition hover:bg-stone-100 hover:text-ink" aria-label={`Actions for ${t(p.name)}`}>
            <MoreHorizontal className="size-4" />
          </button>
        )}
      />
    </div>
  )

  const columns: Column<Product>[] = [
    {
      key: 'product', header: 'Product', cell: (p) => (
        <div className="flex items-center gap-3">
          <ProductImage product={p} className="size-11 shrink-0 rounded-xl" />
          <div className="min-w-0">
            <p className="max-w-[18rem] truncate font-medium text-ink">{t(p.name)}</p>
            <p className="text-xs text-muted">{p.sku}</p>
          </div>
        </div>
      ),
    },
    { key: 'category', header: 'Category', cell: (p) => <span className="text-stone-600">{t(p.category)}</span> },
    { key: 'price', header: 'Price', cell: (p) => <span className="font-medium tabular-nums">{formatPrice(p.price)}</span> },
    { key: 'stock', header: 'Stock', cell: (p) => <StockCell stock={p.stock} /> },
    { key: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
    { key: 'sales', header: 'Sales', cell: (p) => <span className="text-stone-600 tabular-nums">{formatNumber(p.sales)}</span> },
    { key: 'actions', header: <span className="sr-only">{t("Actions")}</span>, cell: actions },
  ]

  const hasFilters = !!(q || category !== 'all' || stock !== 'all')
  const categories = merchantService.products.categories()

  return (
    <>
      <PageHeader
        title={t("Products")}
        description={total.data ? t('{n} products · {live} live on your storefront', { n: total.data.length, live: total.data.filter((p) => p.status === 'active').length }) : t("Your catalogue")}
        actions={<ButtonLink to="/merchant/products/new" leftIcon={<PackagePlus className="size-4" />}>{t("Add product")}</ButtonLink>}
      />

      <Panel padded={false} className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row">
          <Input containerClassName="md:w-80" leftIcon={<Search />} placeholder={t("Search by name or SKU")} value={q} onChange={(e) => set({ q: e.target.value })} className="h-10" aria-label={t("Search products")} />
          <div className="flex gap-2 md:ms-auto">
            <Select aria-label={t("Category")} containerClassName="flex-1 md:w-44" className="h-10" value={category} onChange={(e) => set({ category: e.target.value })} options={[{ value: 'all', label: t("All categories") }, ...categories.map((c) => ({ value: c, label: c }))]} />
            <Select aria-label={t("Stock")} containerClassName="flex-1 md:w-40" className="h-10" value={stock} onChange={(e) => set({ stock: e.target.value })} options={[{ value: 'all', label: t("All stock") }, { value: 'in-stock', label: t("In stock") }, { value: 'low', label: t("Low stock") }, { value: 'out', label: t("Out of stock") }]} />
          </div>
        </div>

        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <TableSkeleton rows={8} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title={hasFilters ? t("No products found") : t("No products yet")}
            description={hasFilters ? t("Try another search or filter.") : t("Add your first product and it will appear on your storefront.")}
            action={hasFilters ? <Button variant="outline" onClick={() => setParams({}, { replace: true })}>{t("Clear filters")}</Button> : <ButtonLink to="/merchant/products/new">{t("Add product")}</ButtonLink>}
          />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={rows}
              rowKey={(p) => p.id}
              loading={loading}
              onRowClick={(p) => navigate(`/merchant/products/${p.id}/edit`)}
              mobileCard={(p) => (
                <div className="flex items-center gap-3 px-4 py-3.5">
                  <Link to={`/merchant/products/${p.id}/edit`} className="flex min-w-0 flex-1 items-center gap-3">
                    <ProductImage product={p} className="size-14 shrink-0 rounded-xl" />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{t(p.name)}</p>
                      <p className="mt-0.5 text-sm font-medium tabular-nums">{formatPrice(p.price)}</p>
                      <div className="mt-1.5 flex items-center gap-2 text-xs"><StatusBadge status={p.status} /><StockCell stock={p.stock} /></div>
                    </div>
                  </Link>
                  {actions(p)}
                </div>
              )}
            />
            <div className="border-t border-line px-4 py-3 sm:px-5">
              {pages > 1 ? (
                <Pagination page={Math.min(page, pages)} totalPages={pages} total={data?.length} pageSize={PAGE_SIZE} onChange={(p) => set({ page: String(p) })} />
              ) : (
                <p className="text-sm text-muted">{data?.length} {data?.length === 1 ? t("product") : t("products")}</p>
              )}
            </div>
          </>
        )}
      </Panel>

      <ConfirmDialog
        open={!!toDelete}
        title={t("Delete this product?")}
        description={t('“{name}” will be removed from your store and from search. Past orders keep their records.', { name: t(toDelete?.name ?? '') })}
        confirmLabel={t("Delete product")}
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
    </>
  )
}

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

interface PaginationProps {
  page: number
  totalPages: number
  total?: number
  pageSize?: number
  onChange: (page: number) => void
  className?: string
}

function pages(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const set = new Set([1, total, current, current - 1, current + 1])
  const list = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b)
  const out: (number | '…')[] = []
  list.forEach((n, i) => {
    if (i > 0 && n - list[i - 1] > 1) out.push('…')
    out.push(n)
  })
  return out
}

export function Pagination({ page, totalPages, total, pageSize, onChange, className }: PaginationProps) {
  if (totalPages <= 1) return null
  const from = total != null && pageSize ? (page - 1) * pageSize + 1 : null
  const to = total != null && pageSize ? Math.min(total, page * pageSize) : null
  const btn = 'inline-flex size-9 items-center justify-center rounded-lg text-sm transition disabled:opacity-40 disabled:pointer-events-none'
  return (
    <nav aria-label={t("Pagination")} className={cn('flex items-center justify-between gap-4', className)}>
      <p className="text-sm text-muted">
        {from != null ? <>{t("Showing")} <span className="font-medium text-ink">{from}–{to}</span> {t("of")} {total}</> : <>{t("Page")} {page} {t("of")} {totalPages}</>}
      </p>
      <div className="flex items-center gap-1">
        <button className={cn(btn, 'border border-line bg-surface hover:bg-stone-50')} disabled={page === 1} onClick={() => onChange(page - 1)} aria-label={t("Previous page")}>
          <ChevronLeft className="rtl:-scale-x-100 size-4" />
        </button>
        <div className="hidden items-center gap-1 sm:flex">
          {pages(page, totalPages).map((p, i) =>
            p === '…' ? (
              <span key={`e${i}`} className="px-1 text-muted">…</span>
            ) : (
              <button
                key={p}
                onClick={() => onChange(p)}
                aria-current={p === page ? 'page' : undefined}
                className={cn(btn, p === page ? 'bg-ink font-medium text-white' : 'text-ink hover:bg-stone-100')}
              >
                {p}
              </button>
            ),
          )}
        </div>
        <button className={cn(btn, 'border border-line bg-surface hover:bg-stone-50')} disabled={page === totalPages} onClick={() => onChange(page + 1)} aria-label={t("Next page")}>
          <ChevronRight className="rtl:-scale-x-100 size-4" />
        </button>
      </div>
    </nav>
  )
}

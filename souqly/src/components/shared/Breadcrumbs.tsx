import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

export interface Crumb {
  label: string
  to?: string
}

export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  return (
    <nav aria-label={t("Breadcrumb")} className={cn('text-[13px]', className)}>
      <ol className="flex flex-wrap items-center gap-1.5 text-muted">
        {items.map((c, i) => (
          <li key={`${t(c.label)}-${i}`} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="rtl:-scale-x-100 size-3.5 text-stone-300" />}
            {c.to && i < items.length - 1 ? (
              <Link to={c.to} className="transition hover:text-ink">{t(c.label)}</Link>
            ) : (
              <span className="max-w-[16rem] truncate font-medium text-ink" aria-current="page">{t(c.label)}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

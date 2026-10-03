import type { ReactNode } from 'react'
import type { SortOption } from '@/types'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

export const sortOptions: { value: SortOption; label: string }[] = [
  { value: 'featured', label: 'Best selling' },
  { value: 'newest', label: 'Newest' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Top rated' },
]

export const pricePresets = [
  { label: 'Any price', min: '', max: '' },
  { label: 'Under $25', min: '', max: '25' },
  { label: '$25 – $75', min: '25', max: '75' },
  { label: '$75 – $200', min: '75', max: '200' },
  { label: '$200 and up', min: '200', max: '' },
]

export function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-b border-line py-5 first:pt-0 last:border-0">
      <legend className="mb-3 text-sm font-semibold text-ink">{t(title)}</legend>
      <div className="space-y-1">{children}</div>
    </fieldset>
  )
}

export function FilterOption({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn('flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start text-sm transition', active ? 'bg-brand-50 font-medium text-brand-800' : 'text-stone-600 hover:bg-stone-100 hover:text-ink')}
    >
      {t(label)}
      {count != null && <span className="text-xs text-muted tabular-nums">{count}</span>}
    </button>
  )
}


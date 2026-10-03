import { cn } from '@/lib/utils'
import { t } from '@/i18n'

export interface TabItem<V extends string> {
  value: V
  label: string
  count?: number
}

interface SegmentedProps<V extends string> {
  items: TabItem<V>[]
  value: V
  onChange: (value: V) => void
  className?: string
  size?: 'sm' | 'md'
}

/** Pill-style segmented control, used for filters and date ranges. */
export function Segmented<V extends string>({ items, value, onChange, className, size = 'md' }: SegmentedProps<V>) {
  return (
    <div role="tablist" className={cn('inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-stone-100 p-1 scrollbar-none', className)}>
      {items.map((it) => {
        const active = it.value === value
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition',
              size === 'sm' ? 'px-2.5 py-1 text-[13px]' : 'px-3 py-1.5 text-sm',
              active ? 'bg-surface text-ink shadow-[0_1px_3px_rgb(26_26_31/0.1)]' : 'text-muted hover:text-ink',
            )}
          >
            {t(it.label)}
            {it.count != null && (
              <span className={cn('rounded-md px-1.5 text-xs tabular-nums', active ? 'bg-stone-100 text-ink' : 'text-stone-400')}>{it.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Underline tabs, used for page-level sections. */
export function UnderlineTabs<V extends string>({ items, value, onChange, className }: SegmentedProps<V>) {
  return (
    <div role="tablist" className={cn('flex gap-6 overflow-x-auto border-b border-line scrollbar-none', className)}>
      {items.map((it) => {
        const active = it.value === value
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cn(
              '-mb-px flex shrink-0 items-center gap-2 border-b-2 pb-3 text-sm font-medium whitespace-nowrap transition',
              active ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {t(it.label)}
            {it.count != null && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-muted tabular-nums">{it.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

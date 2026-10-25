import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

interface QuantitySelectorProps {
  value: number
  onChange: (value: number) => void
  max?: number
  min?: number
  size?: 'sm' | 'md'
}

export function QuantitySelector({ value, onChange, max = 99, min = 1, size = 'md' }: QuantitySelectorProps) {
  const btn = cn('flex items-center justify-center text-ink transition hover:bg-stone-100 disabled:opacity-30 disabled:hover:bg-transparent', size === 'sm' ? 'size-8' : 'size-11')
  return (
    <div className={cn('inline-flex items-center rounded-xl border border-line bg-surface', size === 'sm' && 'rounded-lg')}>
      <button type="button" className={cn(btn, 'rounded-s-xl')} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={t("Decrease quantity")}>
        <Minus className="size-3.5" />
      </button>
      <span className={cn('text-center font-medium tabular-nums', size === 'sm' ? 'w-7 text-sm' : 'w-10')} aria-live="polite">{value}</span>
      <button type="button" className={cn(btn, 'rounded-e-xl')} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={t("Increase quantity")}>
        <Plus className="size-3.5" />
      </button>
    </div>
  )
}

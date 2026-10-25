import { cn, discountPercent, formatPrice } from '@/lib/utils'
import { t } from '@/i18n'

interface PriceDisplayProps {
  price: number
  compareAtPrice?: number
  size?: 'sm' | 'md' | 'lg'
  showDiscount?: boolean
  className?: string
}

const sizes = { sm: 'text-[15px]', md: 'text-lg', lg: 'text-3xl font-display' }

export function PriceDisplay({ price, compareAtPrice, size = 'sm', showDiscount, className }: PriceDisplayProps) {
  const off = discountPercent(price, compareAtPrice)
  return (
    <div className={cn('flex flex-wrap items-baseline gap-x-2 gap-y-1', className)}>
      <span className={cn('font-semibold text-ink tabular-nums', sizes[size], off > 0 && 'text-red-700')}>{formatPrice(price)}</span>
      {off > 0 && compareAtPrice && (
        <span className={cn('text-muted line-through tabular-nums', size === 'lg' ? 'text-lg' : 'text-sm')}>{formatPrice(compareAtPrice)}</span>
      )}
      {showDiscount && off > 0 && (
        <span className="rounded-md bg-red-50 px-1.5 py-0.5 text-xs font-semibold text-red-700">{t("Save")} {off}%</span>
      )}
    </div>
  )
}

import { Star } from 'lucide-react'
import { cn, formatNumber } from '@/lib/utils'
import { t } from '@/i18n'

interface RatingProps {
  value: number
  count?: number
  size?: 'sm' | 'md'
  showStars?: boolean
  className?: string
}

export function Rating({ value, count, size = 'sm', showStars = false, className }: RatingProps) {
  const star = size === 'sm' ? 'size-3.5' : 'size-4'
  if (value === 0) return <span className={cn('text-xs text-muted', className)}>{t("No reviews yet")}</span>
  return (
    <div className={cn('flex items-center gap-1.5', size === 'sm' ? 'text-xs' : 'text-sm', className)} aria-label={`Rated ${value} out of 5`}>
      {showStars ? (
        <div className="flex">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} className={cn(star, i < Math.round(value) ? 'fill-amber-400 text-amber-400' : 'fill-stone-200 text-stone-200')} />
          ))}
        </div>
      ) : (
        <Star className={cn(star, 'fill-amber-400 text-amber-400')} />
      )}
      <span className="font-medium text-ink tabular-nums">{value.toFixed(1)}</span>
      {count != null && <span className="text-muted">({formatNumber(count)})</span>}
    </div>
  )
}

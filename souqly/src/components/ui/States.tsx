import type { ReactNode } from 'react'
import { AlertCircle, RotateCw } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './Button'
import { t } from '@/i18n'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
  compact?: boolean
}

export function EmptyState({ icon: Icon, title, description, action, className, compact }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-6 py-10' : 'px-6 py-20', className)}>
      <div className="relative mb-5">
        <div className="absolute inset-0 -m-3 rounded-full bg-brand-50/70" />
        <div className="relative flex size-14 items-center justify-center rounded-2xl border border-line bg-surface shadow-soft">
          <Icon className="size-6 text-brand-700" strokeWidth={1.75} />
        </div>
      </div>
      <h3 className="text-base font-semibold text-ink">{t(title)}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">{t(description)}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function ErrorState({ title = 'This page didn’t load', message, onRetry, className }: { title?: string; message?: string; onRetry?: () => void; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-20 text-center', className)}>
      <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        <AlertCircle className="size-6" strokeWidth={1.75} />
      </div>
      <h3 className="text-base font-semibold text-ink">{t(title)}</h3>
      {message && <p className="mt-1.5 max-w-sm text-sm text-muted">{t(message)}</p>}
      {onRetry && (
        <Button variant="outline" className="mt-6" onClick={onRetry} leftIcon={<RotateCw className="size-4" />}>
          {t("Try again")}
        </Button>
      )}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />
}

export function ProductGridSkeleton({ count = 8, className }: { count?: number; className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[4/5] rounded-2xl" />
          <Skeleton className="mt-4 h-3 w-1/3" />
          <Skeleton className="mt-2.5 h-4 w-4/5" />
          <Skeleton className="mt-3 h-4 w-1/4" />
        </div>
      ))}
    </div>
  )
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-1/5" />
          </div>
          <Skeleton className="hidden h-6 w-20 rounded-full sm:block" />
          <Skeleton className="h-3.5 w-16" />
        </div>
      ))}
    </div>
  )
}

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-sm text-muted" role="status">
      <span className="relative flex size-8">
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-brand-100 border-t-brand-700" />
      </span>
      {t(label)}
    </div>
  )
}

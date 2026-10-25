import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn, formatPercent } from '@/lib/utils'
import { t, tx } from '@/i18n'

export function Panel({ children, className, padded = true }: { children: ReactNode; className?: string; padded?: boolean }) {
  return <section className={cn('min-w-0 rounded-2xl border border-line bg-surface shadow-soft', padded && 'p-5 sm:p-6', className)}>{children}</section>
}

export function PanelHeader({ title, description, action, className }: { title: string; description?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3', className)}>
      <div>
        <h2 className="font-sans text-[15px] font-semibold tracking-normal text-ink">{t(title)}</h2>
        {description && <p className="mt-0.5 text-[13px] text-muted">{t(description)}</p>}
      </div>
      {action}
    </div>
  )
}

export function Sparkline({ values, color = 'var(--color-brand-600)', className }: { values: number[]; color?: string; className?: string }) {
  if (values.length < 2) return null
  const w = 100
  const h = 32
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - ((v - min) / span) * (h - 4) - 2])
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const id = `spark-${Math.round(values[0])}-${values.length}`
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={cn('h-8 w-24', className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.18" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}

interface StatCardProps {
  label: string
  value: string
  change: number
  icon: LucideIcon
  trend?: number[]
  hint?: string
}

export function StatCard({ label, value, change, icon: Icon, trend, hint = 'vs last period' }: StatCardProps) {
  const up = change >= 0
  return (
    <Panel className="relative overflow-hidden">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-muted">{t(label)}</p>
        <span className="flex size-8 items-center justify-center rounded-lg bg-stone-100 text-stone-600">
          <Icon className="size-4" />
        </span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <p className="font-display text-[28px] leading-none font-semibold tracking-tight text-ink tabular-nums">{value}</p>
        {trend && <Sparkline values={trend} color={up ? '#059669' : '#dc2626'} className="-mb-1" />}
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
        <span className={cn('inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold tabular-nums', up ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>
          {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
          {formatPercent(change)}
        </span>
        <span className="text-muted">{t(hint)}</span>
      </p>
    </Panel>
  )
}

export function ChartCard({ title, description, action, children, className }: { title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Panel className={className}>
      <PanelHeader title={title} description={description} action={action} className="mb-5" />
      {children}
    </Panel>
  )
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold text-ink sm:text-[28px]">{t(title)}</h1>
        {description && <p className="mt-1 text-sm text-muted">{tx(description)}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

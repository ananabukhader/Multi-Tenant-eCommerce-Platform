import { formatDate } from '@/lib/utils'
import { t } from '@/i18n'

interface Entry {
  name?: string | number
  value?: number | string | (string | number)[]
  color?: string
  dataKey?: string | number
}

interface ChartTooltipProps {
  active?: boolean
  payload?: readonly Entry[]
  label?: string | number
  format?: (value: number, key: string) => string
  dateLabel?: boolean
}

export function ChartTooltip({ active, payload, label, format, dateLabel = true }: ChartTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5 text-xs shadow-lift">
      {label != null && (
        <p className="mb-1.5 font-medium text-muted">{dateLabel ? formatDate(String(label), { weekday: 'short', month: 'short', day: 'numeric' }) : label}</p>
      )}
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-ink">
          <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="capitalize text-muted">{t(String(p.name ?? ''))}</span>
          <span className="ms-auto ps-4 font-semibold tabular-nums">{format ? format(Number(p.value), String(p.dataKey)) : String(p.value)}</span>
        </p>
      ))}
    </div>
  )
}

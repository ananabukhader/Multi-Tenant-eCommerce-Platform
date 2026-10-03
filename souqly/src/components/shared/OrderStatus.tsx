import { Check, CircleDot, CreditCard, Package, ShoppingBag, Truck, X } from 'lucide-react'
import type { OrderStatus, PaymentStatus, TimelineEvent } from '@/types'
import { Badge } from '@/components/ui'
import type { BadgeTone } from '@/components/ui'
import { cn, formatDateTime } from '@/lib/utils'
import { t } from '@/i18n'

export const orderStatusMeta: Record<OrderStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  processing: { label: 'Processing', tone: 'info' },
  shipped: { label: 'Shipped', tone: 'violet' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

export const orderStatuses = Object.keys(orderStatusMeta) as OrderStatus[]

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const m = orderStatusMeta[status]
  return <Badge tone={m.tone} dot>{t(m.label)}</Badge>
}

const paymentMeta: Record<PaymentStatus, { label: string; tone: BadgeTone }> = {
  paid: { label: 'Paid', tone: 'success' },
  pending: { label: 'Awaiting payment', tone: 'warning' },
  refunded: { label: 'Refunded', tone: 'neutral' },
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const m = paymentMeta[status]
  return <Badge tone={m.tone}>{t(m.label)}</Badge>
}

const eventIcon = { placed: ShoppingBag, paid: CreditCard, pending: CircleDot, processing: Package, shipped: Truck, completed: Check, cancelled: X }

export function OrderTimeline({ events }: { events: TimelineEvent[] }) {
  const ordered = [...events].reverse()
  return (
    <ol className="relative">
      {ordered.map((e, i) => {
        const Icon = eventIcon[e.status]
        const latest = i === 0
        return (
          <li key={`${e.status}-${e.date}`} className="relative flex gap-4 pb-6 last:pb-0">
            {i < ordered.length - 1 && <span className="absolute top-9 bottom-1 start-[17px] w-px bg-line" aria-hidden />}
            <span
              className={cn(
                'relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full border',
                latest
                  ? e.status === 'cancelled' ? 'border-stone-300 bg-stone-100 text-stone-600' : 'border-brand-700 bg-brand-700 text-white'
                  : 'border-line bg-surface text-muted',
              )}
            >
              <Icon className="size-4" />
            </span>
            <div className="pt-1.5">
              <p className={cn('text-sm font-medium', latest ? 'text-ink' : 'text-stone-600')}>{t(e.label)}</p>
              <p className="mt-0.5 text-[13px] text-muted">{formatDateTime(e.date)}{e.note ? ` — ${t(e.note)}` : ''}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** Compact horizontal progress for shoppers. */
export function OrderProgress({ status }: { status: OrderStatus }) {
  const steps: { key: OrderStatus; label: string }[] = [
    { key: 'pending', label: t("Placed") },
    { key: 'processing', label: t("Packed") },
    { key: 'shipped', label: t("On the way") },
    { key: 'completed', label: t("Delivered") },
  ]
  if (status === 'cancelled') return <p className="text-sm text-muted">{t("This order was cancelled.")}</p>
  const idx = steps.findIndex((s) => s.key === status)
  return (
    <div className="flex items-center gap-2">
      {steps.map((s, i) => (
        <div key={s.key} className="flex flex-1 flex-col gap-2">
          <div className={cn('h-1.5 rounded-full', i <= idx ? 'bg-brand-700' : 'bg-stone-200')} />
          <span className={cn('text-xs', i <= idx ? 'font-medium text-ink' : 'text-muted')}>{t(s.label)}</span>
        </div>
      ))}
    </div>
  )
}

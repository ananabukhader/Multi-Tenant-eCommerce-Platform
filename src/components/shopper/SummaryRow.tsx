import { t } from '@/i18n'
export function SummaryRow({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={strong ? 'flex justify-between text-base font-semibold text-ink' : 'flex justify-between text-sm'}>
      <span className={strong ? '' : 'text-muted'}>{t(label)}</span>
      <span className={muted ? 'text-muted tabular-nums' : 'tabular-nums text-ink'}>{t(value)}</span>
    </div>
  )
}

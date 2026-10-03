import { useId } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t, tx } from '@/i18n'

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode
  description?: string
  error?: string
}

export function Checkbox({ label, description, error, className, id, ...rest }: CheckboxProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <div className={className}>
      <label htmlFor={inputId} className="flex cursor-pointer items-start gap-3 text-sm">
        <span className="relative mt-0.5 flex">
          <input id={inputId} type="checkbox" className="peer size-[18px] cursor-pointer appearance-none rounded-[5px] border border-stone-300 bg-white transition checked:border-brand-700 checked:bg-brand-700 focus-visible:ring-4 focus-visible:ring-brand-500/15 focus-visible:outline-none" {...rest} />
          <Check className="pointer-events-none absolute inset-0 m-auto size-3 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} />
        </span>
        <span>
          <span className="text-ink">{tx(label)}</span>
          {description && <span className="mt-0.5 block text-muted">{t(description)}</span>}
        </span>
      </label>
      {error && <p className="mt-1.5 ps-[30px] text-[13px] text-red-600">{t(error)}</p>}
    </div>
  )
}

interface SwitchProps {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
  description?: string
}

export function Switch({ checked, onChange, label, description }: SwitchProps) {
  return (
    <div className="flex items-start justify-between gap-6">
      <div>
        <p className="text-sm font-medium text-ink">{t(label)}</p>
        {description && <p className="mt-0.5 text-sm text-muted">{t(description)}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-brand-700' : 'bg-stone-300')}
      >
        <span className={cn('absolute top-0.5 start-0.5 size-5 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5 rtl:-translate-x-5')} />
      </button>
    </div>
  )
}

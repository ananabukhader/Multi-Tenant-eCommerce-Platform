import { forwardRef, useId } from 'react'
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

export const fieldBase =
  'w-full rounded-xl border border-line bg-surface text-sm text-ink placeholder:text-stone-400 shadow-[0_1px_2px_rgb(26_26_31/0.03)] transition ' +
  'hover:border-stone-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/12 disabled:bg-stone-50 disabled:text-muted'

const errorRing = 'border-red-400 hover:border-red-400 focus:border-red-500 focus:ring-red-500/12'

interface FieldShellProps {
  id: string
  label?: string
  hint?: string
  error?: string
  optional?: boolean
  children: ReactNode
  className?: string
}

export function FieldShell({ id, label, hint, error, optional, children, className }: FieldShellProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label htmlFor={id} className="flex items-baseline justify-between text-sm font-medium text-ink">
          {t(label)}
          {optional && <span className="text-xs font-normal text-muted">{t("Optional")}</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-[13px] text-red-600">{t(error)}</p>
      ) : hint ? (
        <p className="text-[13px] text-muted">{t(hint)}</p>
      ) : null}
    </div>
  )
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  hint?: string
  error?: string
  optional?: boolean
  leftIcon?: ReactNode
  rightSlot?: ReactNode
  containerClassName?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, optional, leftIcon, rightSlot, className, containerClassName, id, ...rest },
  ref,
) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <FieldShell id={inputId} label={label} hint={hint} error={error} optional={optional} className={containerClassName}>
      <div className="relative">
        {leftIcon && <span className="pointer-events-none absolute top-1/2 start-3.5 -translate-y-1/2 text-stone-400 [&>svg]:size-4">{leftIcon}</span>}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={cn(fieldBase, 'h-11 px-3.5', !!leftIcon && 'ps-10', !!rightSlot && 'pe-11', error && errorRing, className)}
          {...rest}
        />
        {rightSlot && <span className="absolute top-1/2 end-2 -translate-y-1/2">{rightSlot}</span>}
      </div>
    </FieldShell>
  )
})

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  hint?: string
  error?: string
  optional?: boolean
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, optional, className, id, ...rest },
  ref,
) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <FieldShell id={inputId} label={label} hint={hint} error={error} optional={optional}>
      <textarea
        ref={ref}
        id={inputId}
        aria-invalid={!!error}
        className={cn(fieldBase, 'min-h-28 resize-y px-3.5 py-3 leading-relaxed', error && errorRing, className)}
        {...rest}
      />
    </FieldShell>
  )
})

export interface SelectOption {
  value: string
  label: string
}

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label?: string
  hint?: string
  error?: string
  options: SelectOption[]
  placeholder?: string
  size?: 'sm' | 'md'
  containerClassName?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, options, placeholder, className, containerClassName, id, size = 'md', ...rest },
  ref,
) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <FieldShell id={inputId} label={label} hint={hint} error={error} className={containerClassName}>
      <div className="relative">
        <select
          ref={ref}
          id={inputId}
          aria-invalid={!!error}
          className={cn(fieldBase, 'appearance-none pe-9 ps-3.5', size === 'sm' ? 'h-9 rounded-lg text-[13px]' : 'h-11', error && errorRing, className)}
          {...rest}
        >
          {placeholder && <option value="" disabled>{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>{t(o.label)}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 end-3 size-4 -translate-y-1/2 text-stone-400" />
      </div>
    </FieldShell>
  )
})

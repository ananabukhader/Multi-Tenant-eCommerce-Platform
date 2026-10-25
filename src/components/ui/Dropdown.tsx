import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

export interface DropdownItem {
  label: string
  icon?: ReactNode
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
}

interface DropdownProps {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  items: DropdownItem[]
  align?: 'left' | 'right'
  header?: ReactNode
}

export function Dropdown({ trigger, items, align = 'right', header }: DropdownProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative inline-flex">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div
          role="menu"
          className={cn(
            'absolute top-full z-50 mt-2 min-w-48 animate-pop rounded-2xl border border-line bg-surface p-1.5 shadow-lift',
            align === 'right' ? 'end-0' : 'start-0',
          )}
        >
          {header && <div className="border-b border-line px-3 pt-1.5 pb-2.5 mb-1">{header}</div>}
          {items.map((item) => (
            <button
              key={item.label}
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false)
                item.onSelect()
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start text-sm transition disabled:opacity-40 [&>svg]:size-4',
                item.danger ? 'text-red-600 hover:bg-red-50' : 'text-ink hover:bg-stone-100',
              )}
            >
              {item.icon}
              {t(item.label)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

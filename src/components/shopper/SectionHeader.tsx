import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

export function SectionHeader({ title, description, action, className }: { title: string; description?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div>
        <h2 className="text-2xl font-semibold text-ink sm:text-[28px]">{t(title)}</h2>
        {description && <p className="mt-1.5 max-w-xl text-[15px] text-muted">{t(description)}</p>}
      </div>
      {action}
    </div>
  )
}

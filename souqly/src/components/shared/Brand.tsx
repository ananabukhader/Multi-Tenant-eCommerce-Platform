import { Link } from 'react-router-dom'
import type { CSSProperties } from 'react'
import type { Store } from '@/types'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

/** Striped market awning — the visual signature of Souqly’s storefronts. */
export function Awning({ color, className, stripe = 14 }: { color: string; className?: string; stripe?: number }) {
  const style: CSSProperties = {
    backgroundImage: `repeating-linear-gradient(90deg, ${color} 0 ${stripe}px, color-mix(in srgb, ${color} 12%, white) ${stripe}px ${stripe * 2}px)`,
  }
  const scallop: CSSProperties = {
    backgroundImage: `radial-gradient(circle at ${stripe / 2}px 0, ${color} ${stripe / 2}px, transparent ${stripe / 2 + 0.5}px), radial-gradient(circle at ${stripe * 1.5}px 0, color-mix(in srgb, ${color} 12%, white) ${stripe / 2}px, transparent ${stripe / 2 + 0.5}px)`,
    backgroundSize: `${stripe * 2}px ${stripe / 2 + 1}px`,
    height: stripe / 2 + 1,
  }
  return (
    <div className={cn('w-full', className)} aria-hidden>
      <div className="h-full" style={style} />
      <div style={scallop} />
    </div>
  )
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--color-brand-700)" />
      <path d="M6 10.5h20v3.2a3.33 3.33 0 0 1-6.66 0 3.34 3.34 0 0 1-6.68 0A3.33 3.33 0 0 1 6 13.7z" fill="#fff" />
      <path d="M12.66 10.5h6.68v3.2a3.34 3.34 0 0 1-6.68 0z" fill="var(--color-brand-200)" />
      <rect x="9" y="18.5" width="14" height="7.5" rx="1.6" fill="#fff" opacity=".9" />
    </svg>
  )
}

export function Logo({ to = '/', className, label = 'Souqly', suffix }: { to?: string; className?: string; label?: string; suffix?: string }) {
  return (
    <Link to={to} className={cn('flex items-center gap-2.5 rounded-lg', className)} aria-label={`${label} home`}>
      <LogoMark />
      <span className="font-display text-[19px] font-semibold tracking-tight text-ink">{t(label)}</span>
      {suffix && <span className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[11px] font-medium text-muted">{suffix}</span>}
    </Link>
  )
}

const logoSizes = { sm: 'size-8 text-[11px] rounded-lg', md: 'size-11 text-sm rounded-xl', lg: 'size-16 text-xl rounded-2xl', xl: 'size-20 text-2xl rounded-[22px]' }

export function StoreLogo({ store, size = 'md', className }: { store: Pick<Store, 'color' | 'monogram' | 'name'>; size?: keyof typeof logoSizes; className?: string }) {
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center font-display font-semibold tracking-tight text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.12)]', logoSizes[size], className)}
      style={{ backgroundColor: store.color }}
      aria-label={t('{name} logo', { name: store.name })}
      role="img"
    >
      {store.monogram}
    </span>
  )
}

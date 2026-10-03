import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { stores } from '@/data/stores'
import { Awning, Logo, StoreLogo } from '@/components/shared/Brand'
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher'
import { t } from '@/i18n'

interface AuthLayoutProps {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12 lg:px-16">
        <div className="flex items-center justify-between">
          <Logo />
          <LanguageSwitcher />
        </div>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-12 animate-page">
          <h1 className="text-[32px] leading-tight font-semibold text-ink">{title}</h1>
          <p className="mt-2 text-[15px] text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-center text-sm text-muted">{footer}</div>}
        </div>
        <p className="text-xs text-muted">
          <Link to="/" className="hover:text-ink">{t("Back to the marketplace")}</Link>
        </p>
      </div>

      <aside className="relative hidden overflow-hidden bg-brand-950 lg:block" aria-hidden>
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '22px 22px' }} />
        <div className="relative flex h-full flex-col justify-between p-14">
          <div className="max-w-md">
            <p className="font-display text-[34px] leading-[1.1] font-semibold text-white">
              {t("Your store, your customers, your numbers.")}
            </p>
            <p className="mt-4 text-[15px] leading-relaxed text-brand-200">
              {t("Every Souqly merchant runs a private workspace. Orders, products and sales stay inside your store — no other seller can see them.")}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {stores.slice(0, 4).map((s, i) => (
              <div key={s.id} className="overflow-hidden rounded-2xl bg-white/[0.06] ring-1 ring-white/10" style={{ transform: `translateY(${i % 2 ? 24 : 0}px)` }}>
                <Awning color={s.color} className="h-4" stripe={12} />
                <div className="flex items-center gap-3 p-4">
                  <StoreLogo store={s} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{t(s.name)}</p>
                    <p className="truncate text-xs text-brand-300">{t(s.category)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <p className="text-sm text-brand-300">{t("Used by 8 independent stores in this demo.")}</p>
        </div>
      </aside>
    </div>
  )
}

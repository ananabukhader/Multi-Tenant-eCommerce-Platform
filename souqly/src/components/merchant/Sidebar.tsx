import { NavLink, useNavigate } from 'react-router-dom'
import { BarChart3, ExternalLink, LayoutDashboard, LogOut, Package, Settings, ShoppingCart } from 'lucide-react'
import type { Store } from '@/types'
import { useAuth } from '@/context/AuthContext'
import { LogoMark, StoreLogo } from '@/components/shared/Brand'
import { cn, initials } from '@/lib/utils'
import { t } from '@/i18n'

export const merchantNav = [
  { to: '/merchant/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/merchant/orders', label: 'Orders', icon: ShoppingCart, badgeKey: 'pending' as const },
  { to: '/merchant/products', label: 'Products', icon: Package },
  { to: '/merchant/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/merchant/settings', label: 'Settings', icon: Settings },
]

interface SidebarProps {
  store: Store | null
  pendingCount?: number
  onNavigate?: () => void
}

export function SidebarContent({ store, pendingCount = 0, onNavigate }: SidebarProps) {
  const { session, logout } = useAuth()
  const navigate = useNavigate()

  return (
    <div className="flex h-full flex-col bg-brand-950 text-brand-100">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <LogoMark className="size-7 [&_rect:first-child]:fill-white/10" />
        <span className="font-display text-[17px] font-semibold text-white">{t("Souqly")}</span>
        <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-200">{t("Merchant")}</span>
      </div>

      {store && (
        <div className="mx-3 mb-4 flex items-center gap-3 rounded-2xl bg-white/[0.06] p-3 ring-1 ring-white/[0.06]">
          <StoreLogo store={store} size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{t(store.name)}</p>
            <p className="truncate text-xs text-brand-300">{t(store.category)}</p>
          </div>
        </div>
      )}

      <nav className="flex-1 space-y-0.5 px-3" aria-label={t("Merchant")}>
        {merchantNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                isActive ? 'bg-white text-brand-950 shadow-sm' : 'text-brand-200 hover:bg-white/[0.07] hover:text-white',
              )
            }
          >
            {({ isActive }) => (
              <>
                <item.icon className={cn('size-[18px]', isActive ? 'text-brand-700' : 'text-brand-300 group-hover:text-white')} />
                {t(item.label)}
                {item.badgeKey && pendingCount > 0 && (
                  <span className={cn('ms-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums', isActive ? 'bg-brand-100 text-brand-800' : 'bg-white/10 text-white')}>
                    {pendingCount}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="space-y-0.5 border-t border-white/[0.07] p-3">
        {store && (
          <a
            href={`/store/${store.slug}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-brand-200 transition hover:bg-white/[0.07] hover:text-white"
          >
            <ExternalLink className="size-[18px] text-brand-300" />
            {t("View storefront")}
          </a>
        )}
        {session && (
          <div className="flex items-center gap-3 rounded-xl px-3 py-2.5">
            <span className="flex size-8 items-center justify-center rounded-full bg-brand-700 text-xs font-semibold text-white">{initials(session.name)}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{session.name}</p>
              <p className="truncate text-xs text-brand-300">{session.email}</p>
            </div>
            <button
              onClick={() => {
                logout()
                navigate('/merchant/login')
              }}
              className="rounded-lg p-2 text-brand-300 transition hover:bg-white/10 hover:text-white"
              aria-label={t("Log out")}
              title={t("Log out")}
            >
              <LogOut className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function Sidebar(props: SidebarProps) {
  return (
    <aside className="fixed inset-y-0 start-0 z-30 hidden w-64 lg:block">
      <SidebarContent {...props} />
    </aside>
  )
}

export function MobileSidebar({ open, onClose, ...props }: SidebarProps & { open: boolean; onClose: () => void }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="absolute inset-0 animate-fade bg-stone-900/40" onClick={onClose} />
      <div className="absolute inset-y-0 start-0 w-72 max-w-[85%] animate-drawer rtl:animate-drawer-rtl shadow-pop">
        <SidebarContent {...props} onNavigate={onClose} />
      </div>
    </div>
  )
}

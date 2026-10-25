import { useEffect, useState } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { Bell, ExternalLink, Menu } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { merchantService } from '@/services/api'
import { useAsync } from '@/hooks/useAsync'
import { MobileSidebar, Sidebar, merchantNav } from '@/components/merchant/Sidebar'
import { StoreLogo } from '@/components/shared/Brand'
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher'
import { buttonClasses } from '@/components/ui'
import { STORE_UPDATED_EVENT } from '@/lib/events'
import { t } from '@/i18n'

export function MerchantLayout() {
  const { session } = useAuth()
  const location = useLocation()
  const [drawer, setDrawer] = useState(false)

  const { data: store, reload: reloadStore } = useAsync(() => (session ? merchantService.getStore() : Promise.resolve(null)), [session?.storeId])
  const { data: pending } = useAsync(
    () => (session ? merchantService.orders.list({ status: 'pending', pageSize: 1 }).then((r) => r.counts.pending) : Promise.resolve(0)),
    [session?.storeId, location.pathname],
  )

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  // Settings page announces profile changes so the sidebar refreshes immediately.
  useEffect(() => {
    window.addEventListener(STORE_UPDATED_EVENT, reloadStore)
    return () => window.removeEventListener(STORE_UPDATED_EVENT, reloadStore)
  }, [reloadStore])

  if (!session) return <Navigate to="/merchant/login" replace state={{ from: location.pathname }} />

  const current = merchantNav.find((n) => location.pathname.startsWith(n.to))

  return (
    <div className="min-h-dvh bg-canvas">
      <Sidebar store={store} pendingCount={pending ?? 0} />
      <MobileSidebar open={drawer} onClose={() => setDrawer(false)} store={store} pendingCount={pending ?? 0} />

      <div className="lg:ps-64">
        <header className="sticky top-0 z-20 border-b border-line/80 bg-canvas/85 backdrop-blur-xl">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-10">
            <button className="-ms-2 rounded-lg p-2 lg:hidden" onClick={() => setDrawer(true)} aria-label={t("Open navigation")}>
              <Menu className="size-5" />
            </button>
            {store && (
              <div className="flex items-center gap-2.5 lg:hidden">
                <StoreLogo store={store} size="sm" />
                <span className="font-display font-semibold">{current ? t(current.label) : store.name}</span>
              </div>
            )}
            <p className="hidden text-sm text-muted lg:block">
              {store?.name} <span className="mx-1.5 text-stone-300">/</span> <span className="font-medium text-ink">{t(current?.label ?? "Dashboard")}</span>
            </p>
            <div className="ms-auto flex items-center gap-2">
              {store && (
                <Link to={`/store/${store.slug}`} className={buttonClasses('outline', 'sm', 'max-sm:hidden')}>
                  <ExternalLink className="size-3.5" /> {t("Storefront")}
                </Link>
              )}
              <LanguageSwitcher compact />
              <button className="relative rounded-xl p-2.5 text-ink transition hover:bg-stone-100" aria-label={t("Notifications")}>
                <Bell className="size-[18px]" />
                {(pending ?? 0) > 0 && <span className="absolute top-2 end-2 size-2 rounded-full bg-brand-600 ring-2 ring-canvas" />}
              </button>
            </div>
          </div>
        </header>
        <main key={location.pathname} className="mx-auto max-w-[1400px] animate-page px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

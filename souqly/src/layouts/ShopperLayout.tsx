import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Navbar } from '@/components/shopper/Navbar'
import { Footer } from '@/components/shopper/Footer'
import { t } from '@/i18n'

export function ShopperLayout() {
  const { pathname } = useLocation()
  useEffect(() => {
    // Block body: newer browsers return a Promise from scrollTo, which must not be used as an effect cleanup.
    window.scrollTo({ top: 0 })
  }, [pathname])
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-white">
        {t("Skip to content")}
      </a>
      <Navbar />
      <main id="main" key={pathname} className="flex-1 animate-page">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}

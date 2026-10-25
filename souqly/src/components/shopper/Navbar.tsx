import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Menu, Package, Search, ShoppingBag, Store as StoreIcon, User, X, LayoutDashboard } from 'lucide-react'
import { useCart } from '@/context/CartContext'
import { customers, CURRENT_CUSTOMER_ID } from '@/data/customers'
import { Logo } from '@/components/shared/Brand'
import { SearchBar } from '@/components/shared/SearchBar'
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher'
import { Dropdown } from '@/components/ui'
import { cn, initials } from '@/lib/utils'
import { t } from '@/i18n'

const links = [
  { to: '/stores', label: 'Stores' },
  { to: '/search?q=new', label: 'New in' },
  { to: '/orders', label: 'Orders' },
]

export function Navbar() {
  const { count } = useCart()
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const me = customers.find((c) => c.id === CURRENT_CUSTOMER_ID)!
  const searchQ = new URLSearchParams(location.search).get('q') ?? ''

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname, location.search])

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-surface/85 backdrop-blur-xl">
      <div className="container-page flex h-16 items-center gap-4 lg:gap-8">
        <button className="-ms-2 rounded-lg p-2 text-ink lg:hidden" onClick={() => setMobileOpen(true)} aria-label={t("Open menu")}>
          <Menu className="size-5" />
        </button>
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex" aria-label={t("Main")}>
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                cn('rounded-lg px-3 py-2 text-sm font-medium transition', isActive && !l.to.includes('?') ? 'text-ink' : 'text-muted hover:text-ink')
              }
            >
              {t(l.label)}
            </NavLink>
          ))}
        </nav>

        <SearchBar className="hidden max-w-md flex-1 md:block" initialQuery={location.pathname === '/search' ? searchQ : ''} />

        <div className="ms-auto flex items-center gap-1 md:ms-0">
          <Link to="/search" className="rounded-xl p-2 text-ink transition hover:bg-stone-100 md:hidden" aria-label={t("Search")}>
            <Search className="size-5" />
          </Link>
          <Link to="/merchant/login" className="me-1 hidden rounded-lg px-3 py-2 text-sm font-medium text-muted transition hover:text-ink xl:block">
            {t("Sell on Souqly")}
          </Link>
          <LanguageSwitcher compact />
          <Link to="/cart" className="relative rounded-xl p-2.5 text-ink transition hover:bg-stone-100" aria-label={`Cart, ${count} items`}>
            <ShoppingBag className="size-5" />
            {count > 0 && (
              <span key={count} className="absolute top-1 end-1 flex min-w-[18px] animate-pop items-center justify-center rounded-full bg-brand-700 px-1 text-[10px] leading-[18px] font-semibold text-white">
                {count}
              </span>
            )}
          </Link>
          <div className="max-sm:hidden">
          <Dropdown
            header={
              <div>
                <p className="text-sm font-semibold text-ink">{me.name}</p>
                <p className="text-xs text-muted">{me.email}</p>
              </div>
            }
            items={[
              { label: t("My orders"), icon: <Package />, onSelect: () => navigate('/orders') },
              { label: t("Browse stores"), icon: <StoreIcon />, onSelect: () => navigate('/stores') },
              { label: t("Merchant sign in"), icon: <LayoutDashboard />, onSelect: () => navigate('/merchant/login') },
            ]}
            trigger={({ toggle, open }) => (
              <button onClick={toggle} aria-expanded={open} aria-label={t("Account menu")} className="ms-1 flex size-9 items-center justify-center rounded-full bg-brand-100 text-[13px] font-semibold text-brand-800 ring-2 ring-transparent transition hover:ring-brand-200">
                {initials(me.name)}
              </button>
            )}
          />
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade bg-stone-900/30" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 start-0 flex w-[86%] max-w-sm animate-drawer rtl:animate-drawer-rtl flex-col bg-surface shadow-pop">
            <div className="flex h-16 items-center justify-between border-b border-line px-4">
              <Logo />
              <button className="rounded-lg p-2" onClick={() => setMobileOpen(false)} aria-label={t("Close menu")}><X className="size-5" /></button>
            </div>
            <div className="p-4">
              <SearchBar suggestions={false} onSubmitted={() => setMobileOpen(false)} />
            </div>
            <nav className="flex flex-col px-2" aria-label={t("Mobile")}>
              {[{ to: '/', label: t("Home"), icon: StoreIcon }, { to: '/stores', label: t("All stores"), icon: StoreIcon }, { to: '/cart', label: t("Cart"), icon: ShoppingBag }, { to: '/orders', label: t("My orders"), icon: Package }].map((l) => (
                <NavLink key={l.to} to={l.to} end className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-3 text-[15px] font-medium', isActive ? 'bg-stone-100 text-ink' : 'text-stone-700')}>
                  <l.icon className="size-[18px] text-muted" />
                  {t(l.label)}
                </NavLink>
              ))}
            </nav>
            <div className="mt-auto border-t border-line p-4">
              <Link to="/merchant/login" className="flex items-center gap-3 rounded-2xl bg-brand-50 p-4">
                <span className="flex size-10 items-center justify-center rounded-xl bg-brand-700 text-white"><User className="size-5" /></span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{t("Sell on Souqly")}</span>
                  <span className="block text-xs text-muted">{t("Sign in to your merchant dashboard")}</span>
                </span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}

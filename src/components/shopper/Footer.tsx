import { Link } from 'react-router-dom'
import { LogoMark } from '@/components/shared/Brand'
import { t } from '@/i18n'

const columns = [
  { title: 'Shop', links: [{ label: 'All stores', to: '/stores' }, { label: 'Search', to: '/search' }, { label: 'Cart', to: '/cart' }, { label: 'My orders', to: '/orders' }] },
  { title: 'Sell', links: [{ label: 'Open a store', to: '/merchant/register' }, { label: 'Merchant sign in', to: '/merchant/login' }, { label: 'Dashboard', to: '/merchant/dashboard' }] },
  { title: 'Popular stores', links: [{ label: 'TechZone', to: '/store/techzone' }, { label: 'Maison Linen', to: '/store/maison-linen' }, { label: 'Roast Republic', to: '/store/roast-republic' }] },
]

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line bg-surface">
      <div className="container-page grid gap-12 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="max-w-xs">
          <div className="flex items-center gap-2.5">
            <LogoMark />
            <span className="font-display text-lg font-semibold">{t("Souqly")}</span>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-muted">
            {t("A marketplace of independent shops. Each store runs its own catalogue, prices and orders — you check out once.")}
          </p>
        </div>
        {columns.map((col) => (
          <div key={t(col.title)}>
            <h3 className="font-sans text-sm font-semibold text-ink">{t(col.title)}</h3>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={t(l.label)}>
                  <Link to={l.to} className="text-sm text-muted transition hover:text-ink">{t(l.label)}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="container-page flex flex-col gap-2 py-6 text-[13px] text-muted sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} {t("Souqly. University project demo with mock data.")}</p>
          <p>{t("Prices in USD. Payments are simulated.")}</p>
        </div>
      </div>
    </footer>
  )
}

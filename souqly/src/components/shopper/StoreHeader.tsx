import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { BadgeCheck, MapPin, Search, Truck, Users } from 'lucide-react'
import type { Store } from '@/types'
import { Awning, StoreLogo } from '@/components/shared/Brand'
import { Rating } from '@/components/shared/Rating'
import { StoreCover } from '@/components/shared/ProductImage'
import { cn, formatNumber } from '@/lib/utils'
import { t } from '@/i18n'

interface StoreHeaderProps {
  store: Store
  compact?: boolean
}

/** The independent store’s own masthead and navigation, shown on every store page. */
export function StoreHeader({ store, compact }: StoreHeaderProps) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const base = `/store/${store.slug}`

  const submit = (e: FormEvent) => {
    e.preventDefault()
    navigate(`${base}/products${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
  }

  return (
    <div className="border-b border-line bg-surface">
      <div style={{ backgroundColor: store.tint }}>
        <Awning color={store.color} className="relative z-10 h-5" stripe={16} />
        {!compact && (
          <>
            <div className="relative -mt-2 h-36 sm:h-52 lg:h-60">
              <StoreCover src={store.coverImage} color={store.color} />
            </div>
            <div className="container-page relative flex flex-col gap-5 pb-8 md:flex-row md:items-end md:justify-between">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-5">
                <StoreLogo store={store} size="xl" className="-mt-10 shadow-lift ring-4 ring-white max-sm:size-16 max-sm:text-xl sm:-mt-12" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-semibold text-ink sm:text-4xl">{store.name}</h1>
                    <BadgeCheck className="size-5" style={{ color: store.color }} aria-label={t("Verified store")} />
                  </div>
                  <p className="mt-1.5 max-w-xl text-[15px] text-stone-700">{t(store.tagline)}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-stone-600">
                    <Rating value={store.rating} count={store.reviewCount} />
                    <span className="flex items-center gap-1"><Users className="size-3.5" />{formatNumber(store.followers)} {t("followers")}</span>
                    <span className="flex items-center gap-1"><MapPin className="size-3.5" />{t(store.location)}</span>
                    <span className="flex items-center gap-1"><Truck className="size-3.5" />{t(store.shippingNote)}</span>
                  </div>
                </div>
              </div>
              <span className="w-fit rounded-full bg-white/70 px-3 py-1 text-xs font-medium text-stone-700 ring-1 ring-black/5">{t(store.category)}</span>
            </div>
          </>
        )}
      </div>
      <div className="container-page flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          {compact && (
            <Link to={base} className="flex shrink-0 items-center gap-2.5 pe-2">
              <StoreLogo store={store} size="sm" />
              <span className="font-display text-[15px] font-semibold">{t(store.name)}</span>
            </Link>
          )}
          <nav className="-mx-1 flex gap-1 overflow-x-auto scrollbar-none" aria-label={`${t(store.name)} navigation`}>
            <NavLink to={base} end className={({ isActive }) => storeTab(isActive)}>{t("Home")}</NavLink>
            <NavLink to={`${base}/products`} end className={({ isActive }) => storeTab(isActive)}>{t("All products")}</NavLink>
            {store.productCategories.slice(0, 4).map((c) => (
              <Link key={c} to={`${base}/products?category=${encodeURIComponent(c)}`} className={storeTab(false)}>{t(c)}</Link>
            ))}
          </nav>
        </div>
        <form onSubmit={submit} role="search" className="relative w-full md:w-64">
          <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-stone-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('Search {name}', { name: store.name })}
            aria-label={t('Search {name}', { name: store.name })}
            className="h-9 w-full rounded-lg border border-line bg-canvas pe-3 ps-9 text-sm transition focus:border-brand-500 focus:bg-surface focus:ring-4 focus:ring-brand-500/12 focus:outline-none"
          />
        </form>
      </div>
    </div>
  )
}

function storeTab(active: boolean) {
  return cn('shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition', active ? 'bg-stone-100 text-ink' : 'text-muted hover:text-ink')
}

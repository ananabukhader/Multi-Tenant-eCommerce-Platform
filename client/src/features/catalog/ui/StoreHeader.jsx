import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { BadgeCheck, Coins, Search } from 'lucide-react';
import { cn } from './utils.js';
import { storeLook } from './media.js';
import { t } from './i18n.js';
import { Awning, StoreLogo } from './Brand.jsx';
import { StoreCover } from './ProductImage.jsx';

function storeTab(active) {
  return cn('shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition', active ? 'bg-stone-100 text-ink' : 'text-muted hover:text-ink');
}

/**
 * The store's own masthead and navigation. `store` = { id, name, slug, currency?, description? }.
 * `categories` are the store's aisles (taken from its products). Searching goes to the search page,
 * limited to this store.
 */
export function StoreHeader({ store, categories = [], compact }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const look = storeLook(store);
  const base = `/stores/${store.slug}`;

  const submit = (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    navigate(`/search?q=${encodeURIComponent(q.trim())}&storeId=${store.id}`);
  };

  return (
    <div className="sq-bleed border-b border-line bg-surface">
      <div style={{ backgroundColor: look.tint }}>
        <Awning color={look.color} className="relative z-10 h-5" stripe={16} />
        {!compact && (
          <>
            <div className="relative -mt-2 h-36 sm:h-52 lg:h-60">
              <StoreCover src={look.cover} color={look.color} />
            </div>
            <div className="sq-bleed-inner relative flex flex-col gap-5 pb-8 md:flex-row md:items-end md:justify-between">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-5">
                <StoreLogo store={store} size="xl" className="-mt-10 shadow-lift ring-4 ring-white max-sm:size-16 max-sm:text-xl sm:-mt-12" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-semibold text-ink sm:text-4xl">{store.name}</h1>
                    <BadgeCheck className="size-5" style={{ color: look.color }} aria-label={t('Verified store')} />
                  </div>
                  <p className="mt-1.5 max-w-xl text-[15px] text-stone-700">{store.description || t('An independent store on Souqly with its own catalogue and prices.')}</p>
                  {store.currency && (
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-stone-600">
                      <span className="flex items-center gap-1"><Coins className="size-3.5" />{t('Prices in {c}', { c: store.currency })}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      <div className="sq-bleed-inner flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          {compact && (
            <Link to={base} className="flex shrink-0 items-center gap-2.5 pe-2">
              <StoreLogo store={store} size="sm" />
              <span className="font-display text-[15px] font-semibold">{store.name}</span>
            </Link>
          )}
          <nav className="-mx-1 flex gap-1 overflow-x-auto scrollbar-none" aria-label={t('{name} navigation', { name: store.name })}>
            <NavLink to={base} end className={({ isActive }) => storeTab(isActive)}>{t('Store home')}</NavLink>
            <NavLink to={`${base}/products`} end className={({ isActive }) => storeTab(isActive)}>{t('All products')}</NavLink>
            {categories.slice(0, 4).map((c) => (
              <Link key={c} to={`${base}/products?category=${encodeURIComponent(c)}`} className={storeTab(false)}>{t(c)}</Link>
            ))}
          </nav>
        </div>
        <form onSubmit={submit} role="search" className="relative w-full md:w-64">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('Search {name}', { name: store.name })}
            aria-label={t('Search {name}', { name: store.name })}
            className="h-9 w-full rounded-lg border border-line bg-canvas ps-9 pe-3 text-sm transition focus:border-brand-500 focus:bg-surface focus:ring-4 focus:ring-brand-500/12 focus:outline-none"
          />
        </form>
      </div>
    </div>
  );
}

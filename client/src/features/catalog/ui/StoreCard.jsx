import { Link } from 'react-router-dom';
import { Coins } from 'lucide-react';
import { storeLook } from './media.js';
import { t } from './i18n.js';
import { buttonClasses } from './ui.jsx';
import { Awning, StoreLogo } from './Brand.jsx';
import { StoreCover } from './ProductImage.jsx';

/** Card for a store summary { id, name, slug } (currency shown when known). */
export function StoreCard({ store }) {
  const look = storeLook(store);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-3xl border border-line bg-surface transition duration-300 hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-lift">
      <div className="relative h-32" style={{ backgroundColor: look.tint }}>
        <StoreCover src={look.cover} color={look.color} className="transition duration-500 group-hover:scale-[1.03]" />
        <Awning color={look.color} className="absolute inset-x-0 top-0 h-6" />
        <StoreLogo store={store} size="lg" className="absolute start-5 -bottom-7 ring-4 ring-surface" />
      </div>
      <div className="flex flex-1 flex-col px-5 pt-10 pb-5">
        <h3 className="text-lg font-semibold text-ink">
          <Link to={`/stores/${store.slug}`} className="after:absolute after:inset-0">{store.name}</Link>
        </h3>
        <p className="mt-0.5 text-[13px] text-muted">{t('Independent store')}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <span className="flex items-center gap-1 text-[13px] whitespace-nowrap text-muted">
            {store.currency && <><Coins className="size-3.5" />{t('Prices in {c}', { c: store.currency })}</>}
          </span>
          <span className={buttonClasses('outline', 'sm', 'pointer-events-none relative z-10 group-hover:border-ink group-hover:bg-ink group-hover:text-white')}>{t('View store')}</span>
        </div>
      </div>
    </article>
  );
}

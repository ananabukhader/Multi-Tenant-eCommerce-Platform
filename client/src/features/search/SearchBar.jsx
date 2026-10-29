import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Store as StoreIcon, X } from 'lucide-react';
import { cn, formatPrice } from '../catalog/ui/utils.js';
import { t } from '../catalog/ui/i18n.js';
import { useDebounce } from '../catalog/ui/hooks.js';
import { ProductImage } from '../catalog/ui/ProductImage.jsx';
import { searchProducts } from './searchApi.js';

/** Search field with instant product suggestions from Elasticsearch. Submitting opens /search?q=… */
export function SearchBar({ initialQuery = '', size = 'md', placeholder, className, autoFocus, extraParams = '' }) {
  const [q, setQ] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState([]);
  const navigate = useNavigate();
  const ref = useRef(null);
  const debounced = useDebounce(q.trim(), 180);

  useEffect(() => { setQ(initialQuery); }, [initialQuery]);

  useEffect(() => {
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    if (debounced.length < 2) { setHits([]); return undefined; }
    let alive = true;
    searchProducts({ q: debounced, size: 5 })
      .then((r) => { if (alive) setHits(r.items); })
      .catch(() => { if (alive) setHits([]); });
    return () => { alive = false; };
  }, [debounced]);

  const submit = (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    setOpen(false);
    navigate(`/search?q=${encodeURIComponent(q.trim())}${extraParams}`);
  };

  const go = (to) => {
    setOpen(false);
    navigate(to);
  };

  const showPanel = open && debounced.length > 1 && hits.length > 0;

  return (
    <form ref={ref} role="search" onSubmit={submit} className={cn('relative', className)}>
      <Search className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2 text-stone-400', size === 'lg' ? 'start-5 size-5' : 'start-3.5 size-4')} />
      <input
        value={q}
        autoFocus={autoFocus}
        maxLength={100}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder ?? t('Search products')}
        aria-label={t('Search')}
        className={cn(
          'w-full border border-line bg-surface text-ink transition placeholder:text-stone-400 hover:border-stone-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/12 focus:outline-none',
          size === 'lg' ? 'h-14 rounded-2xl ps-13 pe-32 text-base shadow-soft' : 'h-10 rounded-xl ps-10 pe-9 text-sm',
        )}
      />
      {q && size === 'md' && (
        <button type="button" onClick={() => setQ('')} className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-stone-400 hover:text-ink" aria-label={t('Clear search')}>
          <X className="size-3.5" />
        </button>
      )}
      {size === 'lg' && (
        <button type="submit" className="absolute end-2 top-1/2 h-10 -translate-y-1/2 rounded-xl bg-brand-700 px-5 text-sm font-medium text-white transition hover:bg-brand-800">
          {t('Search')}
        </button>
      )}

      {showPanel && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 animate-pop overflow-hidden rounded-2xl border border-line bg-surface text-start shadow-lift">
          <div className="p-2">
            <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted">{t('Products')}</p>
            {hits.map((p) => (
              <button key={p.id} type="button" onClick={() => go(`/products/${p.id}`)} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-start hover:bg-stone-50">
                <ProductImage product={p} className="size-9 shrink-0 rounded-lg" width={120} />
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{p.title}</span>
                <span className="text-sm text-muted tabular-nums">{formatPrice(p.price, p.currency)}</span>
              </button>
            ))}
          </div>
          <button type="submit" className="flex w-full items-center gap-2 border-t border-line bg-stone-50/60 px-4 py-2.5 text-sm text-muted hover:text-ink">
            <StoreIcon className="size-4" /> {t('See all results for “{q}”', { q: q.trim() })}
          </button>
        </div>
      )}
    </form>
  );
}

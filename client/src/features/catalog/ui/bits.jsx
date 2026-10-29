// Small shared pieces: price, stock label, quantity, breadcrumbs, section header, category name.
import { Link } from 'react-router-dom';
import { ChevronRight, Minus, Plus } from 'lucide-react';
import { cn, formatPrice } from './utils.js';
import { t } from './i18n.js';

const priceSizes = { sm: 'text-[15px]', md: 'text-lg', lg: 'text-3xl font-display' };

export function PriceDisplay({ price, currency, size = 'sm', className }) {
  return (
    <div className={cn('flex flex-wrap items-baseline gap-x-2 gap-y-1', className)}>
      <span className={cn('font-semibold text-ink tabular-nums', priceSizes[size])}>{formatPrice(price, currency)}</span>
    </div>
  );
}

/** Stock wording. Cards only know inStock; the detail page knows the exact quantity. */
export function StockLabel({ inStock, stockQty, className }) {
  if (!inStock || stockQty === 0) return <span className={cn('text-xs font-medium text-stone-500', className)}>{t('Out of stock')}</span>;
  if (stockQty != null && stockQty <= 5) return <span className={cn('text-xs font-medium text-amber-700', className)}>{t('Only {n} left', { n: stockQty })}</span>;
  return <span className={cn('text-xs font-medium text-emerald-700', className)}>{t('In stock')}</span>;
}

export function QuantitySelector({ value, onChange, max = 99, min = 1 }) {
  const btn = 'flex size-11 items-center justify-center text-ink transition hover:bg-stone-100 disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <div className="inline-flex items-center rounded-xl border border-line bg-surface">
      <button type="button" className={cn(btn, 'rounded-s-xl')} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={t('Decrease quantity')}>
        <Minus className="size-3.5" />
      </button>
      <span className="w-10 text-center font-medium tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className={cn(btn, 'rounded-e-xl')} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={t('Increase quantity')}>
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

export function Breadcrumbs({ items, className }) {
  return (
    <nav aria-label={t('Breadcrumb')} className={cn('text-[13px]', className)}>
      <ol className="flex flex-wrap items-center gap-1.5 text-muted">
        {items.map((c, i) => (
          <li key={`${c.label}-${i}`} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="size-3.5 text-stone-300 rtl:-scale-x-100" />}
            {c.to && i < items.length - 1 ? (
              <Link to={c.to} className="transition hover:text-ink">{c.label}</Link>
            ) : (
              <span className="max-w-[16rem] truncate font-medium text-ink" aria-current="page">{c.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function SectionHeader({ title, description, action, className }) {
  return (
    <div className={cn('mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div>
        <h2 className="text-2xl font-semibold text-ink sm:text-[28px]">{title}</h2>
        {description && <p className="mt-1.5 max-w-xl text-[15px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** Translated category name (category values stay English in URLs and API calls). */
export const categoryLabel = (name) => t(name);

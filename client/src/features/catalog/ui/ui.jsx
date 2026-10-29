// Buttons, fields, tabs, states and pagination of the storefront design.
import { forwardRef, useId } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ChevronDown, ChevronLeft, ChevronRight, Loader2, RotateCw } from 'lucide-react';
import { cn } from './utils.js';
import { t } from './i18n.js';

const variants = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 shadow-[inset_0_1px_0_rgb(255_255_255/0.15),0_1px_2px_rgb(29_28_71/0.3)]',
  dark: 'bg-ink text-white hover:bg-stone-800 shadow-[inset_0_1px_0_rgb(255_255_255/0.1)]',
  secondary: 'bg-brand-50 text-brand-800 hover:bg-brand-100',
  outline: 'border border-line bg-surface text-ink hover:border-stone-300 hover:bg-stone-50 shadow-[0_1px_2px_rgb(26_26_31/0.04)]',
  ghost: 'text-ink hover:bg-stone-100',
};

const sizes = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-6 text-[15px] gap-2 rounded-xl',
};

export function buttonClasses(variant = 'primary', size = 'md', className) {
  return cn(
    'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-all duration-150 select-none',
    'active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
    variants[variant],
    sizes[size],
    className,
  );
}

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading, leftIcon, rightIcon, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} className={buttonClasses(variant, size, className)} {...rest}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
});

export function ButtonLink({ variant = 'primary', size = 'md', leftIcon, rightIcon, className, children, ...rest }) {
  return (
    <Link className={buttonClasses(variant, size, className)} {...rest}>
      {leftIcon}
      {children}
      {rightIcon}
    </Link>
  );
}

const tones = {
  neutral: 'bg-stone-100 text-stone-700 ring-stone-200/70',
  brand: 'bg-brand-50 text-brand-700 ring-brand-200/60',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
  warning: 'bg-amber-50 text-amber-800 ring-amber-200/80',
};

export function Badge({ tone = 'neutral', children, className }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset', tones[tone], className)}>
      {children}
    </span>
  );
}

export const fieldBase =
  'w-full rounded-xl border border-line bg-surface text-sm text-ink placeholder:text-stone-400 shadow-[0_1px_2px_rgb(26_26_31/0.03)] transition ' +
  'hover:border-stone-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/12';

export const Input = forwardRef(function Input({ leftIcon, className, containerClassName, id, ...rest }, ref) {
  const autoId = useId();
  return (
    <div className={cn('relative', containerClassName)}>
      {leftIcon && <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-stone-400 [&>svg]:size-4">{leftIcon}</span>}
      <input ref={ref} id={id ?? autoId} className={cn(fieldBase, 'h-11 px-3.5', !!leftIcon && 'ps-10', className)} {...rest} />
    </div>
  );
});

export const Select = forwardRef(function Select({ options, className, containerClassName, size = 'md', ...rest }, ref) {
  return (
    <div className={cn('relative', containerClassName)}>
      <select
        ref={ref}
        className={cn(fieldBase, 'appearance-none ps-3.5 pe-9', size === 'sm' ? 'h-9 rounded-lg text-[13px]' : 'h-11', className)}
        {...rest}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
    </div>
  );
});

/** Pill-style segmented control. */
export function Segmented({ items, value, onChange, className, size = 'md' }) {
  return (
    <div role="tablist" className={cn('inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-stone-100 p-1 scrollbar-none', className)}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition',
              size === 'sm' ? 'px-2.5 py-1 text-[13px]' : 'px-3 py-1.5 text-sm',
              active ? 'bg-surface text-ink shadow-[0_1px_3px_rgb(26_26_31/0.1)]' : 'text-muted hover:text-ink',
            )}
          >
            {t(it.label)}
            {it.count != null && <span className={cn('rounded-md px-1.5 text-xs tabular-nums', active ? 'bg-stone-100 text-ink' : 'text-stone-400')}>{it.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Underline tabs for page sections. */
export function UnderlineTabs({ items, value, onChange, className }) {
  return (
    <div role="tablist" className={cn('flex gap-6 overflow-x-auto border-b border-line scrollbar-none', className)}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cn(
              '-mb-px flex shrink-0 items-center gap-2 border-b-2 pb-3 text-sm font-medium whitespace-nowrap transition',
              active ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {t(it.label)}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action, className, compact }) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-6 py-10' : 'px-6 py-20', className)}>
      <div className="relative mb-5">
        <div className="absolute inset-0 -m-3 rounded-full bg-brand-50/70" />
        <div className="relative flex size-14 items-center justify-center rounded-2xl border border-line bg-surface shadow-soft">
          <Icon className="size-6 text-brand-700" strokeWidth={1.75} />
        </div>
      </div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, message, onRetry, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-20 text-center', className)}>
      <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        <AlertCircle className="size-6" strokeWidth={1.75} />
      </div>
      <h3 className="text-base font-semibold text-ink">{title ?? t('This page didn’t load')}</h3>
      {message && <p className="mt-1.5 max-w-sm text-sm text-muted">{message}</p>}
      {onRetry && (
        <Button variant="outline" className="mt-6" onClick={onRetry} leftIcon={<RotateCw className="size-4" />}>
          {t('Try again')}
        </Button>
      )}
    </div>
  );
}

export const Skeleton = ({ className }) => <div className={cn('skeleton', className)} />;

export function ProductGridSkeleton({ count = 8, className }) {
  return (
    <div className={cn('grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[4/5] rounded-2xl" />
          <Skeleton className="mt-4 h-3 w-1/3" />
          <Skeleton className="mt-2.5 h-4 w-4/5" />
          <Skeleton className="mt-3 h-4 w-1/4" />
        </div>
      ))}
    </div>
  );
}

export function LoadingState({ label }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-sm text-muted" role="status">
      <span className="relative flex size-8">
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-brand-100 border-t-brand-700" />
      </span>
      {label ?? t('Loading')}
    </div>
  );
}

function pageList(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const list = [...new Set([1, total, current, current - 1, current + 1])].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out = [];
  list.forEach((n, i) => {
    if (i > 0 && n - list[i - 1] > 1) out.push('…');
    out.push(n);
  });
  return out;
}

/** Numbered pages, for results that know their total (search). */
export function Pagination({ page, totalPages, total, pageSize, onChange, className }) {
  if (totalPages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn = 'inline-flex size-9 items-center justify-center rounded-lg text-sm transition disabled:pointer-events-none disabled:opacity-40';
  return (
    <nav aria-label={t('Pagination')} className={cn('flex items-center justify-between gap-4', className)}>
      <p className="text-sm text-muted">
        {t('Showing')} <span className="font-medium text-ink tabular-nums">{from}–{to}</span> {t('of')} <span className="tabular-nums">{total}</span>
      </p>
      <div className="flex items-center gap-1">
        <button className={cn(btn, 'border border-line bg-surface hover:bg-stone-50')} disabled={page === 1} onClick={() => onChange(page - 1)} aria-label={t('Previous page')}>
          <ChevronLeft className="size-4 rtl:-scale-x-100" />
        </button>
        <div className="hidden items-center gap-1 sm:flex">
          {pageList(page, totalPages).map((p, i) =>
            p === '…' ? (
              <span key={`e${i}`} className="px-1 text-muted">…</span>
            ) : (
              <button key={p} onClick={() => onChange(p)} aria-current={p === page ? 'page' : undefined} className={cn(btn, p === page ? 'bg-ink font-medium text-white' : 'text-ink hover:bg-stone-100')}>
                {p}
              </button>
            ),
          )}
        </div>
        <button className={cn(btn, 'border border-line bg-surface hover:bg-stone-50')} disabled={page === totalPages} onClick={() => onChange(page + 1)} aria-label={t('Next page')}>
          <ChevronRight className="size-4 rtl:-scale-x-100" />
        </button>
      </div>
    </nav>
  );
}

/** "Load more" for cursor-paginated lists (catalogue). */
export function LoadMore({ hasMore, loading, onClick, shown, className }) {
  if (!hasMore && !shown) return null;
  return (
    <div className={cn('flex flex-col items-center gap-3', className)}>
      {shown != null && <p className="text-sm text-muted">{t('Showing {n}', { n: shown })}</p>}
      {hasMore && (
        <Button variant="outline" loading={loading} onClick={onClick}>
          {t('Load more')}
        </Button>
      )}
    </div>
  );
}

import { cn } from './utils.js';

export function FilterGroup({ title, children }) {
  return (
    <fieldset className="border-b border-line py-5 first:pt-0 last:border-0">
      <legend className="mb-3 text-sm font-semibold text-ink">{title}</legend>
      <div className="space-y-1">{children}</div>
    </fieldset>
  );
}

export function FilterOption({ active, onClick, label, count }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn('flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start text-sm transition', active ? 'bg-brand-50 font-medium text-brand-800' : 'text-stone-600 hover:bg-stone-100 hover:text-ink')}
    >
      {label}
      {count != null && <span className="text-xs text-muted tabular-nums">{count}</span>}
    </button>
  );
}

/** Bottom sheet for filters on small screens. */
export function FilterSheet({ open, onClose, title, children, footer }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="absolute inset-0 animate-fade bg-stone-900/40" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] animate-pop overflow-y-auto rounded-t-3xl bg-surface p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
        </div>
        {children}
        {footer}
      </div>
    </div>
  );
}

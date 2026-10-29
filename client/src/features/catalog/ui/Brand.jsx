import { cn } from './utils.js';
import { storeLook } from './media.js';
import { t } from './i18n.js';

/** Striped market awning — the visual signature of Souqly storefronts. */
export function Awning({ color, className, stripe = 14 }) {
  const style = {
    backgroundImage: `repeating-linear-gradient(90deg, ${color} 0 ${stripe}px, color-mix(in srgb, ${color} 12%, white) ${stripe}px ${stripe * 2}px)`,
  };
  const scallop = {
    backgroundImage: `radial-gradient(circle at ${stripe / 2}px 0, ${color} ${stripe / 2}px, transparent ${stripe / 2 + 0.5}px), radial-gradient(circle at ${stripe * 1.5}px 0, color-mix(in srgb, ${color} 12%, white) ${stripe / 2}px, transparent ${stripe / 2 + 0.5}px)`,
    backgroundSize: `${stripe * 2}px ${stripe / 2 + 1}px`,
    height: stripe / 2 + 1,
  };
  return (
    <div className={cn('w-full', className)} aria-hidden>
      <div className="h-full" style={style} />
      <div style={scallop} />
    </div>
  );
}

const logoSizes = {
  sm: 'size-8 text-[11px] rounded-lg',
  md: 'size-11 text-sm rounded-xl',
  lg: 'size-16 text-xl rounded-2xl',
  xl: 'size-20 text-2xl rounded-[22px]',
};

/** Store monogram tile in the store's colour (or its logo when it has one). */
export function StoreLogo({ store, size = 'md', className }) {
  const look = storeLook(store);
  const label = t('{name} logo', { name: store.name });
  if (store.logoUrl) {
    return <img src={store.logoUrl} alt={label} className={cn('shrink-0 bg-white object-cover', logoSizes[size], className)} />;
  }
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center font-display font-semibold tracking-tight text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.12)]', logoSizes[size], className)}
      style={{ backgroundColor: look.color }}
      aria-label={label}
      role="img"
    >
      {look.monogram}
    </span>
  );
}

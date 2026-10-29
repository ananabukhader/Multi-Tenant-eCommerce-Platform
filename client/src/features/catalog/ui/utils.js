import { getLocale } from './i18n.js';

export const cn = (...classes) => classes.filter(Boolean).join(' ');

const formats = new Map();
function nf(key, opts) {
  const id = `${getLocale()}|${key}`;
  if (!formats.has(id)) formats.set(id, new Intl.NumberFormat(getLocale(), opts));
  return formats.get(id);
}

/** Prices arrive as strings ("12.94") in the store's own currency. Formatting is display-only. */
export function formatPrice(price, currency = 'USD') {
  const value = Number(price);
  try {
    return nf(`p|${currency}`, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export const formatNumber = (value) => nf('num', {}).format(value);

export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

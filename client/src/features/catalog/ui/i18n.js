// Light i18n for the storefront pages. English text is the key; ar.js maps it to Arabic.
// `t()` is a plain function usable anywhere during render; <Shell> re-renders its page when the language changes.
import { ar } from './ar.js';

const KEY = 'souqly.lang';
const listeners = new Set();

function read() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch { /* storage blocked */ }
  return typeof navigator !== 'undefined' && navigator.language?.startsWith('ar') ? 'ar' : 'en';
}

let current = read();

export const getLang = () => current;
export const isRtl = () => current === 'ar';
/** Arabic with Latin digits keeps prices and ids easy to scan. */
export const getLocale = () => (current === 'ar' ? 'ar-u-nu-latn' : 'en-US');

export function setLang(lang) {
  if (lang === current) return;
  current = lang;
  try { localStorage.setItem(KEY, lang); } catch { /* storage blocked */ }
  listeners.forEach((fn) => fn(lang));
}

export function subscribeLang(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function t(key, vars) {
  let text = current === 'ar' ? (ar[key] ?? key) : key;
  if (vars) text = text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  return text;
}

/** Singular/plural by count, e.g. tn(n, '{n} item', '{n} items'). */
export const tn = (n, one, many) => t(n === 1 ? one : many, { n });

/**
 * Lightweight i18n. English text is the key; `ar.ts` maps it to Arabic.
 * `t()` is a plain function so it works anywhere during render — the
 * LanguageProvider remounts the tree when the language changes.
 */
import { ar } from './ar'

export type Lang = 'en' | 'ar'

const KEY = 'souqly.lang'

function read(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'ar' || saved === 'en') return saved
  } catch {
    /* ignore */
  }
  return typeof navigator !== 'undefined' && navigator.language?.startsWith('ar') ? 'ar' : 'en'
}

let current: Lang = read()

function applyDocument() {
  if (typeof document === 'undefined') return
  document.documentElement.lang = current
  document.documentElement.dir = current === 'ar' ? 'rtl' : 'ltr'
}
applyDocument()

export const getLang = () => current
export const isRtl = () => current === 'ar'
/** Arabic with Latin digits keeps prices and order numbers easy to scan. */
export const getLocale = () => (current === 'ar' ? 'ar-u-nu-latn' : 'en-US')

export function setLangGlobal(lang: Lang) {
  current = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    /* ignore */
  }
  applyDocument()
}

const missing = new Set<string>()

export function t(key: string, vars?: Record<string, string | number>): string {
  let text = key
  if (current === 'ar') {
    const hit = ar[key]
    if (hit !== undefined) text = hit
    else if (import.meta.env.DEV && /[A-Za-z]{2}/.test(key) && !missing.has(key)) {
      missing.add(key)
      ;(window as unknown as { __i18nMissing?: string[] }).__i18nMissing = [...missing]
    }
  }
  if (vars) text = text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''))
  return text
}

/** Pick singular/plural key by count, e.g. tn(n, '{n} item', '{n} items'). */
export function tn(n: number, one: string, many: string) {
  return t(n === 1 ? one : many, { n })
}

/** Translate if the value is a plain string; pass React nodes through. */
export function tx<T>(value: T): T | string {
  return typeof value === 'string' ? t(value) : value
}

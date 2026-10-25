import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Store as StoreIcon, X } from 'lucide-react'
import { searchService } from '@/services/api'
import { useDebounce } from '@/hooks/useDebounce'
import { cn, formatPrice } from '@/lib/utils'
import { ProductImage } from './ProductImage'
import { StoreLogo } from './Brand'
import { t } from '@/i18n'

interface SearchBarProps {
  initialQuery?: string
  size?: 'md' | 'lg'
  placeholder?: string
  className?: string
  autoFocus?: boolean
  /** Show instant suggestions under the field. */
  suggestions?: boolean
  onSubmitted?: () => void
}

export function SearchBar({ initialQuery = '', size = 'md', placeholder = 'Search products and stores', className, autoFocus, suggestions = true, onSubmitted }: SearchBarProps) {
  const [q, setQ] = useState(initialQuery)
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const ref = useRef<HTMLFormElement>(null)
  const debounced = useDebounce(q, 150)
  const results = useMemo(() => (suggestions ? searchService.suggest(debounced) : { products: [], stores: [] }), [debounced, suggestions])

  useEffect(() => {
    setQ(initialQuery)
  }, [initialQuery])

  useEffect(() => {
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!q.trim()) return
    setOpen(false)
    navigate(`/search?q=${encodeURIComponent(q.trim())}`)
    onSubmitted?.()
  }

  const go = (to: string) => {
    setOpen(false)
    navigate(to)
    onSubmitted?.()
  }

  const showPanel = open && suggestions && debounced.trim().length > 1 && (results.products.length > 0 || results.stores.length > 0)

  return (
    <form ref={ref} role="search" onSubmit={submit} className={cn('relative', className)}>
      <Search className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2 text-stone-400', size === 'lg' ? 'start-5 size-5' : 'start-3.5 size-4')} />
      <input
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        placeholder={t(placeholder)}
        aria-label={t("Search")}
        className={cn(
          'w-full border border-line bg-surface text-ink placeholder:text-stone-400 transition hover:border-stone-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/12 focus:outline-none',
          size === 'lg' ? 'h-14 rounded-2xl pe-32 ps-13 text-base shadow-soft' : 'h-10 rounded-xl pe-9 ps-10 text-sm',
        )}
      />
      {q && size === 'md' && (
        <button type="button" onClick={() => setQ('')} className="absolute top-1/2 end-2.5 -translate-y-1/2 rounded-md p-1 text-stone-400 hover:text-ink" aria-label={t("Clear search")}>
          <X className="size-3.5" />
        </button>
      )}
      {size === 'lg' && (
        <button type="submit" className="absolute top-1/2 end-2 h-10 -translate-y-1/2 rounded-xl bg-brand-700 px-5 text-sm font-medium text-white transition hover:bg-brand-800">
          {t("Search")}
        </button>
      )}

      {showPanel && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 animate-pop overflow-hidden rounded-2xl border border-line bg-surface text-start shadow-lift">
          {results.stores.length > 0 && (
            <div className="border-b border-line p-2">
              <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted">{t("Stores")}</p>
              {results.stores.map((s) => (
                <button key={s.id} type="button" onClick={() => go(`/store/${s.slug}`)} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-start hover:bg-stone-50">
                  <StoreLogo store={s} size="sm" />
                  <span className="text-sm font-medium text-ink">{t(s.name)}</span>
                  <span className="ms-auto text-xs text-muted">{t(s.category)}</span>
                </button>
              ))}
            </div>
          )}
          {results.products.length > 0 && (
            <div className="p-2">
              <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted">{t("Products")}</p>
              {results.products.map((p) => (
                <button key={p.id} type="button" onClick={() => go(`/store/${p.storeId}/product/${p.id}`)} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-start hover:bg-stone-50">
                  <ProductImage product={p} className="size-9 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{t(p.name)}</span>
                  <span className="text-sm text-muted tabular-nums">{formatPrice(p.price)}</span>
                </button>
              ))}
            </div>
          )}
          <button type="submit" className="flex w-full items-center gap-2 border-t border-line bg-stone-50/60 px-4 py-2.5 text-sm text-muted hover:text-ink">
            <StoreIcon className="size-4" /> {t('See all results for “{q}”', { q })}
          </button>
        </div>
      )}
    </form>
  )
}

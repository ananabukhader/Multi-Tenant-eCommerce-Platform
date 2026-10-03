import { Link } from 'react-router-dom'
import { Check, ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import type { Product } from '@/types'
import { useCart } from '@/context/CartContext'
import { useToast } from '@/context/ToastContext'
import { storeService } from '@/services/api'
import { cn, discountPercent } from '@/lib/utils'
import { ProductImage } from '@/components/shared/ProductImage'
import { PriceDisplay } from '@/components/shared/PriceDisplay'
import { Rating } from '@/components/shared/Rating'
import { t } from '@/i18n'

interface ProductCardProps {
  product: Product
  showStore?: boolean
}

export function StockLabel({ stock, className }: { stock: number; className?: string }) {
  if (stock === 0) return <span className={cn('text-xs font-medium text-stone-500', className)}>{t("Out of stock")}</span>
  if (stock <= 5) return <span className={cn('text-xs font-medium text-amber-700', className)}>{t('Only {n} left', { n: stock })}</span>
  return <span className={cn('text-xs font-medium text-emerald-700', className)}>{t("In stock")}</span>
}

export function ProductCard({ product, showStore = false }: ProductCardProps) {
  const { add } = useCart()
  const { toast } = useToast()
  const [added, setAdded] = useState(false)
  const store = storeService.peek(product.storeId)
  const off = discountPercent(product.price, product.compareAtPrice)
  const href = `/store/${store?.slug ?? product.storeId}/product/${product.id}`
  const soldOut = product.stock === 0

  const handleAdd = () => {
    add(product)
    setAdded(true)
    toast({ title: t("Added to cart"), description: t(product.name) })
    setTimeout(() => setAdded(false), 1400)
  }

  return (
    <article className="group relative flex flex-col">
      <Link to={href} className="relative block overflow-hidden rounded-2xl" aria-label={t(product.name)}>
        <ProductImage product={product} className="aspect-[4/5] w-full" iconClassName="group-hover:scale-[1.06]" />
        <div className="absolute top-3 start-3 flex flex-col gap-1.5">
          {off > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">−{off}%</span>}
          {soldOut && <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-stone-600 backdrop-blur">{t("Sold out")}</span>}
        </div>
      </Link>

      <div className="mt-3.5 flex flex-1 flex-col">
        {showStore && store && (
          <Link to={`/store/${store.slug}`} className="mb-1 inline-flex w-fit items-center gap-1.5 text-xs text-muted transition hover:text-ink">
            <span className="size-2 rounded-full" style={{ backgroundColor: store.color }} />
            {t(store.name)}
          </Link>
        )}
        <Link to={href} className="line-clamp-2 text-[15px] leading-snug font-medium text-ink transition hover:text-brand-700">
          {t(product.name)}
        </Link>
        <div className="mt-1.5 flex items-center gap-2">
          <Rating value={product.rating} count={product.reviewCount} />
        </div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div>
            <PriceDisplay price={product.price} compareAtPrice={product.compareAtPrice} />
            <StockLabel stock={product.stock} className="mt-0.5 block" />
          </div>
          <button
            onClick={handleAdd}
            disabled={soldOut}
            aria-label={t('Add {name} to cart', { name: t(product.name) })}
            className={cn(
              'flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40',
              added ? 'bg-emerald-600 text-white' : 'bg-ink text-white hover:bg-brand-700',
            )}
          >
            {added ? <Check className="size-4" /> : <ShoppingBag className="size-4" />}
            <span className="hidden sm:inline">{added ? t("Added") : t("Add")}</span>
          </button>
        </div>
      </div>
    </article>
  )
}

import type { Product } from '@/types'
import { cn } from '@/lib/utils'
import { ProductCard } from './ProductCard'

interface ProductGridProps {
  products: Product[]
  showStore?: boolean
  columns?: 3 | 4
  className?: string
}

export function ProductGrid({ products, showStore, columns = 4, className }: ProductGridProps) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 md:grid-cols-3',
        columns === 4 ? 'lg:grid-cols-4 lg:gap-x-6' : 'xl:grid-cols-3 lg:gap-x-6',
        className,
      )}
    >
      {products.map((p) => (
        <ProductCard key={p.id} product={p} showStore={showStore} />
      ))}
    </div>
  )
}

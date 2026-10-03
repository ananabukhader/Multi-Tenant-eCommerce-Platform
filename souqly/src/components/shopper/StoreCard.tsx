import { Link } from 'react-router-dom'
import { MapPin, Package } from 'lucide-react'
import type { Store } from '@/types'
import { storeService } from '@/services/api'
import { Awning, StoreLogo } from '@/components/shared/Brand'
import { Rating } from '@/components/shared/Rating'
import { StoreCover } from '@/components/shared/ProductImage'
import { buttonClasses } from '@/components/ui'
import { t } from '@/i18n'

export function StoreCard({ store }: { store: Store }) {
  const count = storeService.productCount(store.id)
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-3xl border border-line bg-surface transition duration-300 hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-lift">
      <div className="relative h-32" style={{ backgroundColor: store.tint }}>
        <StoreCover src={store.coverImage} color={store.color} className="transition duration-500 group-hover:scale-[1.03]" />
        <Awning color={store.color} className="absolute inset-x-0 top-0 h-6" />
        <StoreLogo store={store} size="lg" className="absolute -bottom-7 start-5 ring-4 ring-surface" />
      </div>
      <div className="flex flex-1 flex-col px-5 pt-10 pb-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-ink">
              <Link to={`/store/${store.slug}`} className="after:absolute after:inset-0">{t(store.name)}</Link>
            </h3>
            <p className="mt-0.5 text-[13px] text-muted">{t(store.category)}</p>
          </div>
          <Rating value={store.rating} />
        </div>
        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-stone-600">{t(store.tagline)}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <div className="flex items-center gap-3 text-[13px] text-muted">
            <span className="flex items-center gap-1 whitespace-nowrap"><Package className="size-3.5" />{t('{n} products', { n: count })}</span>
            <span className="hidden items-center gap-1 whitespace-nowrap sm:flex lg:hidden 2xl:flex"><MapPin className="size-3.5" />{t(store.location)}</span>
          </div>
          <span className={buttonClasses('outline', 'sm', 'relative z-10 pointer-events-none group-hover:border-ink group-hover:bg-ink group-hover:text-white')}>{t("View store")}</span>
        </div>
      </div>
    </article>
  )
}

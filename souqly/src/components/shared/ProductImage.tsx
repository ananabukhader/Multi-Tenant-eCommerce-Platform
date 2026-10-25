import { useState } from 'react'
import type { Product } from '@/types'
import { getIcon } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

type ImageSource = Pick<Product, 'icon' | 'tone' | 'accent' | 'name'> & { imageUrl?: string }

interface ProductImageProps {
  product: ImageSource
  className?: string
  /** Gallery angle: a different crop of the photo (or composition of the illustration). */
  variant?: number
  iconClassName?: string
  /** Pass a smaller width for thumbnails to save bandwidth. */
  width?: number
}

const compositions = [
  { icon: 'size-[40%]', rotate: '-rotate-6', plinth: 'w-[46%]' },
  { icon: 'size-[52%]', rotate: 'rotate-0', plinth: 'w-[58%]' },
  { icon: 'size-[30%]', rotate: 'rotate-12', plinth: 'w-[36%]' },
  { icon: 'size-[46%]', rotate: '-rotate-12', plinth: 'w-[50%]' },
]

/** Detail crops via Unsplash focal-point zoom, so gallery thumbnails differ. */
const crops = ['', '&crop=focalpoint&fp-x=0.5&fp-y=0.45&fp-z=1.6', '&crop=focalpoint&fp-x=0.32&fp-y=0.5&fp-z=2.2', '&crop=focalpoint&fp-x=0.68&fp-y=0.62&fp-z=2.2']

function photoUrl(url: string, variant: number, width?: number) {
  if (!url.includes('images.unsplash.com')) return url
  let out = width ? url.replace(/w=\d+/, `w=${width}`) : url
  if (variant % crops.length) out += `&h=${width ?? 900}` + crops[variant % crops.length]
  return out
}

function Illustration({ product, className, variant = 0, iconClassName }: ProductImageProps) {
  const Icon = getIcon(product.icon)
  const c = compositions[variant % compositions.length]
  return (
    <div
      role="img"
      aria-label={t(product.name)}
      className={cn('relative flex items-center justify-center overflow-hidden', className)}
      style={{
        backgroundColor: product.tone,
        backgroundImage: `radial-gradient(120% 80% at 30% 15%, rgb(255 255 255 / 0.85), transparent 60%), radial-gradient(90% 60% at 80% 100%, color-mix(in srgb, ${product.accent} 10%, transparent), transparent 70%)`,
      }}
    >
      <span className={cn('absolute bottom-[18%] h-[6%] rounded-[50%] blur-md', c.plinth)} style={{ backgroundColor: `color-mix(in srgb, ${product.accent} 22%, transparent)` }} />
      <Icon className={cn('relative transition-transform duration-500 ease-out', c.icon, c.rotate, iconClassName)} style={{ color: product.accent }} strokeWidth={1.15} />
    </div>
  )
}

/**
 * Shows the product photo. While it loads, the store-coloured tile shows
 * through; if it fails, the illustrated still takes over — never a broken image.
 */
export function ProductImage(props: ProductImageProps) {
  const { product, className, variant = 0, iconClassName, width } = props
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)

  if (!product.imageUrl || failed) return <Illustration {...props} />

  return (
    <div className={cn('relative overflow-hidden', className)} style={{ backgroundColor: product.tone }}>
      <img
        src={photoUrl(product.imageUrl, variant, width)}
        alt={t(product.name)}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={cn('absolute inset-0 size-full object-cover transition duration-500 ease-out', loaded ? 'opacity-100' : 'opacity-0', iconClassName)}
      />
    </div>
  )
}

/** Store banner photo with the same graceful fallback. */
export function StoreCover({ src, color, className, overlay = true }: { src?: string; color: string; className?: string; overlay?: boolean }) {
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  return (
    <div className={cn('absolute inset-0 overflow-hidden', className)} style={{ backgroundColor: color }} aria-hidden>
      {src && !failed && (
        <img
          src={src}
          alt=""
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn('size-full object-cover transition-opacity duration-700', loaded ? 'opacity-100' : 'opacity-0')}
        />
      )}
      {overlay && <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${color} 25%, transparent) 0%, color-mix(in srgb, ${color} 70%, black) 100%)`, opacity: 0.85 }} />}
    </div>
  )
}

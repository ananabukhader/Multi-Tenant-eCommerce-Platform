import { useState } from 'react';
import { cn } from './utils.js';
import { metaFor, productPhoto } from './media.js';

const compositions = [
  { icon: 'size-[40%]', rotate: '-rotate-6', plinth: 'w-[46%]' },
  { icon: 'size-[52%]', rotate: 'rotate-0', plinth: 'w-[58%]' },
  { icon: 'size-[30%]', rotate: 'rotate-12', plinth: 'w-[36%]' },
  { icon: 'size-[46%]', rotate: '-rotate-12', plinth: 'w-[50%]' },
];

/** Different crops of the same photo, so gallery thumbnails differ. */
const crops = ['', '&crop=focalpoint&fp-x=0.5&fp-y=0.45&fp-z=1.6', '&crop=focalpoint&fp-x=0.32&fp-y=0.5&fp-z=2.2', '&crop=focalpoint&fp-x=0.68&fp-y=0.62&fp-z=2.2'];

function cropped(url, variant, width) {
  let out = width ? url.replace(/w=\d+/, `w=${width}`) : url;
  if (variant % crops.length) out += `&h=${width ?? 900}` + crops[variant % crops.length];
  return out;
}

function Illustration({ product, className, variant = 0, iconClassName }) {
  const { icon: Icon, tone, accent } = metaFor(product.category);
  const c = compositions[variant % compositions.length];
  return (
    <div
      role="img"
      aria-label={product.title}
      className={cn('relative flex items-center justify-center overflow-hidden', className)}
      style={{
        backgroundColor: tone,
        backgroundImage: `radial-gradient(120% 80% at 30% 15%, rgb(255 255 255 / 0.85), transparent 60%), radial-gradient(90% 60% at 80% 100%, color-mix(in srgb, ${accent} 10%, transparent), transparent 70%)`,
      }}
    >
      <span className={cn('absolute bottom-[18%] h-[6%] rounded-[50%] blur-md', c.plinth)} style={{ backgroundColor: `color-mix(in srgb, ${accent} 22%, transparent)` }} />
      <Icon className={cn('relative transition-transform duration-500 ease-out', c.icon, c.rotate, iconClassName)} style={{ color: accent }} strokeWidth={1.15} />
    </div>
  );
}

/**
 * Product photo by category. While it loads the category tint shows through;
 * if it fails, an illustrated still takes over, so the page never shows a broken image.
 */
export function ProductImage({ product, className, variant = 0, iconClassName, width }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const src = productPhoto(product);
  if (!src || failed) return <Illustration product={product} className={className} variant={variant} iconClassName={iconClassName} />;
  return (
    <div className={cn('relative overflow-hidden', className)} style={{ backgroundColor: metaFor(product.category).tone }}>
      <img
        src={cropped(src, variant, width)}
        alt={product.title}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={cn('absolute inset-0 size-full object-cover transition duration-500 ease-out', loaded ? 'opacity-100' : 'opacity-0', iconClassName)}
      />
    </div>
  );
}

/** Store banner photo with the same graceful fallback. */
export function StoreCover({ src, color, className, overlay = true }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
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
      {overlay && (
        <div
          className="absolute inset-0"
          style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${color} 25%, transparent) 0%, color-mix(in srgb, ${color} 70%, black) 100%)`, opacity: 0.85 }}
        />
      )}
    </div>
  );
}

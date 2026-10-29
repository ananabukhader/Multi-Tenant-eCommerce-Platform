import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ShoppingBag } from 'lucide-react';
import { addToCart } from '../cart.js';
import { cn } from './utils.js';
import { storeLook } from './media.js';
import { t } from './i18n.js';
import { errorMessage } from './hooks.js';
import { useToast } from './Shell.jsx';
import { ProductImage } from './ProductImage.jsx';
import { PriceDisplay, StockLabel } from './bits.jsx';

/** ProductCard = { id, title, price, currency, category, inStock, store: { id, name, slug } } */
export function ProductCard({ product, showStore = false }) {
  const { toast } = useToast();
  const [state, setState] = useState('idle'); // idle | busy | added
  const href = `/products/${product.id}`;
  const soldOut = !product.inStock;

  const handleAdd = async () => {
    setState('busy');
    try {
      await addToCart(product.id, 1);
      setState('added');
      toast({ title: t('Added to cart'), description: product.title });
      setTimeout(() => setState('idle'), 1400);
    } catch (err) {
      setState('idle');
      toast({ title: t('Could not add to cart'), description: errorMessage(err), variant: 'error' });
    }
  };

  return (
    <article className="group relative flex flex-col">
      <Link to={href} className="relative block overflow-hidden rounded-2xl" aria-label={product.title}>
        <ProductImage product={product} className="aspect-[4/5] w-full" iconClassName="group-hover:scale-[1.06]" width={600} />
        <div className="absolute start-3 top-3 flex flex-col gap-1.5">
          {soldOut && <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-stone-600 backdrop-blur">{t('Sold out')}</span>}
        </div>
      </Link>

      <div className="mt-3.5 flex flex-1 flex-col">
        {showStore && (
          <Link to={`/stores/${product.store.slug}`} className="mb-1 inline-flex w-fit items-center gap-1.5 text-xs text-muted transition hover:text-ink">
            <span className="size-2 rounded-full" style={{ backgroundColor: storeLook(product.store).color }} />
            {product.store.name}
          </Link>
        )}
        <Link to={href} className="line-clamp-2 text-[15px] leading-snug font-medium text-ink transition hover:text-brand-700">
          {product.title}
        </Link>
        <p className="mt-1 text-xs text-muted">{t(product.category)}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div>
            <PriceDisplay price={product.price} currency={product.currency} />
            <StockLabel inStock={product.inStock} className="mt-0.5 block" />
          </div>
          <button
            onClick={handleAdd}
            disabled={soldOut || state === 'busy'}
            aria-label={t('Add {name} to cart', { name: product.title })}
            className={cn(
              'flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40',
              state === 'added' ? 'bg-emerald-600 text-white' : 'bg-ink text-white hover:bg-brand-700',
            )}
          >
            {state === 'added' ? <Check className="size-4" /> : <ShoppingBag className="size-4" />}
            <span className="hidden sm:inline">{state === 'added' ? t('Added') : t('Add')}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products, showStore, columns = 4, className }) {
  return (
    <div className={cn('grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 md:grid-cols-3', columns === 4 ? 'lg:grid-cols-4 lg:gap-x-6' : 'lg:gap-x-6 xl:grid-cols-3', className)}>
      {products.map((p) => <ProductCard key={p.id} product={p} showStore={showStore} />)}
    </div>
  );
}

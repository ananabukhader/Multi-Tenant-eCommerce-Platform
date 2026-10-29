import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Coins, PackageX, ShieldCheck, ShoppingBag, Store as StoreIcon, Zap } from 'lucide-react';
import { getProduct, getStore, listProducts } from '../catalogApi.js';
import { addToCart } from '../cart.js';
import { useAsync, useDocumentTitle, useRecentlyViewed, errorMessage } from '../ui/hooks.js';
import { cn } from '../ui/utils.js';
import { t } from '../ui/i18n.js';
import { useToast } from '../ui/Shell.jsx';
import { StoreHeader } from '../ui/StoreHeader.jsx';
import { ProductGrid } from '../ui/ProductCard.jsx';
import { Breadcrumbs, PriceDisplay, QuantitySelector, SectionHeader, StockLabel } from '../ui/bits.jsx';
import { ProductImage } from '../ui/ProductImage.jsx';
import { StoreLogo } from '../ui/Brand.jsx';
import { Button, ButtonLink, EmptyState, Skeleton, UnderlineTabs } from '../ui/ui.jsx';

/** Turn a ProductDetail into the ProductCard shape used by grids. */
const toCard = ({ sku, stockQty, ...card }) => card;

export default function ProductDetailsPage() {
  const { productId = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { ids: recentIds, track } = useRecentlyViewed();
  const [qty, setQty] = useState(1);
  const [image, setImage] = useState(0);
  const [tab, setTab] = useState('details');
  const [adding, setAdding] = useState(null); // null | 'cart' | 'buy' | 'done'

  const product = useAsync(() => getProduct(productId), [productId]);
  const p = product.data;
  const store = useAsync(() => (p ? getStore(p.store.slug) : new Promise(() => {})), [p?.store.slug]);
  const related = useAsync(
    () => (p ? listProducts({ storeId: p.store.id, category: p.category, limit: 5 }).then((r) => r.items.filter((x) => x.id !== p.id).slice(0, 4)) : new Promise(() => {})),
    [p?.id],
  );
  const recentList = recentIds.filter((id) => id !== Number(productId)).slice(0, 4);
  const recent = useAsync(
    () => Promise.all(recentList.map((id) => getProduct(id).then(toCard).catch(() => null))).then((all) => all.filter(Boolean)),
    [recentList.join()],
  );

  useDocumentTitle(p?.title);

  useEffect(() => {
    setQty(1);
    setImage(0);
    setTab('details');
  }, [productId]);

  useEffect(() => {
    if (p) track(p.id);
  }, [p, track]);

  if (product.error) {
    return (
      <EmptyState
        icon={PackageX}
        title={t('Product not found')}
        description={t('It may have been removed by the store, or the store is closed for now.')}
        action={<ButtonLink to="/products" variant="outline">{t('Browse products')}</ButtonLink>}
        className="py-32"
      />
    );
  }

  const s = store.data ?? p?.store;

  const add = async (mode) => {
    if (!p) return;
    setAdding(mode);
    try {
      await addToCart(p.id, qty);
      if (mode === 'buy') {
        navigate(`/checkout/${p.store.id}`);
        return;
      }
      setAdding('done');
      setTimeout(() => setAdding(null), 1600);
      toast({ title: t('Added to cart'), description: `${qty} × ${p.title}` });
    } catch (err) {
      setAdding(null);
      toast({ title: t('Could not add to cart'), description: errorMessage(err), variant: 'error' });
    }
  };

  const soldOut = p && p.stockQty === 0;

  return (
    <>
      {s && <StoreHeader store={s} compact />}
      <div className="container-page py-8">
        <Breadcrumbs
          items={
            p
              ? [{ label: p.store.name, to: `/stores/${p.store.slug}` }, { label: t(p.category), to: `/stores/${p.store.slug}/products?category=${encodeURIComponent(p.category)}` }, { label: p.title }]
              : [{ label: t('Products'), to: '/products' }]
          }
        />

        {!p ? (
          <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-2">
            <Skeleton className="aspect-square rounded-3xl" />
            <div className="space-y-4 pt-4"><Skeleton className="h-8 w-3/4" /><Skeleton className="h-5 w-1/3" /><Skeleton className="h-10 w-1/4" /><Skeleton className="h-24 w-full" /></div>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
            {/* Gallery: four crops of the category photo */}
            <div className="lg:sticky lg:top-24 lg:self-start">
              <ProductImage key={image} product={p} variant={image} className="aspect-square w-full animate-fade rounded-3xl" />
              <div className="mt-3 grid grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((v) => (
                  <button
                    key={v}
                    onClick={() => setImage(v)}
                    aria-label={t('View image {n}', { n: v + 1 })}
                    aria-pressed={image === v}
                    className={cn('overflow-hidden rounded-2xl ring-2 ring-offset-2 ring-offset-canvas transition', image === v ? 'ring-ink' : 'ring-transparent hover:ring-stone-300')}
                  >
                    <ProductImage product={p} variant={v} className="aspect-square w-full" width={300} />
                  </button>
                ))}
              </div>
            </div>

            {/* Info */}
            <div>
              <Link to={`/stores/${p.store.slug}`} className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-ink">
                <StoreLogo store={s} size="sm" className="size-6 rounded-md text-[9px]" /> {p.store.name}
              </Link>
              <h1 className="mt-3 text-3xl leading-tight font-semibold text-ink sm:text-4xl">{p.title}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
                <span>{t(p.category)}</span>
                <span className="text-stone-300">|</span>
                <span className="tabular-nums">{t('SKU')} {p.sku}</span>
              </div>

              <PriceDisplay price={p.price} currency={p.currency} size="lg" className="mt-6" />
              <p className="mt-1 text-[13px] text-muted">{t('Price set by the store in {c}.', { c: p.currency })}</p>

              <div className="mt-8 rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-ink">{t('Quantity')}</span>
                  <StockLabel inStock={p.inStock} stockQty={p.stockQty} className="text-sm" />
                </div>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                  <QuantitySelector value={qty} onChange={setQty} max={Math.max(1, Math.min(p.stockQty, 99))} />
                  <Button
                    size="lg"
                    variant="dark"
                    className="flex-1"
                    disabled={soldOut}
                    loading={adding === 'cart'}
                    onClick={() => add('cart')}
                    leftIcon={adding === 'done' ? <Check className="size-4" /> : <ShoppingBag className="size-4" />}
                  >
                    {soldOut ? t('Out of stock') : adding === 'done' ? t('Added to cart') : t('Add to cart')}
                  </Button>
                </div>
                <Button size="lg" className="mt-3 w-full" disabled={soldOut} loading={adding === 'buy'} onClick={() => add('buy')} leftIcon={<Zap className="size-4" />}>
                  {t('Buy now')}
                </Button>
              </div>

              <ul className="mt-6 grid gap-3 text-sm text-stone-600 sm:grid-cols-3">
                <li className="flex items-center gap-2"><StoreIcon className="size-4 text-muted" />{t('Sold by {name}', { name: p.store.name })}</li>
                <li className="flex items-center gap-2"><Coins className="size-4 text-muted" />{t('Prices in {c}', { c: p.currency })}</li>
                <li className="flex items-center gap-2"><ShieldCheck className="size-4 text-muted" />{t('Secure checkout')}</li>
              </ul>

              <div className="mt-10">
                <UnderlineTabs value={tab} onChange={setTab} items={[{ value: 'details', label: t('Details') }, { value: 'specs', label: t('Specifications') }]} />
                <div className="pt-6 text-[15px] leading-relaxed text-stone-600">
                  {tab === 'details' && (
                    <p>{t('{title}, from the {category} aisle. Sold and shipped by {name}, an independent store on Souqly.', { title: p.title, category: t(p.category), name: p.store.name })}</p>
                  )}
                  {tab === 'specs' && (
                    <dl className="divide-y divide-line rounded-2xl border border-line">
                      {[
                        { label: t('SKU'), value: p.sku },
                        { label: t('Category'), value: t(p.category) },
                        { label: t('In stock'), value: p.stockQty },
                        { label: t('Currency'), value: p.currency },
                        { label: t('Store'), value: p.store.name },
                      ].map((sp) => (
                        <div key={sp.label} className="flex justify-between gap-4 px-4 py-3 text-sm">
                          <dt className="text-muted">{sp.label}</dt>
                          <dd className="text-end font-medium text-ink tabular-nums">{sp.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {related.data && related.data.length > 0 && (
          <section className="pt-24">
            <SectionHeader title={t('More from {name}', { name: p.store.name })} />
            <ProductGrid products={related.data} />
          </section>
        )}

        {recent.data && recent.data.length > 0 && (
          <section className="pt-20">
            <SectionHeader title={t('Recently viewed')} description={t('Across every store you visited.')} />
            <ProductGrid products={recent.data} showStore />
          </section>
        )}
      </div>
    </>
  );
}

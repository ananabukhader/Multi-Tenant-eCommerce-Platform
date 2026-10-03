import { useMemo, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, FormEvent } from 'react'
import { ImagePlus, Trash2, UploadCloud } from 'lucide-react'
import type { Product, ProductStatus } from '@/types'
import type { ProductInput } from '@/services/api'
import { Button, Input, Select, Textarea } from '@/components/ui'
import { ProductImage } from '@/components/shared/ProductImage'
import { getIcon, productIconOptions } from '@/lib/icons'
import { cn, discountPercent, formatPrice } from '@/lib/utils'
import { Panel, PanelHeader } from './Cards'
import { t } from '@/i18n'

interface ProductFormProps {
  initial?: Product
  categories: string[]
  storeTint: string
  storeColor: string
  onSubmit: (input: ProductInput) => Promise<void>
  onCancel: () => void
}

interface FormState {
  name: string
  description: string
  price: string
  compareAtPrice: string
  category: string
  newCategory: string
  stock: string
  sku: string
  status: ProductStatus
  icon: string
  imageUrl?: string
}

type Errors = Partial<Record<keyof FormState | 'form', string>>

const MAX_IMAGE_BYTES = 2 * 1024 * 1024

function toState(p?: Product, fallbackCategory = ''): FormState {
  return {
    name: p?.name ?? '',
    description: p?.description ?? '',
    price: p ? String(p.price) : '',
    compareAtPrice: p?.compareAtPrice ? String(p.compareAtPrice) : '',
    category: p?.category ?? fallbackCategory,
    newCategory: '',
    stock: p ? String(p.stock) : '',
    sku: p?.sku ?? '',
    status: p?.status ?? 'active',
    icon: p?.icon ?? 'package',
    imageUrl: p?.imageUrl,
  }
}

function validate(s: FormState): Errors {
  const e: Errors = {}
  if (s.name.trim().length < 3) e.name = 'Enter a product name of at least 3 characters.'
  if (s.description.trim().length < 20) e.description = 'Describe the product in at least 20 characters.'
  const price = Number(s.price)
  if (!s.price || Number.isNaN(price) || price <= 0) e.price = 'Enter a price above 0.'
  if (s.compareAtPrice) {
    const cap = Number(s.compareAtPrice)
    if (Number.isNaN(cap) || cap <= price) e.compareAtPrice = 'Compare-at price must be higher than the price.'
  }
  if (s.category === '__new' ? !s.newCategory.trim() : !s.category) e.category = 'Choose or create a category.'
  const stock = Number(s.stock)
  if (s.stock === '' || !Number.isInteger(stock) || stock < 0) e.stock = 'Enter a whole number, 0 or more.'
  if (!/^[A-Za-z0-9-]{3,24}$/.test(s.sku.trim())) e.sku = 'Use 3–24 letters, numbers or dashes.'
  return e
}

export function ProductForm({ initial, categories, storeTint, storeColor, onSubmit, onCancel }: ProductFormProps) {
  const [state, setState] = useState<FormState>(() => toState(initial, categories[0] ?? ''))
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState<ProductStatus | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setState((s) => ({ ...s, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const bind = (key: 'name' | 'description' | 'price' | 'compareAtPrice' | 'stock' | 'sku' | 'newCategory') => ({
    value: state[key],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, e.target.value),
    error: errors[key],
  })

  const readFile = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return setErrors((e) => ({ ...e, imageUrl: 'Upload a PNG, JPG or WebP image.' }))
    if (file.size > MAX_IMAGE_BYTES) return setErrors((e) => ({ ...e, imageUrl: 'Choose an image under 2 MB.' }))
    const reader = new FileReader()
    reader.onload = () => set('imageUrl', String(reader.result))
    reader.readAsDataURL(file)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    readFile(e.dataTransfer.files[0])
  }

  const submit = async (status: ProductStatus, e?: FormEvent) => {
    e?.preventDefault()
    const next = { ...state, status }
    const errs = validate(next)
    setErrors(errs)
    if (Object.keys(errs).length) {
      document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setSaving(status)
    try {
      await onSubmit({
        name: next.name.trim(),
        description: next.description.trim(),
        price: Number(next.price),
        compareAtPrice: next.compareAtPrice ? Number(next.compareAtPrice) : undefined,
        category: next.category === '__new' ? next.newCategory.trim() : next.category,
        stock: Number(next.stock),
        sku: next.sku.trim().toUpperCase(),
        status,
        icon: next.icon,
        imageUrl: next.imageUrl,
        specs: initial?.specs ?? [],
      })
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Saving failed.' })
    } finally {
      setSaving(null)
    }
  }

  const preview = useMemo(
    () => ({ name: state.name || 'Product name', icon: state.icon, tone: storeTint, accent: storeColor, imageUrl: state.imageUrl }),
    [state.name, state.icon, state.imageUrl, storeTint, storeColor],
  )
  const off = discountPercent(Number(state.price), Number(state.compareAtPrice) || undefined)

  return (
    <form onSubmit={(e) => submit('active', e)} noValidate className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <Panel>
          <PanelHeader title={t("Details")} description={t("What shoppers see on the product page.")} className="mb-5" />
          <div className="space-y-5">
            <Input label={t("Product name")} placeholder={t("e.g. Aria ANC Wireless Headphones")} {...bind('name')} />
            <Textarea label={t("Description")} placeholder={t("Materials, dimensions, what makes it worth buying…")} rows={5} {...bind('description')} hint={t('{n} characters', { n: state.description.length })} />
          </div>
        </Panel>

        <Panel>
          <PanelHeader title={t("Media")} description={t("Upload a photo, or pick an illustration until you have one.")} className="mb-5" />
          {state.imageUrl ? (
            <div className="flex items-center gap-4 rounded-2xl border border-line p-3">
              <img src={state.imageUrl} alt={t("Product preview")} className="size-24 rounded-xl object-cover" />
              <div className="flex-1">
                <p className="text-sm font-medium text-ink">{t("Photo uploaded")}</p>
                <p className="text-[13px] text-muted">{t("Shown on the store and in search results.")}</p>
              </div>
              <Button variant="ghost" size="sm" leftIcon={<Trash2 className="size-4" />} onClick={() => set('imageUrl', undefined)}>{t("Remove")}</Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                'flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition',
                dragging ? 'border-brand-500 bg-brand-50' : 'border-line hover:border-stone-300 hover:bg-stone-50',
              )}
            >
              <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><UploadCloud className="size-5" /></span>
              <span className="mt-3 text-sm font-medium text-ink">{t("Drop an image here, or click to browse")}</span>
              <span className="mt-1 text-[13px] text-muted">{t("PNG, JPG or WebP, up to 2 MB")}</span>
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => readFile(e.target.files?.[0])} />
          {errors.imageUrl && <p className="mt-2 text-[13px] text-red-600">{errors.imageUrl}</p>}

          {!state.imageUrl && (
            <div className="mt-5">
              <p className="mb-2.5 flex items-center gap-1.5 text-sm font-medium text-ink"><ImagePlus className="size-4 text-muted" />{t("Illustration")}</p>
              <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-12">
                {productIconOptions.map((key) => {
                  const Icon = getIcon(key)
                  const active = state.icon === key
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => set('icon', key)}
                      aria-label={key}
                      aria-pressed={active}
                      className={cn('flex aspect-square items-center justify-center rounded-lg border transition', active ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-transparent text-stone-500 hover:bg-stone-100')}
                    >
                      <Icon className="size-4" />
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </Panel>

        <Panel>
          <PanelHeader title={t("Pricing")} className="mb-5" />
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label={t("Price")} type="number" inputMode="decimal" min="0" step="0.01" leftIcon={<span className="text-sm">$</span>} placeholder="0.00" {...bind('price')} />
            <Input label={t("Compare-at price")} optional type="number" inputMode="decimal" min="0" step="0.01" leftIcon={<span className="text-sm">$</span>} placeholder="0.00" hint={off > 0 ? t('Shown as {n}% off', { n: off }) : t("Original price, shown struck through")} {...bind('compareAtPrice')} />
          </div>
        </Panel>

        <Panel>
          <PanelHeader title={t("Inventory")} className="mb-5" />
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label={t("SKU")} placeholder={t("TZ-AUD-1001")} {...bind('sku')} />
            <Input label={t("Stock")} type="number" inputMode="numeric" min="0" step="1" placeholder="0" {...bind('stock')} />
          </div>
        </Panel>
      </div>

      <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
        <Panel>
          <PanelHeader title={t("Status")} className="mb-4" />
          <div className="grid grid-cols-2 gap-2">
            {(['active', 'draft'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => set('status', s)}
                aria-pressed={state.status === s}
                className={cn('rounded-xl border px-3 py-2.5 text-start text-sm transition', state.status === s ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-line hover:border-stone-300')}
              >
                <span className="block font-medium text-ink">{s === 'active' ? t("Active") : t("Draft")}</span>
                <span className="block text-xs text-muted">{s === 'active' ? t("Visible in store") : t("Hidden from shoppers")}</span>
              </button>
            ))}
          </div>
        </Panel>

        <Panel>
          <PanelHeader title={t("Organisation")} className="mb-4" />
          <Select
            label={t("Category")}
            value={t(state.category)}
            onChange={(e) => set('category', e.target.value)}
            error={state.category === '__new' ? undefined : errors.category}
            placeholder={t("Choose a category")}
            options={[...categories.map((c) => ({ value: c, label: c })), { value: '__new', label: t("+ New category") }]}
          />
          {state.category === '__new' && <Input containerClassName="mt-3" label={t("New category name")} placeholder={t("e.g. Cables")} {...bind('newCategory')} error={errors.category} />}
        </Panel>

        <Panel className="hidden lg:block">
          <PanelHeader title={t("Preview")} className="mb-4" />
          <ProductImage product={preview} className="aspect-[4/3] w-full rounded-xl" />
          <p className="mt-3 line-clamp-2 text-sm font-medium text-ink">{t(preview.name)}</p>
          <p className="mt-1 text-sm font-semibold text-ink tabular-nums">{state.price ? formatPrice(Number(state.price)) : '$0.00'}</p>
        </Panel>

        {errors.form && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{t(errors.form)}</p>}

        <div className="flex flex-col gap-2">
          <Button type="submit" size="lg" loading={saving === 'active'} disabled={!!saving}>
            {initial ? t("Save and publish") : t("Publish product")}
          </Button>
          <Button variant="outline" size="lg" onClick={() => submit('draft')} loading={saving === 'draft'} disabled={!!saving}>
            {t("Save as draft")}
          </Button>
          <Button variant="ghost" onClick={onCancel} disabled={!!saving}>{t("Cancel")}</Button>
        </div>
      </div>
    </form>
  )
}

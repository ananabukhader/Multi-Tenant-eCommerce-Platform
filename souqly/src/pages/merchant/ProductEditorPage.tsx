import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ShieldOff } from 'lucide-react'
import { merchantService } from '@/services/api'
import type { ProductInput } from '@/services/api'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { PageHeader } from '@/components/merchant/Cards'
import { ProductForm } from '@/components/merchant/ProductForm'
import { ButtonLink, EmptyState, LoadingState } from '@/components/ui'
import { t } from '@/i18n'

/** Handles both /merchant/products/new and /merchant/products/:productId/edit. */
export default function ProductEditorPage() {
  const { productId } = useParams()
  const isEdit = !!productId
  const { session } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  useDocumentTitle(isEdit ? 'Edit product' : 'Add product')

  const store = useAsync(() => merchantService.getStore(), [session?.storeId])
  const product = useAsync(() => (productId ? merchantService.products.get(productId) : Promise.resolve(null)), [productId, session?.storeId])

  if (product.error) {
    return <EmptyState icon={ShieldOff} title={t("Product not available")} description={`${t(product.error)} ${t('Products from other stores can’t be edited here.')}`} action={<ButtonLink to="/merchant/products" variant="outline">{t("Back to products")}</ButtonLink>} />
  }
  if (!store.data || (isEdit && !product.data)) return <LoadingState label={t("Loading editor")} />

  const submit = async (input: ProductInput) => {
    if (productId) {
      await merchantService.products.update(productId, input)
      toast({ title: input.status === 'draft' ? 'Draft saved' : 'Product updated successfully', description: input.name })
    } else {
      await merchantService.products.create(input)
      toast({ title: input.status === 'draft' ? 'Draft saved' : 'Product published', description: input.name })
    }
    navigate('/merchant/products')
  }

  return (
    <>
      <Link to="/merchant/products" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="rtl:-scale-x-100 size-4" /> {t("Products")}</Link>
      <PageHeader
        title={isEdit ? t(product.data!.name) : t("Add product")}
        description={isEdit ? t('SKU {sku} · {n} sold', { sku: product.data!.sku, n: product.data!.sales }) : t('New products are added to {name} only.', { name: store.data.name })}
      />
      <ProductForm
        key={productId ?? 'new'}
        initial={product.data ?? undefined}
        categories={merchantService.products.categories()}
        storeTint={store.data.tint}
        storeColor={store.data.color}
        onSubmit={submit}
        onCancel={() => navigate('/merchant/products')}
      />
    </>
  )
}

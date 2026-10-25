import { useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Banknote, CreditCard, Lock, ShieldCheck } from 'lucide-react'
import { useCart } from '@/context/CartContext'
import { useToast } from '@/context/ToastContext'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { orderService } from '@/services/api'
import { customers, CURRENT_CUSTOMER_ID } from '@/data/customers'
import { cn, formatPrice } from '@/lib/utils'
import { ProductImage } from '@/components/shared/ProductImage'
import { Breadcrumbs } from '@/components/shared/Breadcrumbs'
import { Button, Input, Select } from '@/components/ui'
import { SummaryRow } from '@/components/shopper/SummaryRow'
import { t } from '@/i18n'

const countries = ['Palestine', 'Jordan', 'Lebanon', 'Egypt', 'UAE', 'Qatar', 'Saudi Arabia'].map((c) => ({ value: c, label: c }))

type Method = 'card' | 'cod'

interface Form {
  name: string
  email: string
  phone: string
  line1: string
  city: string
  country: string
  postalCode: string
  cardNumber: string
  expiry: string
  cvc: string
}

type Errors = Partial<Record<keyof Form, string>>

function validate(f: Form, method: Method): Errors {
  const e: Errors = {}
  if (f.name.trim().length < 3) e.name = 'Enter your full name.'
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email address.'
  if (f.phone.replace(/\D/g, '').length < 8) e.phone = 'Enter a phone number with at least 8 digits.'
  if (f.line1.trim().length < 4) e.line1 = 'Enter a street address.'
  if (!f.city.trim()) e.city = 'Enter a city.'
  if (!/^\d{3,10}$/.test(f.postalCode.trim())) e.postalCode = 'Enter a numeric postal code.'
  if (method === 'card') {
    if (f.cardNumber.replace(/\s/g, '').length !== 16) e.cardNumber = 'Enter the 16-digit card number.'
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(f.expiry)) e.expiry = 'Use MM/YY.'
    if (!/^\d{3,4}$/.test(f.cvc)) e.cvc = '3 or 4 digits.'
  }
  return e
}

function Section({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6">
      <h2 className="flex items-center gap-3 font-sans text-base font-semibold">
        <span className="flex size-6 items-center justify-center rounded-full bg-ink text-xs text-white">{step}</span>
        {title}
      </h2>
      <div className="mt-5">{children}</div>
    </section>
  )
}

export default function CheckoutPage() {
  useDocumentTitle('Checkout')
  const { lines, subtotal, shipping, total, items, clear } = useCart()
  const { toast } = useToast()
  const navigate = useNavigate()
  const me = customers.find((c) => c.id === CURRENT_CUSTOMER_ID)!
  const [method, setMethod] = useState<Method>('card')
  const [form, setForm] = useState<Form>({
    name: me.name, email: me.email, phone: me.phone, line1: '', city: me.city, country: me.country, postalCode: '',
    cardNumber: '', expiry: '', cvc: '',
  })
  const [errors, setErrors] = useState<Errors>({})
  const [placing, setPlacing] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  if (lines.length === 0 && !placing) return <Navigate to="/cart" replace />

  const field = (key: keyof Form, format?: (v: string) => string) => ({
    value: form[key],
    error: errors[key],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const v = format ? format(e.target.value) : e.target.value
      setForm((f) => ({ ...f, [key]: v }))
      if (errors[key]) setErrors((x) => ({ ...x, [key]: undefined }))
    },
  })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs = validate(form, method)
    setErrors(errs)
    if (Object.keys(errs).length) {
      document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setPlacing(true)
    setSubmitError(null)
    try {
      const orders = await orderService.place({
        customer: { name: form.name, email: form.email, phone: form.phone },
        shippingAddress: { line1: form.line1, city: form.city, country: form.country, postalCode: form.postalCode },
        items,
        paymentMethod: method === 'card' ? `Visa •••• ${form.cardNumber.replace(/\s/g, '').slice(-4)}` : 'Cash on delivery',
      })
      clear()
      toast({ title: t("Order placed"), description: orders.length > 1 ? t('{n} stores are preparing your items.', { n: orders.length }) : t('Order {id} confirmed.', { id: orders[0].id }) })
      navigate(`/order-success/${orders[0].id}`, { replace: true })
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'We couldn’t place the order. Try again.')
      setPlacing(false)
    }
  }

  return (
    <div className="container-page py-10">
      <Breadcrumbs items={[{ label: t("Cart"), to: '/cart' }, { label: t("Checkout") }]} />
      <h1 className="mt-4 text-4xl font-semibold">{t("Checkout")}</h1>

      <form onSubmit={submit} noValidate className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_400px] lg:gap-12">
        <div className="space-y-5">
          <Section step={1} title={t("Contact")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label={t("Full name")} autoComplete="name" containerClassName="sm:col-span-2" {...field('name')} />
              <Input label={t("Email")} type="email" autoComplete="email" {...field('email')} />
              <Input label={t("Phone")} type="tel" autoComplete="tel" {...field('phone')} />
            </div>
          </Section>

          <Section step={2} title={t("Shipping address")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label={t("Address")} autoComplete="street-address" placeholder={t("Street and building number")} containerClassName="sm:col-span-2" {...field('line1')} />
              <Input label={t("City")} autoComplete="address-level2" {...field('city')} />
              <Select label={t("Country")} options={countries.map((c) => ({ ...c, label: t(c.label) }))} {...field('country')} />
              <Input label={t("Postal code")} autoComplete="postal-code" inputMode="numeric" {...field('postalCode')} />
            </div>
          </Section>

          <Section step={3} title={t("Payment")}>
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                { value: 'card', label: t("Card"), desc: 'Visa, Mastercard', icon: CreditCard },
                { value: 'cod', label: t("Cash on delivery"), desc: 'Pay the courier', icon: Banknote },
              ] as const).map((m) => (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={method === m.value}
                  onClick={() => setMethod(m.value)}
                  className={cn('flex items-center gap-3 rounded-xl border p-4 text-start transition', method === m.value ? 'border-brand-600 bg-brand-50/60 ring-1 ring-brand-600' : 'border-line hover:border-stone-300')}
                >
                  <m.icon className={cn('size-5', method === m.value ? 'text-brand-700' : 'text-muted')} />
                  <span>
                    <span className="block text-sm font-medium text-ink">{t(m.label)}</span>
                    <span className="block text-xs text-muted">{t(m.desc)}</span>
                  </span>
                </button>
              ))}
            </div>
            {method === 'card' && (
              <div className="mt-5 grid animate-fade gap-4 sm:grid-cols-4">
                <Input
                  label={t("Card number")}
                  inputMode="numeric"
                  autoComplete="cc-number"
                  placeholder="4242 4242 4242 4242"
                  containerClassName="sm:col-span-2"
                  {...field('cardNumber', (v) => v.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim())}
                />
                <Input label={t("Expiry")} placeholder={t("MM/YY")} autoComplete="cc-exp" {...field('expiry', (v) => v.replace(/\D/g, '').slice(0, 4).replace(/^(\d{2})(\d)/, '$1/$2'))} />
                <Input label={t("CVC")} inputMode="numeric" placeholder="123" autoComplete="cc-csc" {...field('cvc', (v) => v.replace(/\D/g, '').slice(0, 4))} />
                <p className="flex items-center gap-2 text-xs text-muted sm:col-span-4">
                  <ShieldCheck className="size-3.5" /> {t("Demo checkout — no card is charged. Any 16 digits work.")}
                </p>
              </div>
            )}
          </Section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-soft">
            <h2 className="font-sans text-base font-semibold">{t("Order summary")}</h2>
            <ul className="mt-5 max-h-80 space-y-4 overflow-y-auto pe-1">
              {lines.map((l) => (
                <li key={l.productId} className="flex items-center gap-3">
                  <div className="relative">
                    <ProductImage product={l.product} className="size-14 rounded-xl" />
                    <span className="absolute -top-1.5 -end-1.5 flex size-5 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-white">{l.quantity}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{t(l.product.name)}</p>
                    <p className="text-xs text-muted">{l.store?.name}</p>
                  </div>
                  <p className="text-sm font-medium tabular-nums">{formatPrice(l.lineTotal)}</p>
                </li>
              ))}
            </ul>
            <div className="my-5 border-t border-line" />
            <div className="space-y-3">
              <SummaryRow label={t("Subtotal")} value={formatPrice(subtotal)} />
              <SummaryRow label={t("Shipping")} value={shipping === 0 ? t('Free') : formatPrice(shipping)} />
            </div>
            <div className="my-5 border-t border-line" />
            <SummaryRow label={t("Total")} value={formatPrice(total)} strong />
            {submitError && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{t(submitError)}</p>}
            <Button type="submit" size="lg" className="mt-6 w-full" loading={placing} leftIcon={<Lock className="size-4" />}>
              {placing ? t("Placing order") : t('Place order · {total}', { total: formatPrice(total) })}
            </Button>
          </div>
        </aside>
      </form>
    </div>
  )
}

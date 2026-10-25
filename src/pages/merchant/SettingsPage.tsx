import { useEffect, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { Building2, Phone, RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { Store, StoreCategory } from '@/types'
import { merchantService } from '@/services/api'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { allStoreCategories } from '@/lib/categories'
import { announceStoreUpdated } from '@/lib/events'
import { cn } from '@/lib/utils'
import { PageHeader, Panel } from '@/components/merchant/Cards'
import { Awning, StoreLogo } from '@/components/shared/Brand'
import { Button, ConfirmDialog, ErrorState, Input, LoadingState, Select, Switch, Textarea } from '@/components/ui'
import { t } from '@/i18n'

type Section = 'profile' | 'contact' | 'preferences'

const sections: { value: Section; label: string; icon: typeof Building2; description: string }[] = [
  { value: 'profile', label: 'Store profile', icon: Building2, description: 'Name, description, logo and category' },
  { value: 'contact', label: 'Contact', icon: Phone, description: 'How customers reach you' },
  { value: 'preferences', label: 'Preferences', icon: SlidersHorizontal, description: 'Currency, timezone and status' },
]

const brandColors = ['#1f5fbf', '#2f6b4f', '#9a6b4f', '#b4506f', '#a06c12', '#7a4a2a', '#2a2a33', '#d06a24', '#5b4bb7', '#0f766e']

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid gap-3 border-b border-line py-6 first:pt-0 last:border-0 last:pb-0 md:grid-cols-[220px_1fr] md:gap-8">
      <div>
        <p className="text-sm font-medium text-ink">{label}</p>
        {hint && <p className="mt-1 text-[13px] text-muted">{hint}</p>}
      </div>
      <div className="max-w-xl">{children}</div>
    </div>
  )
}

export default function SettingsPage() {
  useDocumentTitle('Settings')
  const { session } = useAuth()
  const { toast } = useToast()
  const { data, error, reload } = useAsync(() => merchantService.getStore(), [session?.storeId])
  const [section, setSection] = useState<Section>('profile')
  const [form, setForm] = useState<Store | null>(null)
  const [saving, setSaving] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)

  useEffect(() => {
    if (data) setForm(data)
  }, [data])

  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!form || !data) return <LoadingState label={t("Loading settings")} />

  const dirty = JSON.stringify(form) !== JSON.stringify(data)
  const bind = (key: 'name' | 'tagline' | 'description' | 'email' | 'phone' | 'address' | 'location' | 'shippingNote' | 'currency' | 'timezone' | 'category') => ({
    value: form[key],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [key]: e.target.value }),
  })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (form.name.trim().length < 3) return toast({ title: t("Store name is too short"), description: t("Use at least 3 characters."), variant: 'error' })
    setSaving(true)
    try {
      const updated = await merchantService.updateStore({
        name: form.name.trim(), monogram: form.monogram.slice(0, 2).toUpperCase(), tagline: form.tagline, description: form.description,
        category: form.category as StoreCategory, color: form.color, email: form.email, phone: form.phone, address: form.address,
        location: form.location, shippingNote: form.shippingNote, currency: form.currency, timezone: form.timezone, status: form.status,
      })
      setForm(updated)
      reload()
      announceStoreUpdated()
      toast({ title: t("Settings saved") })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader title={t("Settings")} description={t("Manage how your store looks and works.")} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
        <nav className="flex gap-1 overflow-x-auto scrollbar-none lg:flex-col" aria-label={t("Settings sections")}>
          {sections.map((s) => (
            <button
              key={s.value}
              onClick={() => setSection(s.value)}
              aria-current={section === s.value ? 'page' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm font-medium transition',
                section === s.value ? 'bg-surface text-ink shadow-soft ring-1 ring-line' : 'text-muted hover:bg-stone-100 hover:text-ink',
              )}
            >
              <s.icon className="size-4" />
              {t(s.label)}
            </button>
          ))}
        </nav>

        <form onSubmit={save} className="min-w-0">
          <Panel>
            <div className="mb-6">
              <h2 className="font-sans text-base font-semibold">{t(sections.find((s) => s.value === section)?.label ?? "")}</h2>
              <p className="text-sm text-muted">{t(sections.find((s) => s.value === section)?.description ?? "")}</p>
            </div>

            {section === 'profile' && (
              <div className="animate-fade">
                <Row label={t("Logo")} hint={t("Your monogram and brand colour appear on your storefront, awning and orders.")}>
                  <div className="flex items-center gap-5">
                    <div className="w-36 overflow-hidden rounded-2xl border border-line">
                      <Awning color={form.color} className="h-4" stripe={10} />
                      <div className="flex justify-center py-4" style={{ backgroundColor: form.tint }}>
                        <StoreLogo store={form} size="lg" />
                      </div>
                    </div>
                    <div className="flex-1 space-y-3">
                      <Input label={t("Monogram")} maxLength={2} value={form.monogram} onChange={(e) => setForm({ ...form, monogram: e.target.value.toUpperCase() })} className="w-20" />
                      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("Brand colour")}>
                        {brandColors.map((c) => (
                          <button
                            key={c}
                            type="button"
                            role="radio"
                            aria-checked={form.color === c}
                            aria-label={c}
                            onClick={() => setForm({ ...form, color: c })}
                            className={cn('size-7 rounded-full ring-offset-2 transition', form.color === c ? 'ring-2 ring-ink' : 'hover:scale-110')}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </Row>
                <Row label={t("Store name")}><Input aria-label={t("Store name")} {...bind('name')} /></Row>
                <Row label={t("Tagline")} hint={t("One line shown under your store name.")}><Input aria-label={t("Tagline")} maxLength={80} {...bind('tagline')} /></Row>
                <Row label={t("Description")} hint={t("Shown in the About section of your storefront.")}><Textarea aria-label={t("Description")} rows={4} {...bind('description')} /></Row>
                <Row label={t("Category")}><Select aria-label={t("Category")} options={allStoreCategories.map((c) => ({ value: c, label: c }))} {...bind('category')} /></Row>
              </div>
            )}

            {section === 'contact' && (
              <div className="animate-fade">
                <Row label={t("Support email")} hint={t("Customers reply to order emails here.")}><Input aria-label={t("Support email")} type="email" {...bind('email')} /></Row>
                <Row label={t("Phone")}><Input aria-label={t("Phone")} type="tel" {...bind('phone')} /></Row>
                <Row label={t("Address")} hint={t("Used for returns and invoices.")}><Input aria-label={t("Address")} {...bind('address')} /></Row>
                <Row label={t("City")}><Input aria-label={t("City")} {...bind('location')} /></Row>
              </div>
            )}

            {section === 'preferences' && (
              <div className="animate-fade">
                <Row label={t("Currency")} hint={t("Prices are shown to shoppers in this currency.")}>
                  <Select aria-label={t("Currency")} options={[{ value: 'USD', label: t("US Dollar (USD)") }, { value: 'ILS', label: t("Israeli Shekel (ILS)") }, { value: 'JOD', label: t("Jordanian Dinar (JOD)") }, { value: 'EUR', label: t("Euro (EUR)") }]} {...bind('currency')} />
                </Row>
                <Row label={t("Timezone")} hint={t("Used for order times and daily reports.")}>
                  <Select aria-label={t("Timezone")} options={['Asia/Hebron', 'Asia/Jerusalem', 'Asia/Amman', 'Asia/Beirut', 'Africa/Cairo', 'Asia/Dubai', 'Europe/London'].map((t) => ({ value: t, label: t.replace('_', ' ') }))} {...bind('timezone')} />
                </Row>
                <Row label={t("Shipping message")} hint={t("Shown on your store header and product pages.")}><Input aria-label={t("Shipping message")} {...bind('shippingNote')} /></Row>
                <Row label={t("Store status")}>
                  <Switch
                    label={form.status === 'active' ? t("Open for orders") : t("Paused")}
                    description={form.status === 'active' ? t("Your store appears in listings and search.") : t("Your store is hidden from the marketplace.")}
                    checked={form.status === 'active'}
                    onChange={(v) => setForm({ ...form, status: v ? 'active' : 'paused' })}
                  />
                </Row>
                <Row label={t("Demo data")} hint={t("Restore every store, product and order to the original sample data.")}>
                  <Button variant="outline" leftIcon={<RotateCcw className="size-4" />} onClick={() => setResetOpen(true)}>{t("Reset demo data")}</Button>
                </Row>
              </div>
            )}
          </Panel>

          <div className={cn('sticky bottom-4 mt-4 flex items-center justify-end gap-3 rounded-2xl border border-line bg-surface/95 p-3 shadow-lift backdrop-blur transition', dirty ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0')}>
            <p className="me-auto ps-2 text-sm text-muted">{t("You have unsaved changes")}</p>
            <Button variant="ghost" onClick={() => setForm(data)}>{t("Discard")}</Button>
            <Button type="submit" loading={saving}>{t("Save changes")}</Button>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={resetOpen}
        title={t("Reset all demo data?")}
        description={t("Products you added, orders you placed and settings you changed will be replaced with the original sample data.")}
        confirmLabel={t("Reset data")}
        onConfirm={() => {
          merchantService.resetDemoData()
          window.location.reload()
        }}
        onClose={() => setResetOpen(false)}
      />
    </>
  )
}

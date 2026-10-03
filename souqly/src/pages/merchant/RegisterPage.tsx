import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import type { StoreCategory } from '@/types'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { allStoreCategories } from '@/lib/categories'
import { AuthLayout } from '@/layouts/AuthLayout'
import { Button, Checkbox, Input, Select } from '@/components/ui'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

interface Form {
  fullName: string
  storeName: string
  email: string
  password: string
  confirm: string
  category: StoreCategory | ''
  terms: boolean
}

type Errors = Partial<Record<keyof Form | 'form', string>>

function strength(pw: string) {
  let s = 0
  if (pw.length >= 8) s++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++
  if (/\d/.test(pw)) s++
  if (/[^A-Za-z0-9]/.test(pw)) s++
  return s
}

export default function RegisterPage() {
  useDocumentTitle('Open a store')
  const { session, register } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState<Form>({ fullName: '', storeName: '', email: '', password: '', confirm: '', category: '', terms: false })
  const [errors, setErrors] = useState<Errors>({})
  const [loading, setLoading] = useState(false)

  if (session) return <Navigate to="/merchant/dashboard" replace />

  const bind = (key: Exclude<keyof Form, 'terms'>) => ({
    value: form[key],
    error: errors[key],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setForm((f) => ({ ...f, [key]: e.target.value }))
      setErrors((x) => ({ ...x, [key]: undefined }))
    },
  })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: Errors = {}
    if (form.fullName.trim().length < 3) errs.fullName = 'Enter your full name.'
    if (form.storeName.trim().length < 3) errs.storeName = 'Store name needs at least 3 characters.'
    if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = 'Enter a valid email address.'
    if (form.password.length < 8) errs.password = 'Use at least 8 characters.'
    if (form.confirm !== form.password) errs.confirm = 'Passwords don’t match.'
    if (!form.category) errs.category = 'Choose what your store sells.'
    if (!form.terms) errs.terms = 'Accept the terms to continue.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setLoading(true)
    try {
      await register({ fullName: form.fullName.trim(), storeName: form.storeName.trim(), email: form.email.trim(), password: form.password, category: form.category as StoreCategory })
      toast({ title: t("Store created"), description: t('{name} is live. Add your first product.', { name: form.storeName }) })
      navigate('/merchant/dashboard', { replace: true })
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Registration failed.' })
      setLoading(false)
    }
  }

  const pw = strength(form.password)

  return (
    <AuthLayout
      title={t("Open your store")}
      subtitle={t("Get a storefront, product catalogue and sales dashboard in one step.")}
      footer={<>{t("Already selling?")} <Link to="/merchant/login" className="font-medium text-brand-700 hover:underline">{t("Sign in")}</Link></>}
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={t("Full name")} autoComplete="name" {...bind('fullName')} />
          <Input label={t("Store name")} placeholder={t("e.g. Olive & Thyme")} {...bind('storeName')} />
        </div>
        <Input label={t("Email")} type="email" autoComplete="email" {...bind('email')} />
        <Select label={t("Store category")} placeholder={t("What do you sell?")} options={allStoreCategories.map((c) => ({ value: c, label: c }))} {...bind('category')} />
        <div>
          <Input label={t("Password")} type="password" autoComplete="new-password" {...bind('password')} />
          {form.password && (
            <div className="mt-2 flex gap-1" aria-label={`Password strength ${pw} of 4`}>
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={cn('h-1 flex-1 rounded-full', i < pw ? (pw <= 1 ? 'bg-red-500' : pw <= 2 ? 'bg-amber-500' : 'bg-emerald-500') : 'bg-stone-200')} />
              ))}
            </div>
          )}
        </div>
        <Input label={t("Confirm password")} type="password" autoComplete="new-password" {...bind('confirm')} />
        <Checkbox
          label={<>{t("I agree to the")} <span className="font-medium text-brand-700">{t("Merchant Terms")}</span> {t("and")} <span className="font-medium text-brand-700">{t("Privacy Policy")}</span></>}
          checked={form.terms}
          error={errors.terms}
          onChange={(e) => { setForm((f) => ({ ...f, terms: e.target.checked })); setErrors((x) => ({ ...x, terms: undefined })) }}
        />
        {errors.form && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{t(errors.form)}</p>}
        <Button type="submit" size="lg" className="w-full" loading={loading}>{t("Create store")}</Button>
      </form>
    </AuthLayout>
  )
}

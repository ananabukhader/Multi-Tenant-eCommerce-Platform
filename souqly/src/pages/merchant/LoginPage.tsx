import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { authService } from '@/services/api'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { AuthLayout } from '@/layouts/AuthLayout'
import { Button, Checkbox, Input, Modal } from '@/components/ui'
import { t } from '@/i18n'

export default function LoginPage() {
  useDocumentTitle('Merchant sign in')
  const { session, login } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('hello@techzone.store')
  const [password, setPassword] = useState('demo1234')
  const [show, setShow] = useState(false)
  const [remember, setRemember] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const demo = authService.demoAccounts()

  if (session) return <Navigate to="/merchant/dashboard" replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.')
    if (password.length < 6) return setError('Password must be at least 6 characters.')
    setLoading(true)
    try {
      const s = await login(email, password)
      toast({ title: t('Welcome back, {name}', { name: s.name.split(' ')[0] }) })
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from.startsWith('/merchant') ? from : '/merchant/dashboard', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.')
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title={t("Welcome back")}
      subtitle={t("Sign in to manage your store, orders and sales.")}
      footer={<>{t("New to Souqly?")} <Link to="/merchant/register" className="font-medium text-brand-700 hover:underline">{t("Open a store")}</Link></>}
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <Input label={t("Email")} type="email" autoComplete="email" leftIcon={<Mail />} value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input
          label={t("Password")}
          type={show ? 'text' : 'password'}
          autoComplete="current-password"
          leftIcon={<Lock />}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          rightSlot={
            <button type="button" onClick={() => setShow((s) => !s)} className="rounded-lg p-1.5 text-stone-400 hover:text-ink" aria-label={show ? t("Hide password") : t("Show password")}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          }
        />
        <div className="flex items-center justify-between">
          <Checkbox label={t("Remember me")} checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <button type="button" onClick={() => { setResetEmail(email); setResetOpen(true) }} className="text-sm font-medium text-brand-700 hover:underline">
            {t("Forgot password?")}
          </button>
        </div>
        {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{t(error)}</p>}
        <Button type="submit" size="lg" className="w-full" loading={loading}>{t("Sign in")}</Button>
      </form>

      <div className="mt-8 rounded-2xl border border-dashed border-line p-4">
        <p className="text-xs font-medium text-ink">{t("Demo accounts — each opens a different store")}</p>
        <div className="mt-2.5 space-y-1">
          {demo.map((d) => (
            <button
              key={d.email}
              type="button"
              onClick={() => { setEmail(d.email); setPassword('demo1234') }}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-start text-[13px] transition hover:bg-stone-100"
            >
              <span className="text-ink">{d.store}</span>
              <span className="text-muted">{d.email}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{t("Password for all: demo1234")}</p>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t("Reset your password")}
        description={t("We’ll email you a link to choose a new password.")}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setResetOpen(false)}>{t("Cancel")}</Button>
            <Button onClick={() => { setResetOpen(false); toast({ title: t("Reset link sent"), description: resetEmail, variant: 'info' }) }}>{t("Send reset link")}</Button>
          </>
        }
      >
        <Input label={t("Email")} type="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} />
      </Modal>
    </AuthLayout>
  )
}

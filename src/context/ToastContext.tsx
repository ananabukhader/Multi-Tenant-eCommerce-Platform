import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

type ToastVariant = 'success' | 'error' | 'info'

interface Toast {
  id: number
  title: string
  description?: string
  variant: ToastVariant
}

interface ToastApi {
  toast: (t: { title: string; description?: string; variant?: ToastVariant }) => void
}

const ToastContext = createContext<ToastApi | null>(null)

const icons = { success: CheckCircle2, error: XCircle, info: Info }
const iconColors = { success: 'text-emerald-600', error: 'text-red-600', info: 'text-brand-600' }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  const toast = useCallback<ToastApi['toast']>(
    ({ title, description, variant = 'success' }) => {
      const id = Date.now() + Math.random()
      setToasts((t) => [...t.slice(-2), { id, title, description, variant }])
      setTimeout(() => dismiss(id), 3800)
    },
    [dismiss],
  )

  const value = useMemo(() => ({ toast }), [toast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6"
      >
        {toasts.map((item) => {
          const Icon = icons[item.variant]
          return (
            <div
              key={item.id}
              role="status"
              className="pointer-events-auto flex w-full max-w-sm animate-toast items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-pop"
            >
              <Icon className={cn('mt-0.5 size-5 shrink-0', iconColors[item.variant])} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{t(item.title)}</p>
                {item.description && <p className="mt-0.5 text-sm text-muted">{t(item.description)}</p>}
              </div>
              <button
                onClick={() => dismiss(item.id)}
                className="rounded-md p-1 text-muted transition hover:bg-stone-100 hover:text-ink"
                aria-label={t("Dismiss notification")}
              >
                <X className="size-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}

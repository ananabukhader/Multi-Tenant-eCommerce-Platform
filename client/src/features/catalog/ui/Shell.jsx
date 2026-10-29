// Wraps every storefront page: language + direction, toasts, the language switch and the page fade-in.
// Direction is set on this wrapper only, so the shared top bar and other pages keep their layout.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CheckCircle2, Info, Languages, X, XCircle } from 'lucide-react';
import { cn } from './utils.js';
import { getLang, setLang, subscribeLang, t } from './i18n.js';
import './souqly.css';

const ToastContext = createContext(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <Shell>');
  return ctx;
}

const toastIcons = { success: CheckCircle2, error: XCircle, info: Info };
const toastColors = { success: 'text-emerald-600', error: 'text-red-600', info: 'text-brand-600' };

function useToasts() {
  const [toasts, setToasts] = useState([]);
  const dismiss = useCallback((id) => setToasts((all) => all.filter((x) => x.id !== id)), []);
  const toast = useCallback(({ title, description, variant = 'success' }) => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all.slice(-2), { id, title, description, variant }]);
    setTimeout(() => dismiss(id), 3800);
  }, [dismiss]);
  return { toasts, toast, dismiss };
}

export function LanguageSwitcher({ lang, className }) {
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
      lang={lang === 'ar' ? 'en' : 'ar'}
      aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
      className={cn('inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-[13px] font-medium text-ink shadow-soft transition hover:bg-stone-50', className)}
    >
      <Languages className="size-4" />
      {lang === 'ar' ? 'English' : 'العربية'}
    </button>
  );
}

export default function Shell({ children }) {
  const [lang, setLangState] = useState(getLang);
  const { pathname } = useLocation();
  const { toasts, toast, dismiss } = useToasts();
  const api = useMemo(() => ({ toast }), [toast]);

  useEffect(() => subscribeLang(setLangState), []);
  useEffect(() => {
    document.documentElement.classList.add('sq-page');
    return () => document.documentElement.classList.remove('sq-page');
  }, []);
  // Block body: scrollTo may return a value, which must not become the effect cleanup.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <ToastContext.Provider value={api}>
      <div className="sq-root" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <div className="flex justify-end pb-3">
          <LanguageSwitcher lang={lang} />
        </div>
        {/* Keyed on language and path: the page re-renders in the new language and fades in on navigation. */}
        <div key={`${lang}|${pathname}`} className="animate-page">{children}</div>

        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6">
          {toasts.map((item) => {
            const Icon = toastIcons[item.variant];
            return (
              <div key={item.id} role="status" className="pointer-events-auto flex w-full max-w-sm animate-toast items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-pop">
                <Icon className={cn('mt-0.5 size-5 shrink-0', toastColors[item.variant])} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{item.title}</p>
                  {item.description && <p className="mt-0.5 text-sm text-muted">{item.description}</p>}
                </div>
                <button onClick={() => dismiss(item.id)} className="rounded-md p-1 text-muted transition hover:bg-stone-100 hover:text-ink" aria-label={t('Dismiss notification')}>
                  <X className="size-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

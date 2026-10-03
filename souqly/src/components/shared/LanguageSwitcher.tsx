import { Languages } from 'lucide-react'
import { useLanguage } from '@/context/LanguageContext'
import { cn } from '@/lib/utils'

export function LanguageSwitcher({ className, tone = 'light', compact = false }: { className?: string; tone?: 'light' | 'dark'; compact?: boolean }) {
  const { lang, toggle } = useLanguage()
  return (
    <button
      type="button"
      onClick={toggle}
      lang={lang === 'ar' ? 'en' : 'ar'}
      aria-label={lang === 'ar' ? "Switch to English" : 'التبديل إلى العربية'}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-medium transition',
        compact && 'max-sm:px-2',
        tone === 'dark' ? 'text-brand-200 hover:bg-white/10 hover:text-white' : 'text-ink hover:bg-stone-100',
        className,
      )}
    >
      <Languages className="size-4" />
      {lang === 'ar' ? "English" : 'العربية'}
    </button>
  )
}

import { Fragment, createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { getLang, setLangGlobal } from '@/i18n'
import type { Lang } from '@/i18n'

interface LanguageApi {
  lang: Lang
  setLang: (lang: Lang) => void
  toggle: () => void
}

const LanguageContext = createContext<LanguageApi | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setState] = useState<Lang>(getLang)

  const setLang = useCallback((next: Lang) => {
    setLangGlobal(next)
    setState(next)
  }, [])
  const toggle = useCallback(() => setLang(getLang() === 'ar' ? 'en' : 'ar'), [setLang])
  const value = useMemo(() => ({ lang, setLang, toggle }), [lang, setLang, toggle])

  // Keyed fragment: every screen re-renders in the new language and direction.
  return (
    <LanguageContext.Provider value={value}>
      <Fragment key={lang}>{children}</Fragment>
    </LanguageContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider')
  return ctx
}

import { useEffect } from 'react'
import { t } from '@/i18n'

export function useDocumentTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${t(title)} · Souqly` : t('Souqly — Independent stores, one marketplace')
  }, [title])
}

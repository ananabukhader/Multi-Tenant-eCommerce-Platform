import { Compass } from 'lucide-react'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { ButtonLink, EmptyState } from '@/components/ui'
import { t } from '@/i18n'

export default function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <EmptyState
      icon={Compass}
      title={t("This page doesn’t exist")}
      description={t("The link may be broken or the page may have moved.")}
      action={<div className="flex gap-2"><ButtonLink to="/">{t("Go to the marketplace")}</ButtonLink><ButtonLink to="/stores" variant="outline">{t("Browse stores")}</ButtonLink></div>}
      className="py-32"
    />
  )
}

import { AlertTriangle } from 'lucide-react'
import { Button } from './Button'
import { Modal } from './Modal'
import { t } from '@/i18n'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
  loading?: boolean
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmDialog({ open, title, description, confirmLabel, cancelLabel = 'Cancel', tone = 'danger', loading, onConfirm, onClose }: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>{cancelLabel}</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </>
      }
    >
      <div className="flex gap-4 pt-2">
        <div className={tone === 'danger' ? 'flex size-11 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600' : 'flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700'}>
          <AlertTriangle className="size-5" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-ink">{t(title)}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{t(description)}</p>
        </div>
      </div>
    </Modal>
  )
}

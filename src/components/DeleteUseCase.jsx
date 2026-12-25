import { useRef } from 'react'
import { useT } from '../i18n'
import { isContentLocked, statusLabel } from '../lib/statuses'
import ConfirmDialog from './ConfirmDialog'

// The "Delete" button and its confirmation, the same on "My use cases" and "Review".
// The page decides who sees the button (canDelete) and sends the request.

export function DeleteButton({ item, onDelete }) {
  const { t } = useT()
  return (
    <button
      type="button"
      onClick={() => onDelete(item)}
      aria-label={t('deleteUseCase.label', { title: item.title })}
      className="btn btn-delete-outline btn-sm"
    >
      {t('common.delete')}
    </button>
  )
}

export function DeleteDialog({ item, busy, error, onConfirm, onCancel }) {
  const { t } = useT()
  const sending = useRef(false)

  // busy disables the button only after the next render; this also stops a second click before that.
  async function confirmOnce() {
    if (sending.current) return
    sending.current = true
    await onConfirm()
    sending.current = false
  }

  const title = <span className="wrap-anywhere font-semibold text-heading">{item.title}</span>
  let text
  if (isContentLocked(item)) {
    // Past Idea (only reviewer and admin get here): name the status and always warn about the comments.
    const status = <span className="font-semibold text-heading">{statusLabel(item.status, t)}</span>
    text = t('deleteUseCase.textPastIdea', { title, status })
  } else if (item.use_case_comments?.length > 0) {
    text = t('deleteUseCase.textWithComments', { title })
  } else {
    text = t('deleteUseCase.text', { title })
  }
  return (
    <ConfirmDialog
      title={t('deleteUseCase.title')}
      confirmLabel={t('deleteUseCase.confirm')}
      busy={busy}
      error={error}
      onConfirm={confirmOnce}
      onCancel={onCancel}
    >
      <p>{text}</p>
    </ConfirmDialog>
  )
}

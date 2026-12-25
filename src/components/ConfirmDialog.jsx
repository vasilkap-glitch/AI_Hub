import { useEffect, useRef } from 'react'
import { useT } from '../i18n'
import { ErrorMessage, primaryButtonClass, secondaryButtonClass } from './FormField'
import { TrashIcon } from './icons'

// Simple "are you sure?" dialog. Escape or Cancel closes it.
// busyLabel: text of the button while the request runs; without it "Deleting…".
// destructive={false}: a normal button without the bin icon, for actions that remove nothing.
export default function ConfirmDialog({ title, children, confirmLabel, busyLabel, destructive = true, busy, error, onConfirm, onCancel }) {
  const { t } = useT()
  const cancelRef = useRef(null)
  const sending = useRef(false)

  // busy disables the button only after the next render; this also stops a second click before that.
  async function confirmOnce() {
    if (sending.current) return
    sending.current = true
    await onConfirm()
    sending.current = false
  }

  useEffect(() => {
    cancelRef.current?.focus()
    function onKey(e) {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-page/80 px-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="w-full max-w-md card border-t-3 border-t-brand p-5 shadow-2xl sm:p-6"
      >
        <h2 id="confirm-title" className="font-display text-xl font-bold text-heading">
          {title}
        </h2>
        <div className="mt-2 text-sm text-body">{children}</div>
        {error && (
          <div className="mt-3">
            <ErrorMessage>{error}</ErrorMessage>
          </div>
        )}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={busy} className={secondaryButtonClass}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={confirmOnce}
            disabled={busy}
            className={destructive ? 'btn btn-delete' : primaryButtonClass}
          >
            {destructive && <TrashIcon className="h-4 w-4" />}
            {busy ? (busyLabel ?? t('confirm.deleting')) : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

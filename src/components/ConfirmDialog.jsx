import { useEffect, useRef } from 'react'
import { useT } from '../i18n'
import { ErrorMessage, secondaryButtonClass } from './FormField'

// Simple "are you sure?" dialog. Escape or Cancel closes it.
export default function ConfirmDialog({ title, children, confirmLabel, busy, error, onConfirm, onCancel }) {
  const { t } = useT()
  const cancelRef = useRef(null)

  useEffect(() => {
    cancelRef.current?.focus()
    function onKey(e) {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 px-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="w-full max-w-md rounded-2xl border-t-4 border-danger bg-white p-5 shadow-xl sm:p-6"
      >
        <h2 id="confirm-title" className="font-display text-xl font-bold text-ink">
          {title}
        </h2>
        <div className="mt-2 text-sm text-muted">{children}</div>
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
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex items-center justify-center rounded-lg bg-danger px-4 py-2.5 font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? t('confirm.deleting') : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

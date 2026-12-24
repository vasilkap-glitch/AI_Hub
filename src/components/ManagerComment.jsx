import { useId, useState } from 'react'
import { useT } from '../i18n'
import { formatDateTime } from '../lib/useCases'
import { splitComments } from '../lib/comments'

// Read-only manager comment: gold left border, small uppercase label, date and time, the text with
// its line breaks. Renders nothing when there is no comment. Used at the top of CommentThread.
// comments: all comments of the use case; the old versions of the manager comment are shown here.
// onEdit (Review only) adds the "Edit" button.
export default function ManagerComment({ text, at, comments, onEdit, editLabel }) {
  const { t } = useT()
  const { previousVersions } = splitComments(comments)
  if (!text && previousVersions.length === 0) return null
  return (
    <div className="rounded-lg border-l-4 border-gold bg-paper px-3 py-2">
      <div className="flex items-start justify-between gap-2">
        <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
          <span className="font-semibold uppercase tracking-wider text-gold-text">{t('common.managerComment')}</span>
          {at && <time dateTime={at}>{formatDateTime(at)}</time>}
        </p>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={editLabel}
            className="rounded-md border border-black/20 bg-white px-2.5 py-1 text-xs font-medium text-ink transition hover:bg-paper"
          >
            {t('common.edit')}
          </button>
        )}
      </div>
      <p className="mt-0.5 whitespace-pre-line text-sm text-ink wrap-anywhere">{text}</p>
      {previousVersions.length > 0 && <PreviousVersions versions={previousVersions} />}
    </div>
  )
}

// Collapsed list of the old texts, newest first.
function PreviousVersions({ versions }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="mt-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id}
        className="rounded text-xs font-semibold text-gold-text underline underline-offset-2 hover:text-ink"
      >
        {t('comments.previousVersions', { count: versions.length })}
      </button>
      <ul id={id} hidden={!open} className="mt-1.5 space-y-1.5 text-xs text-muted">
        {versions.map((version) => (
          <li key={version.id} className="border-t border-black/10 pt-1.5">
            {version.date && <p className="font-semibold">{version.date}</p>}
            <p className="whitespace-pre-line wrap-anywhere">{version.text}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

import { useEffect, useId, useRef, useState } from 'react'
import { useT } from '../i18n'
import { MAX_COMMENT_LENGTH, formatDateTime } from '../lib/useCases'
import { splitComments } from '../lib/comments'
import { ErrorMessage, inputClass } from './FormField'
import ManagerComment from './ManagerComment'

// How many comments are visible before the user opens the earlier ones.
const NEWEST_COUNT = 10

// The comments under one use case: the manager comment on top (read-only), then the thread from
// oldest to newest, then "Add comment". That button is replaced by the comment field with Save and Cancel.
//
// onSave(item, text) saves and returns '' when everything was saved, otherwise the error to show.
// The field closes only after ''; after an error the typed text stays.
// statusDraft (Review only): a status that is chosen but not saved yet. It opens the field and
// makes the comment required for the status change. onCancel restores the old status.
// onSaveManagerComment(item, text) (Review only, when the user may change it) adds "Edit" to the manager comment; the field then
// takes the place of the manager comment. Only one field can be open at a time.
export default function CommentThread({
  item,
  onSave,
  onCancel,
  onSaveManagerComment,
  statusDraft = null,
  className = '',
}) {
  const { t } = useT()
  const [openedBy, setOpenedBy] = useState(null) // null = closed, 'button', 'status' or 'edit'

  useEffect(() => {
    if (statusDraft) setOpenedBy((current) => current ?? 'status')
  }, [statusDraft])

  function close() {
    setOpenedBy(null)
  }

  return (
    <section aria-label={t('comments.sectionLabel', { title: item.title })} className={`max-w-3xl space-y-2 ${className}`}>
      {openedBy === 'edit' ? (
        <CommentForm
          label={t('common.managerComment')}
          initialText={item.manager_comment}
          emptyMessage={t('comments.managerEmpty')}
          takeFocus
          onSave={(text) => onSaveManagerComment(item, text)}
          onClose={close}
          onCancel={onCancel}
        />
      ) : (
        <ManagerComment
          text={item.manager_comment}
          at={item.manager_comment_at}
          comments={item.use_case_comments}
          onEdit={onSaveManagerComment && !openedBy ? () => setOpenedBy('edit') : undefined}
          editLabel={t('comments.editManagerLabel', { title: item.title })}
        />
      )}

      <CommentList comments={item.use_case_comments} />

      {(openedBy === 'button' || openedBy === 'status') && (
        <CommentForm
          label={t('comments.yourComment')}
          emptyMessage={statusDraft ? t('comments.missingForStatus') : t('comments.missing')}
          takeFocus={openedBy === 'button'}
          onSave={(text) => onSave(item, text)}
          onClose={close}
          onCancel={onCancel}
        />
      )}
      {!openedBy && (
        <button
          type="button"
          onClick={() => setOpenedBy('button')}
          aria-label={t('comments.addLabel', { title: item.title })}
          className="rounded-md border border-black/20 bg-white px-3 py-1.5 text-sm font-medium text-ink transition hover:bg-paper"
        >
          {t('comments.add')}
        </button>
      )}
    </section>
  )
}

// The comments from oldest to newest: the newest 10, and a button that opens the earlier ones.
// Old versions of the manager comment are left out; ManagerComment shows them.
export function CommentList({ comments }) {
  const { t } = useT()
  const [showAll, setShowAll] = useState(false)
  const listRef = useRef(null)

  const { thread } = splitComments(comments)
  const hiddenCount = showAll ? 0 : Math.max(0, thread.length - NEWEST_COUNT)
  const visible = thread.slice(hiddenCount)

  function showEarlier() {
    setShowAll(true)
    // The button disappears, so move keyboard focus to the list instead of losing it.
    listRef.current?.focus()
  }

  return (
    <>
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={showEarlier}
          className="rounded text-sm font-semibold text-gold-text underline underline-offset-2 hover:text-ink"
        >
          {t('comments.showEarlier', { count: hiddenCount })}
        </button>
      )}

      {visible.length > 0 && (
        <ul ref={listRef} tabIndex={-1} aria-label={t('common.comments')} className="space-y-2">
          {visible.map((comment) => (
            <Comment key={comment.id} comment={comment} />
          ))}
        </ul>
      )}
    </>
  )
}

function Comment({ comment }) {
  const { t } = useT()
  return (
    <li className="rounded-lg border border-black/10 bg-white px-3 py-2">
      <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
        <span className="min-w-0 text-sm font-semibold text-ink wrap-anywhere">{comment.author_name}</span>
        <span className="font-semibold text-gold-text">{t(`role.${comment.author_role}`)}</span>
        <time dateTime={comment.created_at}>{formatDateTime(comment.created_at)}</time>
      </p>
      <p className="mt-0.5 whitespace-pre-line text-sm text-ink wrap-anywhere">{comment.body}</p>
    </li>
  )
}

// Label, textarea and character counter, without a form or buttons of its own.
export function CommentField({ label, value, onChange, readOnly, invalid = false, fieldRef }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <textarea
        ref={fieldRef}
        id={id}
        rows={3}
        maxLength={MAX_COMMENT_LENGTH}
        value={value}
        readOnly={readOnly}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid}
        aria-describedby={`${id}-count`}
        className={`${inputClass} resize-y text-sm`}
      />
      <p id={`${id}-count`} className="mt-0.5 text-right text-xs text-muted">
        {value.length}/{MAX_COMMENT_LENGTH}
      </p>
    </div>
  )
}

function CommentForm({ label, initialText = '', emptyMessage, takeFocus, onSave, onClose, onCancel }) {
  const { t } = useT()
  const [body, setBody] = useState(initialText)
  const [saving, setSaving] = useState(false)
  const [missing, setMissing] = useState(false)
  const [saveError, setSaveError] = useState('')
  const formRef = useRef(null)
  const fieldRef = useRef(null)

  // Opened with the button: go to the field. Opened by the status dropdown: keep the focus there
  // (arrow keys still change the status) and only make sure the field is on the screen.
  useEffect(() => {
    const field = fieldRef.current
    if (takeFocus) {
      field?.focus()
      field?.setSelectionRange(field.value.length, field.value.length)
    } else formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [takeFocus])

  const error = missing ? emptyMessage : saveError

  async function handleSubmit(e) {
    e.preventDefault()
    const text = body.trim()
    setSaveError('')
    setMissing(!text)
    if (!text) {
      fieldRef.current?.focus()
      return
    }
    setSaving(true)
    const problem = await onSave(text)
    setSaving(false)
    if (problem) setSaveError(problem)
    else onClose()
  }

  function handleCancel() {
    onCancel?.()
    onClose()
  }

  return (
    // scroll margins: the sticky header and footer must not cover the form
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="scroll-mb-28 scroll-mt-32 space-y-2">
      <CommentField
        label={label}
        fieldRef={fieldRef}
        value={body}
        readOnly={saving}
        onChange={(value) => {
          setBody(value)
          setMissing(false)
          setSaveError('')
        }}
        invalid={Boolean(error)}
      />
      <ErrorMessage>{error}</ErrorMessage>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-gold-bright transition hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? t('common.saving') : t('common.save')}
        </button>
        <button
          type="button"
          onClick={handleCancel}
          disabled={saving}
          className="rounded-lg border border-black/20 bg-white px-4 py-2 text-sm font-medium text-ink transition hover:bg-paper disabled:cursor-not-allowed disabled:opacity-60"
        >
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}

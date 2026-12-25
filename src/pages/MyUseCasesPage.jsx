import { useCallback, useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { supabase } from '../lib/supabase'
import { hasRole, useAuth } from '../lib/auth'
import { COMMENT_COLUMNS, formatAiTool, formatHours, friendlyError } from '../lib/useCases'
import { formatArea, loadDepartments } from '../lib/areas'
import { addComment, appendComment } from '../lib/comments'
import { FIRST_STATUS, canDelete, isContentLocked, statusLabel } from '../lib/statuses'
import { ErrorMessage, primaryButtonClass } from '../components/FormField'
import UseCaseForm from '../components/UseCaseForm'
import StatusBadge from '../components/StatusBadge'
import { DeleteButton, DeleteDialog } from '../components/DeleteUseCase'
import ProblemPreview from '../components/ProblemPreview'
import CommentThread from '../components/CommentThread'

const COLUMNS = `id, user_id, title, problem, ai_tool, ai_tool_other, area_id, hours_saved_per_week, status, manager_comment, manager_comment_at, created_at, use_case_comments(${COMMENT_COLUMNS})`

// "My use cases": the logged-in user's own use cases, plus the form to add or edit one.
export default function MyUseCasesPage() {
  const { t } = useT()
  const { user, profile } = useAuth()

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [departments, setDepartments] = useState([])

  // null = form closed, 'new' = new use case, an object = editing that use case
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')

  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const topRef = useRef(null)

  const loadUseCases = useCallback(async () => {
    if (!user) return
    setLoadError('')
    // RLS lets a manager read everyone's rows, so filter by user_id here:
    // this page shows only the logged-in user's own use cases.
    const { data, error } = await supabase
      .from('use_cases')
      .select(COLUMNS)
      .eq('user_id', user.id)
      .is('deleted_at', null) // reviewer and admin may read deleted ones too
      .order('created_at', { ascending: false })
      .order('created_at', { referencedTable: 'use_case_comments', ascending: true })
    if (error) setLoadError(friendlyError(error, t('action.loadMyUseCases'), t))
    else setItems(data)
    setLoading(false)
  }, [user, t])

  useEffect(() => {
    loadUseCases()
  }, [loadUseCases])

  useEffect(() => {
    loadDepartments().then(({ data, error }) => {
      if (!error) setDepartments(data)
    })
  }, [])

  // Returns '' when the comment is saved, otherwise the error to show (see CommentThread).
  const saveComment = useCallback(async (item, text) => {
    const { comment, error } = await addComment(item.id, text, t)
    if (error) return error
    setItems((list) => appendComment(list, item.id, comment))
    return ''
  }, [t])

  function openForm(target) {
    setNotice('')
    setFormError('')
    setEditing(target)
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function closeForm() {
    setEditing(null)
    setFormError('')
  }

  // comment: only when editing, '' when the optional comment field is empty.
  async function handleSave(values, comment) {
    setSaving(true)
    setFormError('')
    const isNew = editing === 'new'

    // status and manager_comment are never sent. On insert the database sets status = 'Idea'.
    const { data, error } = isNew
      ? await supabase.from('use_cases').insert({ ...values, user_id: user.id }).select('id')
      : await supabase.from('use_cases').update(values).eq('id', editing.id).eq('user_id', user.id).is('deleted_at', null).select('id')

    if (error || (!isNew && data.length === 0)) {
      setSaving(false)
      // 42501 on an own use case: a reviewer or manager changed the status after the form was opened.
      const locked = !isNew && error?.code === '42501'
      setFormError(
        locked
          ? t('myUseCases.editLocked')
          : error
            ? friendlyError(error, t('action.saveUseCase'), t)
            : t('myUseCases.notFound'),
      )
      if (locked) loadUseCases()
      return
    }

    if (comment) {
      const { error: commentError } = await addComment(editing.id, comment, t)
      if (commentError) {
        // Stay in edit mode: the form keeps the typed text. Saving again repeats the same values.
        setSaving(false)
        setFormError(t('myUseCases.commentNotSaved', { error: commentError }))
        loadUseCases()
        return
      }
    }

    setSaving(false)
    setNotice(isNew ? t('myUseCases.added') : comment ? t('myUseCases.savedWithComment') : t('myUseCases.saved'))
    setEditing(null)
    loadUseCases()
  }

  async function handleDelete() {
    setDeleting(true)
    setDeleteError('')
    // Reviewer and admin may delete in any status; an author only while it is Idea.
    const anyStatus = hasRole(profile, 'reviewer')
    // Delete = mark as deleted. The database sets the real time and who did it.
    let query = supabase
      .from('use_cases')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', toDelete.id)
      .is('deleted_at', null)
    if (!anyStatus) query = query.eq('user_id', user.id).eq('status', FIRST_STATUS)
    const { data, error } = await query.select('id')
    setDeleting(false)
    if (error) {
      setDeleteError(friendlyError(error, t('action.deleteUseCase'), t))
      return
    }
    if (data.length === 0) {
      // Author: the status was changed after this page was loaded. Reviewer and admin: it is already gone.
      setDeleteError(
        anyStatus
          ? t('myUseCases.notFound')
          : t('myUseCases.deleteClosed', { status: statusLabel(FIRST_STATUS, t) }),
      )
      loadUseCases()
      return
    }
    if (editing && editing !== 'new' && editing.id === toDelete.id) setEditing(null)
    setToDelete(null)
    setNotice(t('deleteUseCase.done'))
    loadUseCases()
  }

  const cancelDelete = useCallback(() => {
    setToDelete(null)
    setDeleteError('')
  }, [])

  // While an existing use case is being edited, hide it from the list below the form.
  const visibleItems = editing && editing !== 'new' ? items.filter((item) => item.id !== editing.id) : items

  return (
    <div ref={topRef} className="scroll-mt-4 space-y-6">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 font-display text-2xl font-bold text-heading sm:text-3xl">{t('nav.myUseCases')}</h1>
          {/* The only create button. Disabled while a form is open, so a click cannot discard typed text. */}
          <button
            type="button"
            onClick={() => openForm('new')}
            disabled={Boolean(editing)}
            className={`${primaryButtonClass} shrink-0`}
          >
            <span aria-hidden="true">+</span> {t('myUseCases.new')}
          </button>
        </div>
        <p className="mt-1 text-body">
          {t('myUseCases.subtitle')}
          {profile?.areas ? ` · ${formatArea(profile.areas)}` : ''}
        </p>
      </div>

      {notice && (
        <p role="status" className="rounded-lg border border-ok-line bg-ok px-3 py-2 text-sm text-ok-text">
          {notice}
        </p>
      )}

      {editing && (
        <UseCaseForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? null : editing}
          comments={editing.use_case_comments}
          departments={departments}
          defaultAreaId={profile?.area_id}
          saving={saving}
          serverError={formError}
          onSave={handleSave}
          onCancel={closeForm}
        />
      )}

      {loading ? (
        <p className="text-body">{t('myUseCases.loading')}</p>
      ) : loadError ? (
        <div className="space-y-3">
          <ErrorMessage>{loadError}</ErrorMessage>
          <button type="button" onClick={loadUseCases} className="link text-sm">
            {t('common.tryAgain')}
          </button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState />
      ) : visibleItems.length === 0 ? null : (
        <UseCaseList items={visibleItems} profile={profile} onEdit={openForm} onDelete={setToDelete} onSaveComment={saveComment} />
      )}

      {toDelete && (
        <DeleteDialog
          item={toDelete}
          busy={deleting}
          error={deleteError}
          onConfirm={handleDelete}
          onCancel={cancelDelete}
        />
      )}
    </div>
  )
}

function EmptyState() {
  const { t } = useT()
  return (
    <section className="card-gray px-5 py-10 text-center">
      <h2 className="font-display text-xl font-bold text-heading">{t('common.noUseCases')}</h2>
      <p className="mx-auto mt-2 max-w-md text-body">
        {t('myUseCases.emptyHint', {
          button: <span className="font-semibold text-heading">+ {t('myUseCases.new')}</span>,
        })}
      </p>
    </section>
  )
}

// Shown once the status is not Idea: nobody can edit then, and only reviewer and admin can still delete.
function LockedNote({ item, profile }) {
  const { t } = useT()
  if (!isContentLocked(item)) return null
  return (
    <p className="mb-2 text-xs text-body">
      {canDelete(item, profile)
        ? t('myUseCases.lockedNoteStaff', { status: statusLabel(item.status, t) })
        : t('myUseCases.lockedNote', { status: statusLabel(item.status, t) })}
    </p>
  )
}

function RowActions({ item, profile, onEdit, onDelete }) {
  const { t } = useT()
  if (isContentLocked(item) && !canDelete(item, profile)) return null
  return (
    <div className="flex gap-2">
      {!isContentLocked(item) && (
        <button
          type="button"
          onClick={() => onEdit(item)}
          aria-label={t('myUseCases.editLabel', { title: item.title })}
          className="btn btn-secondary btn-sm"
        >
          {t('common.edit')}
        </button>
      )}
      {canDelete(item, profile) && <DeleteButton item={item} onDelete={onDelete} />}
    </div>
  )
}

function UseCaseList({ items, profile, onEdit, onDelete, onSaveComment }) {
  const { t } = useT()
  return (
    <>
      {/* Wide screens (768px and up): table */}
      <div className="table-card hidden md:block">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-thead text-xs uppercase tracking-wider text-body">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">{t('common.title')}</th>
              <th scope="col" className="w-28 px-4 py-3 font-semibold">{t('common.aiTool')}</th>
              <th scope="col" className="w-24 px-4 py-3 font-semibold">{t('common.hoursPerWeek')}</th>
              <th scope="col" className="w-54 px-4 py-3 font-semibold">{t('common.status')}</th>
              <th scope="col" className="w-40 px-4 py-3 font-semibold">
                <span className="sr-only">{t('myUseCases.columnActions')}</span>
              </th>
            </tr>
          </thead>
          {/* One tbody per use case: the data row, and the comments below it at full width. */}
          {items.map((item) => (
            <tbody key={item.id} className="border-t border-line">
              <tr className="align-top">
                <td className="px-4 py-3">
                  <p className="break-words font-semibold text-heading">{item.title}</p>
                  <ProblemPreview text={item.problem} variant="table" />
                </td>
                <td className="break-words px-4 py-3 text-heading">{formatAiTool(item, t)}</td>
                <td className="px-4 py-3 font-display font-semibold text-heading">{formatHours(item.hours_saved_per_week, t)}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={item.status} />
                </td>
                <td className="px-4 py-3">
                  <RowActions item={item} profile={profile} onEdit={onEdit} onDelete={onDelete} />
                </td>
              </tr>
              <tr>
                <td colSpan={5} className="px-4 pb-4">
                  <LockedNote item={item} profile={profile} />
                  <CommentThread item={item} onSave={onSaveComment} />
                </td>
              </tr>
            </tbody>
          ))}
        </table>
      </div>

      {/* Narrow screens: one card per use case */}
      <ul className="space-y-3 md:hidden">
        {items.map((item) => (
          <li key={item.id} className="card-gray p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 break-words font-semibold text-heading">{item.title}</p>
              <StatusBadge status={item.status} />
            </div>
            <ProblemPreview text={item.problem} variant="card" />
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-body">{t('common.aiTool')}</dt>
                <dd className="mt-0.5 break-words text-heading">{formatAiTool(item, t)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-body">{t('common.hoursPerWeek')}</dt>
                <dd className="mt-0.5 font-display font-semibold text-heading">{formatHours(item.hours_saved_per_week, t)}</dd>
              </div>
            </dl>
            <div className="mt-3 empty:hidden">
              <RowActions item={item} profile={profile} onEdit={onEdit} onDelete={onDelete} />
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <LockedNote item={item} profile={profile} />
              <CommentThread item={item} onSave={onSaveComment} />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

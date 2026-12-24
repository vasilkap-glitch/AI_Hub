import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { COMMENT_COLUMNS, formatAiTool, formatHours, friendlyError } from '../lib/useCases'
import { formatArea, loadDepartments } from '../lib/areas'
import { addComment, appendComment } from '../lib/comments'
import { FIRST_STATUS, canAuthorDelete, isContentLocked } from '../lib/statuses'
import { ErrorMessage } from '../components/FormField'
import UseCaseForm from '../components/UseCaseForm'
import StatusBadge from '../components/StatusBadge'
import ConfirmDialog from '../components/ConfirmDialog'
import ProblemPreview from '../components/ProblemPreview'
import CommentThread from '../components/CommentThread'

const COLUMNS = `id, title, problem, ai_tool, ai_tool_other, area_id, hours_saved_per_week, status, manager_comment, manager_comment_at, created_at, use_case_comments(${COMMENT_COLUMNS})`
const LOCKED =
  'This use case can no longer be edited, because its status has changed. Press Cancel and add the new information as a comment.'
const DELETE_CLOSED = 'This use case can no longer be deleted: it is already past the Idea status.'
const NOT_FOUND = 'This use case was not found or it is not yours. Reload the page and try again.'

// "My use cases": the logged-in user's own use cases, plus the form to add or edit one.
export default function MyUseCasesPage() {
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
      .order('created_at', { ascending: false })
      .order('created_at', { referencedTable: 'use_case_comments', ascending: true })
    if (error) setLoadError(friendlyError(error, 'load your use cases'))
    else setItems(data)
    setLoading(false)
  }, [user])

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
    const { comment, error } = await addComment(item.id, text)
    if (error) return error
    setItems((list) => appendComment(list, item.id, comment))
    return ''
  }, [])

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
      : await supabase.from('use_cases').update(values).eq('id', editing.id).eq('user_id', user.id).select('id')

    if (error || (!isNew && data.length === 0)) {
      setSaving(false)
      // 42501 on an own use case: a reviewer or manager changed the status after the form was opened.
      const locked = !isNew && error?.code === '42501'
      setFormError(locked ? LOCKED : error ? friendlyError(error, 'save this use case') : NOT_FOUND)
      if (locked) loadUseCases()
      return
    }

    if (comment) {
      const { error: commentError } = await addComment(editing.id, comment)
      if (commentError) {
        // Stay in edit mode: the form keeps the typed text. Saving again repeats the same values.
        setSaving(false)
        setFormError(
          `Your changes to the use case were saved, but the comment was not. Your text is still here: press Save changes to try again. ${commentError}`,
        )
        loadUseCases()
        return
      }
    }

    setSaving(false)
    setNotice(isNew ? 'Use case added.' : comment ? 'Changes saved and comment added.' : 'Changes saved.')
    setEditing(null)
    loadUseCases()
  }

  async function handleDelete() {
    setDeleting(true)
    setDeleteError('')
    const { data, error } = await supabase
      .from('use_cases')
      .delete()
      .eq('id', toDelete.id)
      .eq('user_id', user.id)
      .eq('status', FIRST_STATUS)
      .select('id')
    setDeleting(false)
    if (error) {
      setDeleteError(friendlyError(error, 'delete this use case'))
      return
    }
    if (data.length === 0) {
      // The status was changed after this page was loaded.
      setDeleteError(DELETE_CLOSED)
      loadUseCases()
      return
    }
    if (editing && editing !== 'new' && editing.id === toDelete.id) setEditing(null)
    setToDelete(null)
    setNotice('Use case deleted.')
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">My use cases</h1>
          <p className="mt-1 text-muted">
            How you use AI at work
            {profile?.areas ? ` · ${formatArea(profile.areas)}` : ''}
          </p>
        </div>
        {!editing && (
          <button
            type="button"
            onClick={() => openForm('new')}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2.5 font-semibold text-gold-bright transition hover:bg-ink-soft"
          >
            <span aria-hidden="true">+</span> New use case
          </button>
        )}
      </div>

      {notice && (
        <p role="status" className="rounded-lg border border-green-700/30 bg-green-50 px-3 py-2 text-sm text-green-900">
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
        <p className="text-muted">Loading your use cases…</p>
      ) : loadError ? (
        <div className="space-y-3">
          <ErrorMessage>{loadError}</ErrorMessage>
          <button type="button" onClick={loadUseCases} className="text-sm font-semibold text-gold-text underline">
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState onAdd={editing ? null : () => openForm('new')} />
      ) : visibleItems.length === 0 ? null : (
        <UseCaseList items={visibleItems} onEdit={openForm} onDelete={setToDelete} onSaveComment={saveComment} />
      )}

      {toDelete && (
        <ConfirmDialog
          title="Delete this use case?"
          confirmLabel="Yes, delete"
          busy={deleting}
          error={deleteError}
          onConfirm={handleDelete}
          onCancel={cancelDelete}
        >
          <p>
            “<span className="font-semibold text-ink">{toDelete.title}</span>” will be deleted permanently
            {toDelete.use_case_comments?.length > 0 ? ', together with all its comments' : ''}. This cannot be undone.
          </p>
        </ConfirmDialog>
      )}
    </div>
  )
}

function EmptyState({ onAdd }) {
  return (
    <section className="rounded-2xl border border-dashed border-gold bg-white px-5 py-10 text-center">
      <h2 className="font-display text-xl font-bold text-ink">No use cases yet</h2>
      <p className="mx-auto mt-2 max-w-md text-muted">
        You have not logged any AI use cases. Add the first one: what problem it solves, which AI tool you use and how
        many hours it saves you each week.
      </p>
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          className="mt-5 inline-flex items-center justify-center rounded-lg bg-ink px-4 py-2.5 font-semibold text-gold-bright transition hover:bg-ink-soft"
        >
          Add your first use case
        </button>
      )}
    </section>
  )
}

// Shown instead of "Edit" and "Delete" once the status is not Idea; the database refuses the change either way.
function LockedNote({ item }) {
  if (!isContentLocked(item)) return null
  return (
    <p className="mb-2 text-xs text-muted">
      Editing is closed because the status is “{item.status}”. Add new information as a comment. The use case can
      no longer be deleted.
    </p>
  )
}

function RowActions({ item, onEdit, onDelete }) {
  if (isContentLocked(item) && !canAuthorDelete(item)) return null
  return (
    <div className="flex gap-2">
      {!isContentLocked(item) && (
        <button
          type="button"
          onClick={() => onEdit(item)}
          aria-label={`Edit “${item.title}”`}
          className="rounded-md border border-black/20 bg-white px-3 py-1.5 text-sm font-medium text-ink transition hover:bg-paper"
        >
          Edit
        </button>
      )}
      {canAuthorDelete(item) && (
        <button
          type="button"
          onClick={() => onDelete(item)}
          aria-label={`Delete “${item.title}”`}
          className="rounded-md border border-danger/40 bg-white px-3 py-1.5 text-sm font-medium text-danger transition hover:bg-red-50"
        >
          Delete
        </button>
      )}
    </div>
  )
}

function UseCaseList({ items, onEdit, onDelete, onSaveComment }) {
  return (
    <>
      {/* Wide screens (768px and up): table */}
      <div className="hidden overflow-hidden rounded-2xl border-t-4 border-gold bg-white shadow-sm ring-1 ring-black/5 md:block">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-ink text-xs uppercase tracking-wider text-gold-bright">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Title</th>
              <th scope="col" className="w-28 px-4 py-3 font-semibold">AI tool</th>
              <th scope="col" className="w-24 px-4 py-3 font-semibold">Hours / week</th>
              <th scope="col" className="w-44 px-4 py-3 font-semibold">Status</th>
              <th scope="col" className="w-40 px-4 py-3 font-semibold">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          {/* One tbody per use case: the data row, and the comments below it at full width. */}
          {items.map((item) => (
            <tbody key={item.id} className="border-t border-black/10">
              <tr className="align-top">
                <td className="px-4 py-3">
                  <p className="break-words font-semibold text-ink">{item.title}</p>
                  <ProblemPreview text={item.problem} variant="table" />
                </td>
                <td className="break-words px-4 py-3 text-ink">{formatAiTool(item)}</td>
                <td className="px-4 py-3 font-display font-semibold text-ink">{formatHours(item.hours_saved_per_week)}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={item.status} />
                </td>
                <td className="px-4 py-3">
                  <RowActions item={item} onEdit={onEdit} onDelete={onDelete} />
                </td>
              </tr>
              <tr>
                <td colSpan={5} className="px-4 pb-4">
                  <LockedNote item={item} />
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
          <li key={item.id} className="rounded-2xl border-t-4 border-gold bg-white p-4 shadow-sm ring-1 ring-black/5">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 break-words font-semibold text-ink">{item.title}</p>
              <StatusBadge status={item.status} />
            </div>
            <ProblemPreview text={item.problem} variant="card" />
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-gold-text">AI tool</dt>
                <dd className="mt-0.5 break-words text-ink">{formatAiTool(item)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-gold-text">Hours / week</dt>
                <dd className="mt-0.5 font-display font-semibold text-ink">{formatHours(item.hours_saved_per_week)}</dd>
              </div>
            </dl>
            <div className="mt-3 empty:hidden">
              <RowActions item={item} onEdit={onEdit} onDelete={onDelete} />
            </div>
            <div className="mt-4 border-t border-black/10 pt-3">
              <LockedNote item={item} />
              <CommentThread item={item} onSave={onSaveComment} />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { formatAiTool, formatHours, friendlyError } from '../lib/useCases'
import { ErrorMessage } from '../components/FormField'
import UseCaseForm from '../components/UseCaseForm'
import StatusBadge from '../components/StatusBadge'
import ConfirmDialog from '../components/ConfirmDialog'
import ProblemPreview from '../components/ProblemPreview'

const COLUMNS = 'id, title, problem, ai_tool, ai_tool_other, department_id, hours_saved_per_week, status, manager_comment, created_at'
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
    if (error) setLoadError(friendlyError(error, 'load your use cases'))
    else setItems(data)
    setLoading(false)
  }, [user])

  useEffect(() => {
    loadUseCases()
  }, [loadUseCases])

  useEffect(() => {
    supabase
      .from('departments')
      .select('id, name')
      .order('name')
      .then(({ data, error }) => {
        if (!error) setDepartments(data)
      })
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

  async function handleSave(values) {
    setSaving(true)
    setFormError('')
    const isNew = editing === 'new'

    // status and manager_comment are never sent. On insert the database sets status = 'Idea'.
    const { data, error } = isNew
      ? await supabase.from('use_cases').insert({ ...values, user_id: user.id }).select('id')
      : await supabase.from('use_cases').update(values).eq('id', editing.id).eq('user_id', user.id).select('id')

    setSaving(false)
    if (error) {
      setFormError(friendlyError(error, 'save this use case'))
      return
    }
    if (!isNew && data.length === 0) {
      setFormError(NOT_FOUND)
      return
    }
    setNotice(isNew ? 'Use case added.' : 'Changes saved.')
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
      .select('id')
    setDeleting(false)
    if (error) {
      setDeleteError(friendlyError(error, 'delete this use case'))
      return
    }
    if (data.length === 0) {
      setDeleteError(NOT_FOUND)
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

  return (
    <div ref={topRef} className="scroll-mt-4 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">My use cases</h1>
          <p className="mt-1 text-muted">
            How you use AI at work
            {profile?.departments?.name ? ` · ${profile.departments.name}` : ''}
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
          departments={departments}
          defaultDepartmentId={profile?.department_id}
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
      ) : (
        <UseCaseList items={items} onEdit={openForm} onDelete={setToDelete} />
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
            “<span className="font-semibold text-ink">{toDelete.title}</span>” will be deleted permanently. This cannot
            be undone.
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

function ManagerComment({ text }) {
  if (!text) return null
  return (
    <div className="mt-2 rounded-lg border-l-4 border-gold bg-paper px-3 py-2">
      <p className="text-xs font-semibold uppercase tracking-wider text-gold-text">Manager comment</p>
      <p className="mt-0.5 whitespace-pre-line break-words text-sm text-ink">{text}</p>
    </div>
  )
}

function RowActions({ item, onEdit, onDelete }) {
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={() => onEdit(item)}
        aria-label={`Edit “${item.title}”`}
        className="rounded-md border border-black/20 bg-white px-3 py-1.5 text-sm font-medium text-ink transition hover:bg-paper"
      >
        Edit
      </button>
      <button
        type="button"
        onClick={() => onDelete(item)}
        aria-label={`Delete “${item.title}”`}
        className="rounded-md border border-danger/40 bg-white px-3 py-1.5 text-sm font-medium text-danger transition hover:bg-red-50"
      >
        Delete
      </button>
    </div>
  )
}

function UseCaseList({ items, onEdit, onDelete }) {
  return (
    <>
      {/* Wide screens (768px and up): table */}
      <div className="hidden overflow-hidden rounded-2xl border-t-4 border-gold bg-white shadow-sm ring-1 ring-black/5 md:block">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-ink text-xs uppercase tracking-wider text-gold-bright">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Title</th>
              <th scope="col" className="w-28 px-4 py-3 font-semibold">AI tool</th>
              <th scope="col" className="w-32 px-4 py-3 font-semibold">Hours / week</th>
              <th scope="col" className="w-28 px-4 py-3 font-semibold">Status</th>
              <th scope="col" className="w-40 px-4 py-3 font-semibold">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10">
            {items.map((item) => (
              <tr key={item.id} className="align-top">
                <td className="px-4 py-3">
                  <p className="break-words font-semibold text-ink">{item.title}</p>
                  <ProblemPreview text={item.problem} variant="table" />
                  <ManagerComment text={item.manager_comment} />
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
            ))}
          </tbody>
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
            <ManagerComment text={item.manager_comment} />
            <div className="mt-3">
              <RowActions item={item} onEdit={onEdit} onDelete={onDelete} />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

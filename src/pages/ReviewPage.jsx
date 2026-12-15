import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { STATUSES, formatAiTool, formatHours, friendlyError } from '../lib/useCases'
import { ErrorMessage, inputClass } from '../components/FormField'
import StatusBadge from '../components/StatusBadge'
import ProblemPreview from '../components/ProblemPreview'

// Author and department names come through the foreign keys use_cases.user_id → profiles
// and use_cases.department_id → departments.
const COLUMNS =
  'id, title, problem, ai_tool, ai_tool_other, department_id, hours_saved_per_week, status, manager_comment, created_at, profiles(full_name), departments(name)'

export const MAX_COMMENT_LENGTH = 500
const NOT_SAVED =
  'This use case was not found or you are not allowed to change it. Reload the page and try again.'

const labelClass = 'block text-xs font-semibold uppercase tracking-wider text-gold-text'

// "Review": a manager sees every employee's use cases and sets status + manager comment.
// Only managers reach this page (ManagerRoute); the database enforces it either way.
export default function ReviewPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [departments, setDepartments] = useState([])

  const [statusFilter, setStatusFilter] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')

  const loadUseCases = useCallback(async () => {
    setLoadError('')
    const { data, error } = await supabase
      .from('use_cases')
      .select(COLUMNS)
      .order('created_at', { ascending: false })
    if (error) setLoadError(friendlyError(error, 'load the use cases'))
    else setItems(data)
    setLoading(false)
  }, [])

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

  // After a successful save, update only that row in the loaded list.
  const handleSaved = useCallback((id, changes) => {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...changes } : item)))
  }, [])

  const filtered = items.filter(
    (item) =>
      (!statusFilter || item.status === statusFilter) &&
      (!departmentFilter || item.department_id === departmentFilter),
  )

  function clearFilters() {
    setStatusFilter('')
    setDepartmentFilter('')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">Review</h1>
        <p className="mt-1 text-muted">Every employee's AI use cases. Set the status and leave a short comment.</p>
      </div>

      <section
        aria-label="Filters"
        className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end"
      >
        <div>
          <label htmlFor="filter-status" className="block text-sm font-medium text-ink">
            Status
          </label>
          <select
            id="filter-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={inputClass}
          >
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-department" className="block text-sm font-medium text-ink">
            Department
          </label>
          <select
            id="filter-department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className={inputClass}
          >
            <option value="">All</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        {!loading && !loadError && (
          <p role="status" aria-live="polite" className="text-sm text-muted sm:col-span-2 lg:col-span-1 lg:pb-2.5">
            Showing <span className="font-semibold text-ink">{filtered.length}</span> of{' '}
            <span className="font-semibold text-ink">{items.length}</span>
          </p>
        )}
      </section>

      {loading ? (
        <p className="text-muted">Loading use cases…</p>
      ) : loadError ? (
        <div className="space-y-3">
          <ErrorMessage>{loadError}</ErrorMessage>
          <button type="button" onClick={loadUseCases} className="text-sm font-semibold text-gold-text underline">
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState title="No use cases yet" text="No employee has logged an AI use case so far." />
      ) : filtered.length === 0 ? (
        <EmptyState title="Nothing matches these filters" text="Try another status or department.">
          <button
            type="button"
            onClick={clearFilters}
            className="mt-5 inline-flex items-center justify-center rounded-lg bg-ink px-4 py-2.5 font-semibold text-gold-bright transition hover:bg-ink-soft"
          >
            Clear filters
          </button>
        </EmptyState>
      ) : (
        <ReviewList items={filtered} onSaved={handleSaved} />
      )}
    </div>
  )
}

function EmptyState({ title, text, children }) {
  return (
    <section className="rounded-2xl border border-dashed border-gold bg-white px-5 py-10 text-center">
      <h2 className="font-display text-xl font-bold text-ink">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-muted">{text}</p>
      {children}
    </section>
  )
}

function authorName(item) {
  return item.profiles?.full_name || 'Unknown author'
}

function departmentName(item) {
  return item.departments?.name || '–'
}

// Status dropdown + manager comment + Save, for one use case.
// It sends ONLY status and manager_comment; the database trigger blocks anything else.
function ReviewEditor({ item, idPrefix, onSaved }) {
  const [status, setStatus] = useState(item.status)
  const [comment, setComment] = useState(item.manager_comment ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  // The same use case is rendered twice (table + card, one hidden by CSS).
  // Keep both copies in step after the other one saved.
  useEffect(() => {
    setStatus(item.status)
    setComment(item.manager_comment ?? '')
  }, [item.status, item.manager_comment])

  const cleanComment = comment.trim() || null
  const changed = status !== item.status || cleanComment !== (item.manager_comment ?? null)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    setSaved(false)
    const { data, error } = await supabase
      .from('use_cases')
      .update({ status, manager_comment: cleanComment })
      .eq('id', item.id)
      .select('id')
    setSaving(false)
    if (error) {
      setError(friendlyError(error, 'change this use case'))
      return
    }
    if (data.length === 0) {
      setError(NOT_SAVED)
      return
    }
    setComment(cleanComment ?? '')
    setSaved(true)
    onSaved(item.id, { status, manager_comment: cleanComment })
  }

  const statusId = `${idPrefix}-status-${item.id}`
  const commentId = `${idPrefix}-comment-${item.id}`
  const countId = `${commentId}-count`

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <div>
        <label htmlFor={statusId} className={labelClass}>
          Status
        </label>
        <select
          id={statusId}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setSaved(false)
          }}
          className={`${inputClass} py-1.5 text-sm`}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={commentId} className={labelClass}>
          Manager comment
        </label>
        <textarea
          id={commentId}
          rows={2}
          maxLength={MAX_COMMENT_LENGTH}
          value={comment}
          onChange={(e) => {
            setComment(e.target.value)
            setSaved(false)
          }}
          aria-describedby={countId}
          placeholder="Optional"
          className={`${inputClass} resize-y py-1.5 text-sm`}
        />
        <p id={countId} className="mt-0.5 text-right text-xs text-muted">
          {comment.length}/{MAX_COMMENT_LENGTH}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving || !changed}
          className="inline-flex items-center justify-center rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-gold-bright transition hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <span role="status" aria-live="polite" className="text-sm font-semibold text-green-800">
          {saved ? 'Saved' : ''}
        </span>
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  )
}

function ReviewList({ items, onSaved }) {
  return (
    <>
      {/* Wide screens (768px and up): table. AI tool and Hours get their own columns from 1024px;
          between 768 and 1024px they are shown under the title so the table never overflows. */}
      <div className="hidden overflow-hidden rounded-2xl border-t-4 border-gold bg-white shadow-sm ring-1 ring-black/5 md:block">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-ink text-xs uppercase tracking-wider text-gold-bright">
            <tr>
              <th scope="col" className="w-36 px-4 py-3 font-semibold">Author</th>
              <th scope="col" className="px-4 py-3 font-semibold">Use case</th>
              <th scope="col" className="hidden w-28 px-4 py-3 font-semibold lg:table-cell">AI tool</th>
              <th scope="col" className="hidden w-28 px-4 py-3 font-semibold lg:table-cell">Hours / week</th>
              <th scope="col" className="w-72 px-4 py-3 font-semibold">Review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10">
            {items.map((item) => (
              <tr key={item.id} className="align-top">
                <td className="px-4 py-3">
                  <p className="break-words font-semibold text-ink">{authorName(item)}</p>
                  <p className="mt-0.5 break-words text-xs text-muted">{departmentName(item)}</p>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 break-words font-semibold text-ink">{item.title}</p>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-0.5 break-words text-xs text-muted lg:hidden">
                    {formatAiTool(item)} · {formatHours(item.hours_saved_per_week)} / week
                  </p>
                  <ProblemPreview text={item.problem} variant="table" />
                </td>
                <td className="hidden break-words px-4 py-3 text-ink lg:table-cell">{formatAiTool(item)}</td>
                <td className="hidden px-4 py-3 font-display font-semibold text-ink lg:table-cell">
                  {formatHours(item.hours_saved_per_week)}
                </td>
                <td className="px-4 py-3">
                  <ReviewEditor item={item} idPrefix="t" onSaved={onSaved} />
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
                <dt className={labelClass}>Author</dt>
                <dd className="mt-0.5 break-words text-ink">{authorName(item)}</dd>
              </div>
              <div>
                <dt className={labelClass}>Department</dt>
                <dd className="mt-0.5 break-words text-ink">{departmentName(item)}</dd>
              </div>
              <div>
                <dt className={labelClass}>AI tool</dt>
                <dd className="mt-0.5 break-words text-ink">{formatAiTool(item)}</dd>
              </div>
              <div>
                <dt className={labelClass}>Hours / week</dt>
                <dd className="mt-0.5 font-display font-semibold text-ink">{formatHours(item.hours_saved_per_week)}</dd>
              </div>
            </dl>
            <div className="mt-4 border-t border-black/10 pt-3">
              <ReviewEditor item={item} idPrefix="c" onSaved={onSaved} />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

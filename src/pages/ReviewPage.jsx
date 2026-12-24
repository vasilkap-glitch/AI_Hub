import { useCallback, useEffect, useId, useState } from 'react'
import { supabase } from '../lib/supabase'
import { formatArea, loadDepartments } from '../lib/areas'
import { hasRole, useAuth } from '../lib/auth'
import {
  COMMENT_COLUMNS,
  MAX_COMMENT_LENGTH,
  formatAiTool,
  formatHours,
  friendlyError,
} from '../lib/useCases'
import { addComment, appendComment, isByManager, previousVersionBody } from '../lib/comments'
import { STATUSES, managerNextStatuses } from '../lib/statuses'
import { ErrorMessage, inputClass } from '../components/FormField'
import StatusBadge from '../components/StatusBadge'
import ProblemPreview from '../components/ProblemPreview'
import CommentThread from '../components/CommentThread'

// The author comes through the foreign key use_cases.user_id → profiles; the area and its
// department through use_cases.area_id → areas → departments.
const COLUMNS = `id, title, problem, ai_tool, ai_tool_other, area_id, hours_saved_per_week, status, manager_comment, manager_comment_at, created_at, profiles(full_name, role), areas(name_en, department_id, departments(name_en)), use_case_comments(${COMMENT_COLUMNS})`

const labelClass = 'block text-xs font-semibold uppercase tracking-wider text-gold-text'

// What the logged-in user may do with one use case. It follows the database trigger
// protect_use_case_fields, so the page does not offer changes the database would refuse.
//   canReview: may change the status and the manager comment
//   statuses:  the statuses that can be chosen now, besides the current one
//   note:      why there is no status to choose, '' when there is one
function reviewRights(item, profile, managedDepartments) {
  if (hasRole(profile, 'reviewer')) {
    return { canReview: true, statuses: STATUSES.filter((s) => s !== item.status), note: '' }
  }
  // Only role manager is left.
  if (item.profiles?.role !== 'employee') {
    return { canReview: false, statuses: [], note: 'A reviewer decides, because the author is not an employee.' }
  }
  if (!managedDepartments.includes(item.areas?.department_id)) {
    return { canReview: false, statuses: [], note: 'Not in your departments.' }
  }
  const statuses = managerNextStatuses(item.status)
  return { canReview: true, statuses, note: statuses.length ? '' : 'A reviewer decides the next step.' }
}

// "Review": a manager or higher sees every use case, changes the status and writes comments.
// Only managers and higher reach this page (ManagerRoute); the database enforces it either way.
export default function ReviewPage() {
  const { profile } = useAuth()
  const userId = profile?.id
  const [items, setItems] = useState([])
  const [managedDepartments, setManagedDepartments] = useState([]) // ids; needed only for role manager
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [departments, setDepartments] = useState([])

  const [statusFilter, setStatusFilter] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')

  const loadUseCases = useCallback(async () => {
    setLoadError('')
    const [cases, managed] = await Promise.all([
      supabase
        .from('use_cases')
        .select(COLUMNS)
        .order('created_at', { ascending: false })
        .order('created_at', { referencedTable: 'use_case_comments', ascending: true }),
      supabase.from('manager_departments').select('department_id').eq('manager_id', userId),
    ])
    const error = cases.error || managed.error
    if (error) {
      setLoadError(friendlyError(error, 'load the use cases'))
    } else {
      setManagedDepartments(managed.data.map((row) => row.department_id))
      setItems(cases.data)
    }
    setLoading(false)
  }, [userId])

  useEffect(() => {
    loadUseCases()
  }, [loadUseCases])

  useEffect(() => {
    loadDepartments().then(({ data, error }) => {
      if (!error) setDepartments(data)
    })
  }, [])

  // After a save, update only that row in the loaded list.
  const handleSaved = useCallback((id, changes) => {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...changes } : item)))
  }, [])

  const handleCommentAdded = useCallback((id, comment) => {
    setItems((list) => appendComment(list, id, comment))
  }, [])

  const filtered = items.filter(
    (item) =>
      // A row with a comment that failed to save stays visible, so the typed text is not lost.
      item.hasUnsavedComment ||
      ((!statusFilter || item.status === statusFilter) &&
        (!departmentFilter || item.areas?.department_id === departmentFilter)),
  )

  function clearFilters() {
    setStatusFilter('')
    setDepartmentFilter('')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">Review</h1>
        <p className="mt-1 text-muted">Every employee's AI use cases. Change the status where you are responsible, and leave a comment.</p>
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
                {d.name_en}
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
        <ReviewList
          items={filtered}
          rightsFor={(item) => reviewRights(item, profile, managedDepartments)}
          onSaved={handleSaved}
          onCommentAdded={handleCommentAdded}
        />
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

// Changes one use case. It sends ONLY status and manager_comment; the database trigger blocks
// anything else. Returns { saved } with the values from the database, or { error }.
async function updateUseCase(item, changes) {
  let query = supabase.from('use_cases').update(changes).eq('id', item.id)
  // Never overwrite a comment that another manager wrote or edited after this page was loaded.
  if ('manager_comment' in changes) {
    query =
      item.manager_comment === null
        ? query.is('manager_comment', null)
        : query.eq('manager_comment_at', item.manager_comment_at)
  }
  const { data, error } = await query.select('id, manager_comment_at') // the date is set by the database
  if (error) return { error: friendlyError(error, 'change this use case') }
  if (data.length === 0) {
    return { error: 'This use case has changed, was not found, or you are not allowed to change it. Reload the page.' }
  }
  return {
    saved: 'manager_comment' in changes ? { ...changes, manager_comment_at: data[0].manager_comment_at } : changes,
  }
}

// The state shared by the status dropdown and the comment field of one use case.
// The chosen status is only a draft until Save in the comment field stores it with the comment.
// rights: see reviewRights.
function useReview(item, rights, onSaved, onCommentAdded) {
  const [statusDraft, setStatusDraft] = useState(null)
  const [saving, setSaving] = useState(false)

  function changeStatus(status) {
    setStatusDraft(status === item.status ? null : status)
  }

  async function saveAll(text) {
    // The first comment of someone who may review becomes manager_comment, in one update with the
    // status: both are saved or none. Without that right the comment goes to the thread.
    if (item.manager_comment === null && rights.canReview) {
      const { saved, error } = await updateUseCase(item, {
        manager_comment: text,
        ...(statusDraft && { status: statusDraft }),
      })
      if (error) return `Nothing was saved. ${error}`
      setStatusDraft(null)
      onSaved(item.id, saved)
      return ''
    }

    // Otherwise the comment goes to the thread. The status is saved first: if the comment then
    // fails, pressing Save again sends only the comment, so nothing is saved twice.
    if (statusDraft) {
      const { saved, error } = await updateUseCase(item, { status: statusDraft })
      if (error) return `Nothing was saved. ${error}`
      setStatusDraft(null)
      onSaved(item.id, { ...saved, hasUnsavedComment: true })
    }
    const { comment, error } = await addComment(item.id, text)
    if (error) {
      return statusDraft
        ? `The status was changed to “${statusDraft}”, but the comment was not saved. Your text is still here: press Save to try again. ${error}`
        : `The comment was not saved. ${error}`
    }
    onCommentAdded(item.id, comment)
    onSaved(item.id, { hasUnsavedComment: false })
    return ''
  }

  // "Edit" on the manager comment. The old text is first kept in the thread; only then the new text
  // replaces it, in one update with the status.
  async function saveManagerComment(text) {
    if (text === item.manager_comment.trim()) {
      // Same rule as for a new comment: a status change needs a new text.
      return statusDraft ? 'Change the comment to change the status.' : ''
    }
    if (text.length > MAX_COMMENT_LENGTH) return `The comment can be at most ${MAX_COMMENT_LENGTH} characters.`

    const oldText = previousVersionBody(item.manager_comment_at, item.manager_comment)
    // Already there when an earlier Save kept the old text but could not save the new one.
    const alreadyKept = item.use_case_comments.some((c) => isByManager(c) && c.body === oldText)
    if (!alreadyKept) {
      const { comment, error } = await addComment(item.id, oldText)
      if (error) return `Nothing was saved: the old manager comment could not be kept in the previous versions. ${error}`
      onCommentAdded(item.id, comment)
    }

    const { saved, error } = await updateUseCase(item, {
      manager_comment: text,
      ...(statusDraft && { status: statusDraft }),
    })
    if (error) {
      return `The old text was added to the previous versions, but ${
        statusDraft ? 'the manager comment and the status were' : 'the manager comment was'
      } not changed. Your text is still here: press Save to try again. The old text will not be added twice. ${error}`
    }
    setStatusDraft(null)
    onSaved(item.id, saved)
    return ''
  }

  // The status dropdown is disabled while something is being saved.
  const whileSaving = (action) => async (_item, text) => {
    setSaving(true)
    const error = await action(text)
    setSaving(false)
    return error
  }

  function cancel() {
    setStatusDraft(null)
    onSaved(item.id, { hasUnsavedComment: false })
  }

  return {
    select: rights.note ? (
      <p className="text-xs text-muted">{rights.note}</p>
    ) : (
      <StatusSelect
        value={statusDraft ?? item.status}
        // The current status and the allowed ones, in the order of the flow.
        options={STATUSES.filter((s) => s === item.status || rights.statuses.includes(s))}
        onChange={changeStatus}
        disabled={saving}
      />
    ),
    thread: {
      item,
      statusDraft,
      onSave: whileSaving(saveAll),
      onSaveManagerComment: rights.canReview ? whileSaving(saveManagerComment) : undefined,
      onCancel: cancel,
    },
  }
}

function StatusSelect({ value, options, onChange, disabled }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        Status
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={`${inputClass} py-1.5 text-sm`}
      >
        {options.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    </div>
  )
}

function ReviewList({ items, rightsFor, onSaved, onCommentAdded }) {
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
              <th scope="col" className="hidden w-36 px-4 py-3 font-semibold lg:table-cell">Hours / week</th>
              <th scope="col" className="w-56 px-4 py-3 font-semibold">Review</th>
            </tr>
          </thead>
          {items.map((item) => (
            <ReviewRow key={item.id} item={item} rights={rightsFor(item)} onSaved={onSaved} onCommentAdded={onCommentAdded} />
          ))}
        </table>
      </div>

      {/* Narrow screens: one card per use case */}
      <ul className="space-y-3 md:hidden">
        {items.map((item) => (
          <ReviewCard key={item.id} item={item} rights={rightsFor(item)} onSaved={onSaved} onCommentAdded={onCommentAdded} />
        ))}
      </ul>
    </>
  )
}

// One tbody per use case: the data row, and the comments below it.
function ReviewRow({ item, rights, onSaved, onCommentAdded }) {
  const { select, thread } = useReview(item, rights, onSaved, onCommentAdded)
  return (
    <tbody className="border-t border-black/10">
      <tr className="align-top">
        <td className="px-4 py-3">
          <p className="break-words font-semibold text-ink">{authorName(item)}</p>
          <p className="mt-0.5 break-words text-xs text-muted">{formatArea(item.areas)}</p>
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
        <td className="px-4 py-3">{select}</td>
      </tr>
      <tr>
        {/* The table has 3 columns from 768px and 5 from 1024px, so the last 2 get their own cell. */}
        <td colSpan={3} className="px-4 pb-4">
          <CommentThread {...thread} />
        </td>
        <td colSpan={2} className="hidden lg:table-cell" />
      </tr>
    </tbody>
  )
}

function ReviewCard({ item, rights, onSaved, onCommentAdded }) {
  const { select, thread } = useReview(item, rights, onSaved, onCommentAdded)
  return (
    <li className="rounded-2xl border-t-4 border-gold bg-white p-4 shadow-sm ring-1 ring-black/5">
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
          <dt className={labelClass}>Area</dt>
          <dd className="mt-0.5 break-words text-ink">{formatArea(item.areas)}</dd>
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
      <div className="mt-4 border-t border-black/10 pt-3">{select}</div>
      <CommentThread {...thread} className="mt-4" />
    </li>
  )
}

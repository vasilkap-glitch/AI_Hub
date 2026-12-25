import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useT } from '../i18n'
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
import { STATUSES, canDelete, managerNextStatuses, statusLabel } from '../lib/statuses'
import { ErrorMessage, inputClass, secondaryButtonClass } from '../components/FormField'
import StatusBadge from '../components/StatusBadge'
import ProblemPreview from '../components/ProblemPreview'
import CommentThread from '../components/CommentThread'
import { DeleteButton, DeleteDialog } from '../components/DeleteUseCase'

// The author comes through the foreign key use_cases.user_id → profiles, which is named because deleted_by
// also points to profiles; the area and its
// department through use_cases.area_id → areas → departments.
const COLUMNS = `id, title, problem, ai_tool, ai_tool_other, area_id, hours_saved_per_week, status, manager_comment, manager_comment_at, created_at, profiles!use_cases_user_id_fkey(full_name, role), areas(name_en, department_id, departments(name_en)), use_case_comments(${COMMENT_COLUMNS})`

const labelClass = 'block text-xs font-semibold uppercase tracking-wider text-body'

// What the logged-in user may do with one use case. It follows the database trigger
// protect_use_case_fields, so the page does not offer changes the database would refuse.
//   canReview: may change the status and the manager comment
//   statuses:  the statuses that can be chosen now, besides the current one
//   note:      why there is no status to choose, '' when there is one
function reviewRights(item, profile, managedDepartments, t) {
  if (hasRole(profile, 'reviewer')) {
    return { canReview: true, statuses: STATUSES.filter((s) => s !== item.status), note: '' }
  }
  // Only role manager is left.
  if (item.profiles?.role !== 'employee') {
    return { canReview: false, statuses: [], note: t('review.noteAuthorNotEmployee') }
  }
  if (!managedDepartments.includes(item.areas?.department_id)) {
    return { canReview: false, statuses: [], note: t('review.noteOtherDepartment') }
  }
  const statuses = managerNextStatuses(item.status)
  return { canReview: true, statuses, note: statuses.length ? '' : t('review.noteReviewerNext') }
}

// "Review": a manager or higher sees every use case, changes the status and writes comments.
// Only managers and higher reach this page (ManagerRoute); the database enforces it either way.
export default function ReviewPage() {
  const { t } = useT()
  const { profile } = useAuth()
  const userId = profile?.id
  const [items, setItems] = useState([])
  const [managedDepartments, setManagedDepartments] = useState([]) // ids; needed only for role manager
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [departments, setDepartments] = useState([])

  const [statusFilter, setStatusFilter] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')

  const [notice, setNotice] = useState('')
  const noticeRef = useRef(null)
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const loadUseCases = useCallback(async () => {
    setLoadError('')
    const [cases, managed] = await Promise.all([
      supabase
        .from('use_cases')
        .select(COLUMNS)
        .is('deleted_at', null) // reviewer and admin may read deleted ones too
        .order('created_at', { ascending: false })
        .order('created_at', { referencedTable: 'use_case_comments', ascending: true }),
      supabase.from('manager_departments').select('department_id').eq('manager_id', userId),
    ])
    const error = cases.error || managed.error
    if (error) {
      setLoadError(friendlyError(error, t('action.loadUseCases'), t))
    } else {
      setManagedDepartments(managed.data.map((row) => row.department_id))
      // The list is loaded again after a delete: a row with typed text that is not saved yet keeps its mark.
      setItems((list) => {
        const unsaved = new Set(list.filter((item) => item.hasUnsavedComment).map((item) => item.id))
        return cases.data.map((item) => (unsaved.has(item.id) ? { ...item, hasUnsavedComment: true } : item))
      })
    }
    setLoading(false)
  }, [userId, t])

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

  // Only reviewer and admin get the button (never a manager, also not for their own idea: that is on "My use
  // cases"). The trigger protect_use_case_fields is the real protection.
  const mayDelete = (item) => hasRole(profile, 'reviewer') && canDelete(item, profile)

  function openDelete(item) {
    setNotice('')
    setDeleteError('')
    setToDelete(item)
  }

  const cancelDelete = useCallback(() => {
    setToDelete(null)
    setDeleteError('')
  }, [])

  async function handleDelete() {
    setDeleting(true)
    setDeleteError('')
    const { data, error } = await supabase
      .from('use_cases')
      .update({ deleted_at: new Date().toISOString() }) // the database sets the real time and who did it
      .eq('id', toDelete.id)
      .is('deleted_at', null)
      .select('id')
    setDeleting(false)
    if (error || data.length === 0) {
      setDeleteError(error ? friendlyError(error, t('action.deleteUseCase'), t) : t('review.deleteNotFound'))
      if (!error) loadUseCases()
      return
    }
    setToDelete(null)
    setNotice(t('deleteUseCase.done'))
    loadUseCases()
  }

  // The list can be long: bring the message at the top into view.
  useEffect(() => {
    if (notice) noticeRef.current?.scrollIntoView({ block: 'center' })
  }, [notice])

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
        <h1 className="font-display text-3xl font-bold text-heading">{t('nav.review')}</h1>
        <p className="mt-1 text-body">{t('review.subtitle')}</p>
      </div>

      {notice && (
        <p ref={noticeRef} role="status" className="rounded-lg border border-ok-line bg-ok px-3 py-2 text-sm text-ok-text">
          {notice}
        </p>
      )}

      <section
        aria-label={t('review.filters')}
        className="grid gap-3 card-gray p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end"
      >
        <div>
          <label htmlFor="filter-status" className="block text-sm font-medium text-heading">
            {t('common.status')}
          </label>
          <select
            id="filter-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={inputClass}
          >
            <option value="">{t('review.all')}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s, t)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-department" className="block text-sm font-medium text-heading">
            {t('common.department')}
          </label>
          <select
            id="filter-department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className={inputClass}
          >
            <option value="">{t('review.all')}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name_en}
              </option>
            ))}
          </select>
        </div>
        {!loading && !loadError && (
          <p role="status" aria-live="polite" className="text-sm text-body sm:col-span-2 lg:col-span-1 lg:pb-2.5">
            {t('review.showing', {
              shown: <span className="font-semibold text-heading">{filtered.length}</span>,
              total: <span className="font-semibold text-heading">{items.length}</span>,
            })}
          </p>
        )}
      </section>

      {loading ? (
        <p className="text-body">{t('review.loading')}</p>
      ) : loadError ? (
        <div className="space-y-3">
          <ErrorMessage>{loadError}</ErrorMessage>
          <button type="button" onClick={loadUseCases} className="link text-sm">
            {t('common.tryAgain')}
          </button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState title={t('common.noUseCases')} text={t('review.emptyText')} />
      ) : filtered.length === 0 ? (
        <EmptyState title={t('review.noMatchTitle')} text={t('review.noMatchText')}>
          <button
            type="button"
            onClick={clearFilters}
            className={`${secondaryButtonClass} mt-5`}
          >
            {t('review.clearFilters')}
          </button>
        </EmptyState>
      ) : (
        <ReviewList
          items={filtered}
          rightsFor={(item) => reviewRights(item, profile, managedDepartments, t)}
          onSaved={handleSaved}
          onCommentAdded={handleCommentAdded}
          mayDelete={mayDelete}
          onDelete={openDelete}
        />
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

function EmptyState({ title, text, children }) {
  return (
    <section className="card-gray px-5 py-10 text-center">
      <h2 className="font-display text-xl font-bold text-heading">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-body">{text}</p>
      {children}
    </section>
  )
}

function authorName(item, t) {
  return item.profiles?.full_name || t('review.unknownAuthor')
}

// Changes one use case. It sends ONLY status and manager_comment; the database trigger blocks
// anything else. Returns { saved } with the values from the database, or { error }.
async function updateUseCase(item, changes, t) {
  let query = supabase.from('use_cases').update(changes).eq('id', item.id).is('deleted_at', null)
  // Never overwrite a comment that another manager wrote or edited after this page was loaded.
  if ('manager_comment' in changes) {
    query =
      item.manager_comment === null
        ? query.is('manager_comment', null)
        : query.eq('manager_comment_at', item.manager_comment_at)
  }
  const { data, error } = await query.select('id, manager_comment_at') // the date is set by the database
  if (error) return { error: friendlyError(error, t('action.changeUseCase'), t) }
  if (data.length === 0) {
    return { error: t('review.changedMeanwhile') }
  }
  return {
    saved: 'manager_comment' in changes ? { ...changes, manager_comment_at: data[0].manager_comment_at } : changes,
  }
}

// The state shared by the status dropdown and the comment field of one use case.
// The chosen status is only a draft until Save in the comment field stores it with the comment.
// rights: see reviewRights.
function useReview(item, rights, onSaved, onCommentAdded) {
  const { t } = useT()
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
      }, t)
      if (error) return t('review.nothingSaved', { error })
      setStatusDraft(null)
      onSaved(item.id, saved)
      return ''
    }

    // Otherwise the comment goes to the thread. The status is saved first: if the comment then
    // fails, pressing Save again sends only the comment, so nothing is saved twice.
    if (statusDraft) {
      const { saved, error } = await updateUseCase(item, { status: statusDraft }, t)
      if (error) return t('review.nothingSaved', { error })
      setStatusDraft(null)
      onSaved(item.id, { ...saved, hasUnsavedComment: true })
    }
    const { comment, error } = await addComment(item.id, text, t)
    if (error) {
      return statusDraft
        ? t('review.onlyStatusSaved', { status: statusLabel(statusDraft, t), error })
        : t('review.commentNotSaved', { error })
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
      return statusDraft ? t('review.changeCommentFirst') : ''
    }
    if (text.length > MAX_COMMENT_LENGTH) return t('review.commentTooLong', { max: MAX_COMMENT_LENGTH })

    const oldText = previousVersionBody(item.manager_comment_at, item.manager_comment)
    // Already there when an earlier Save kept the old text but could not save the new one.
    const alreadyKept = item.use_case_comments.some((c) => isByManager(c) && c.body === oldText)
    if (!alreadyKept) {
      const { comment, error } = await addComment(item.id, oldText, t)
      if (error) return t('review.oldCommentNotKept', { error })
      onCommentAdded(item.id, comment)
    }

    const { saved, error } = await updateUseCase(item, {
      manager_comment: text,
      ...(statusDraft && { status: statusDraft }),
    }, t)
    if (error) {
      return statusDraft
        ? t('review.commentAndStatusNotChanged', { error })
        : t('review.commentNotChanged', { error })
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
      <p className="text-xs text-body">{rights.note}</p>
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
  const { t } = useT()
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {t('common.status')}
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
            {statusLabel(s, t)}
          </option>
        ))}
      </select>
    </div>
  )
}

function ReviewList({ items, rightsFor, onSaved, onCommentAdded, mayDelete, onDelete }) {
  const { t } = useT()
  const propsFor = (item) => ({
    item,
    rights: rightsFor(item),
    onSaved,
    onCommentAdded,
    deleteButton: mayDelete(item) && (
      <div className="mt-3">
        <DeleteButton item={item} onDelete={onDelete} />
      </div>
    ),
  })
  return (
    <>
      {/* Wide screens (768px and up): table. AI tool and Hours get their own columns from 1024px;
          between 768 and 1024px they are shown under the title so the table never overflows. */}
      <div className="table-card hidden md:block">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-thead text-xs uppercase tracking-wider text-body">
            <tr>
              <th scope="col" className="w-36 px-4 py-3 font-semibold">{t('review.columnAuthor')}</th>
              <th scope="col" className="px-4 py-3 font-semibold">{t('review.columnUseCase')}</th>
              <th scope="col" className="hidden w-28 px-4 py-3 font-semibold lg:table-cell">{t('common.aiTool')}</th>
              <th scope="col" className="hidden w-36 px-4 py-3 font-semibold lg:table-cell">{t('common.hoursPerWeek')}</th>
              <th scope="col" className="w-56 px-4 py-3 font-semibold">{t('review.columnReview')}</th>
            </tr>
          </thead>
          {items.map((item) => (
            <ReviewRow key={item.id} {...propsFor(item)} />
          ))}
        </table>
      </div>

      {/* Narrow screens: one card per use case */}
      <ul className="space-y-3 md:hidden">
        {items.map((item) => (
          <ReviewCard key={item.id} {...propsFor(item)} />
        ))}
      </ul>
    </>
  )
}

// One tbody per use case: the data row, and the comments below it.
function ReviewRow({ item, rights, onSaved, onCommentAdded, deleteButton }) {
  const { t } = useT()
  const { select, thread } = useReview(item, rights, onSaved, onCommentAdded)
  return (
    <tbody className="border-t border-line">
      <tr className="align-top">
        <td className="px-4 py-3">
          <p className="break-words font-semibold text-heading">{authorName(item, t)}</p>
          <p className="mt-0.5 break-words text-xs text-body">{formatArea(item.areas)}</p>
        </td>
        <td className="px-4 py-3">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 break-words font-semibold text-heading">{item.title}</p>
            <StatusBadge status={item.status} />
          </div>
          <p className="mt-0.5 break-words text-xs text-body lg:hidden">
            {t('review.toolAndHours', {
              tool: formatAiTool(item, t),
              hours: formatHours(item.hours_saved_per_week, t),
            })}
          </p>
          <ProblemPreview text={item.problem} variant="table" />
        </td>
        <td className="hidden break-words px-4 py-3 text-heading lg:table-cell">{formatAiTool(item, t)}</td>
        <td className="hidden px-4 py-3 font-display font-semibold text-heading lg:table-cell">
          {formatHours(item.hours_saved_per_week, t)}
        </td>
        <td className="px-4 py-3">
          {select}
          {deleteButton}
        </td>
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

function ReviewCard({ item, rights, onSaved, onCommentAdded, deleteButton }) {
  const { t } = useT()
  const { select, thread } = useReview(item, rights, onSaved, onCommentAdded)
  return (
    <li className="card-gray p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 break-words font-semibold text-heading">{item.title}</p>
        <StatusBadge status={item.status} />
      </div>
      <ProblemPreview text={item.problem} variant="card" />
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className={labelClass}>{t('review.columnAuthor')}</dt>
          <dd className="mt-0.5 break-words text-heading">{authorName(item, t)}</dd>
        </div>
        <div>
          <dt className={labelClass}>{t('common.area')}</dt>
          <dd className="mt-0.5 break-words text-heading">{formatArea(item.areas)}</dd>
        </div>
        <div>
          <dt className={labelClass}>{t('common.aiTool')}</dt>
          <dd className="mt-0.5 break-words text-heading">{formatAiTool(item, t)}</dd>
        </div>
        <div>
          <dt className={labelClass}>{t('common.hoursPerWeek')}</dt>
          <dd className="mt-0.5 font-display font-semibold text-heading">{formatHours(item.hours_saved_per_week, t)}</dd>
        </div>
      </dl>
      <div className="mt-4 border-t border-line pt-3">
        {select}
        {deleteButton}
      </div>
      <CommentThread {...thread} className="mt-4" />
    </li>
  )
}

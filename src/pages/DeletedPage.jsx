import { useCallback, useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { supabase } from '../lib/supabase'
import { formatArea } from '../lib/areas'
import { COMMENT_COLUMNS, formatDateTime, friendlyError } from '../lib/useCases'
import { statusLabel } from '../lib/statuses'
import { ErrorMessage } from '../components/FormField'
import StatusBadge from '../components/StatusBadge'
import ProblemPreview from '../components/ProblemPreview'
import ManagerComment from '../components/ManagerComment'
import { CommentList } from '../components/CommentThread'
import ConfirmDialog from '../components/ConfirmDialog'

// use_cases has two links to profiles, so each one is named: the author and who deleted it.
const COLUMNS = `id, title, problem, status, manager_comment, manager_comment_at, deleted_at, author:profiles!use_cases_user_id_fkey(full_name), deleter:profiles!use_cases_deleted_by_fkey(full_name), areas(name_en, departments(name_en)), use_case_comments(${COMMENT_COLUMNS})`

// "Deleted": the deleted use cases, last deleted first. A reviewer or admin can restore them; everything else is
// read-only. Only they reach this page (ReviewerRoute); the database enforces it either way.
export default function DeletedPage() {
  const { t } = useT()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const noticeRef = useRef(null)

  const [toRestore, setToRestore] = useState(null)
  const [restoring, setRestoring] = useState(false)
  const [restoreError, setRestoreError] = useState('')

  const loadDeleted = useCallback(async () => {
    setLoadError('')
    const { data, error } = await supabase
      .from('use_cases')
      .select(COLUMNS)
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false })
      .order('created_at', { referencedTable: 'use_case_comments', ascending: true })
    if (error) setLoadError(friendlyError(error, t('action.loadUseCases'), t))
    else setItems(data)
    setLoading(false)
  }, [t])

  useEffect(() => {
    loadDeleted()
  }, [loadDeleted])

  // The list can be long: bring the message at the top into view.
  useEffect(() => {
    if (notice) noticeRef.current?.scrollIntoView({ block: 'center' })
  }, [notice])

  function openRestore(item) {
    setNotice('')
    setRestoreError('')
    setToRestore(item)
  }

  const cancelRestore = useCallback(() => {
    setToRestore(null)
    setRestoreError('')
  }, [])

  async function handleRestore() {
    setRestoring(true)
    setRestoreError('')
    // Only deleted_at is sent; the database empties deleted_by and keeps the status.
    const { data, error } = await supabase
      .from('use_cases')
      .update({ deleted_at: null })
      .eq('id', toRestore.id)
      .not('deleted_at', 'is', null)
      .select('id')
    setRestoring(false)
    if (error || data.length === 0) {
      setRestoreError(error ? friendlyError(error, t('action.restoreUseCase'), t) : t('deleted.notFound'))
      if (!error) loadDeleted()
      return
    }
    setToRestore(null)
    setNotice(t('deleted.restored'))
    loadDeleted()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-heading">{t('nav.deleted')}</h1>
        <p className="mt-1 text-body">{t('deleted.subtitle')}</p>
      </div>

      {notice && (
        <p ref={noticeRef} role="status" className="rounded-lg border border-ok-line bg-ok px-3 py-2 text-sm text-ok-text">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="text-body">{t('deleted.loading')}</p>
      ) : loadError ? (
        <div className="space-y-3">
          <ErrorMessage>{loadError}</ErrorMessage>
          <button type="button" onClick={loadDeleted} className="link text-sm">
            {t('common.tryAgain')}
          </button>
        </div>
      ) : items.length === 0 ? (
        <section className="card-gray px-5 py-10 text-center">
          <h2 className="font-display text-xl font-bold text-heading">{t('deleted.emptyTitle')}</h2>
          <p className="mx-auto mt-2 max-w-md text-body">{t('deleted.emptyText')}</p>
        </section>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <DeletedCard key={item.id} item={item} onRestore={openRestore} />
          ))}
        </ul>
      )}

      {toRestore && (
        <ConfirmDialog
          title={t('deleted.restoreTitle')}
          confirmLabel={t('deleted.restoreConfirm')}
          busyLabel={t('deleted.restoring')}
          destructive={false}
          busy={restoring}
          error={restoreError}
          onConfirm={handleRestore}
          onCancel={cancelRestore}
        >
          <p>
            {t('deleted.restoreText', {
              title: <span className="wrap-anywhere font-semibold text-heading">{toRestore.title}</span>,
              status: <span className="font-semibold text-heading">{statusLabel(toRestore.status, t)}</span>,
            })}
          </p>
        </ConfirmDialog>
      )}
    </div>
  )
}

function DeletedCard({ item, onRestore }) {
  const { t } = useT()
  return (
    <li className="card-gray p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold wrap-anywhere text-heading">{item.title}</h2>
          <p className="mt-0.5 text-sm wrap-anywhere text-body">
            {item.author?.full_name || t('review.unknownAuthor')} · {formatArea(item.areas)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={item.status} />
          <span className="rounded-full border border-field-line px-2.5 py-0.5 text-xs font-semibold text-heading">
            {t('deleted.badge')}
          </span>
        </div>
      </div>
      <ProblemPreview text={item.problem} variant="card" />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 text-sm wrap-anywhere text-body">
          {t('deleted.deletedBy', {
            name: <span className="font-semibold text-heading">{item.deleter?.full_name || t('deleted.unknownUser')}</span>,
            date: <time dateTime={item.deleted_at}>{formatDateTime(item.deleted_at)}</time>,
          })}
        </p>
        <button
          type="button"
          onClick={() => onRestore(item)}
          aria-label={t('deleted.restoreLabel', { title: item.title })}
          className="btn btn-secondary btn-sm"
        >
          {t('deleted.restore')}
        </button>
      </div>
      {(item.manager_comment || item.use_case_comments.length > 0) && (
        <div className="mt-4 max-w-3xl space-y-2 border-t border-line pt-3">
          <ManagerComment text={item.manager_comment} at={item.manager_comment_at} comments={item.use_case_comments} />
          <CommentList comments={item.use_case_comments} />
        </div>
      )}
    </li>
  )
}

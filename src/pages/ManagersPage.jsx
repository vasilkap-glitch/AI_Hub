import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../lib/auth'
import { useT } from '../i18n'
import { assignDepartment, loadManagerAssignments, removeDepartment } from '../lib/managerAssignments'
import ConfirmDialog from '../components/ConfirmDialog'
import { ErrorMessage, successClass } from '../components/FormField'

const boxKey = (managerId, departmentId) => `${managerId}:${departmentId}`
const boxId = (managerId, departmentId) => `md-${managerId}-${departmentId}`

// "Managers": for admins only (AdminRoute). Every change is saved right away. A box changes only after the
// database confirmed it. The real protection is in the database: only an admin may add or delete assignments.
export default function ManagersPage() {
  const { t } = useT()
  const { user } = useAuth()
  const [managers, setManagers] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [messages, setMessages] = useState({}) // manager id -> { text } or { error }
  const [saving, setSaving] = useState([]) // keys of the boxes that are being saved
  const savingRef = useRef(new Set()) // the same, but up to date at once, so a double click sends one request
  const [toRemove, setToRemove] = useState(null) // { manager, department }
  const [removeError, setRemoveError] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    const result = await loadManagerAssignments(t)
    if (result.error) {
      setLoadError(result.error)
    } else {
      setManagers(result.managers)
      setDepartments(result.departments)
    }
    setLoading(false)
  }, [t])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Runs one change and returns its error, if any. Does nothing while the same box is still being saved.
  async function save(manager, department, request, nextIds, successText) {
    const key = boxKey(manager.id, department.id)
    if (savingRef.current.has(key)) return undefined
    savingRef.current.add(key)
    setSaving([...savingRef.current])
    setMessages((all) => ({ ...all, [manager.id]: undefined }))

    const { error } = await request()

    savingRef.current.delete(key)
    setSaving([...savingRef.current])
    if (!error) {
      setManagers((list) =>
        list.map((m) => (m.id === manager.id ? { ...m, departmentIds: nextIds(m.departmentIds) } : m)),
      )
      setMessages((all) => ({ ...all, [manager.id]: { text: successText } }))
    }
    return error
  }

  async function handleAssign(manager, department) {
    const error = await save(
      manager,
      department,
      () => assignDepartment(manager.id, department.id, user.id, t),
      (ids) => [...ids, department.id],
      t('managers.assigned', { department: department.name_en, name: manager.full_name }),
    )
    if (error) setMessages((all) => ({ ...all, [manager.id]: { error } }))
  }

  async function handleRemove() {
    const { manager, department } = toRemove
    setRemoveError('')
    const error = await save(
      manager,
      department,
      () => removeDepartment(manager.id, department.id, t),
      (ids) => ids.filter((id) => id !== department.id),
      t('managers.removed', { department: department.name_en, name: manager.full_name }),
    )
    if (error) setRemoveError(error)
    else closeDialog()
  }

  // Back to the box that opened the dialog, so keyboard users do not lose their place.
  function closeDialog() {
    document.getElementById(boxId(toRemove.manager.id, toRemove.department.id))?.focus()
    setToRemove(null)
    setRemoveError('')
  }

  function handleToggle(manager, department, isAssigned) {
    if (savingRef.current.has(boxKey(manager.id, department.id))) return
    if (isAssigned) setToRemove({ manager, department })
    else handleAssign(manager, department)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-heading">{t('nav.managers')}</h1>
        <p className="mt-1 text-body">{t('managers.subtitle')}</p>
      </div>

      {loading ? (
        <p role="status" className="text-body">
          {t('managers.loading')}
        </p>
      ) : loadError ? (
        <div className="space-y-3">
          <ErrorMessage>{loadError}</ErrorMessage>
          <button type="button" onClick={loadData} className="link text-sm">
            {t('common.tryAgain')}
          </button>
        </div>
      ) : managers.length === 0 ? (
        <section className="card-gray p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold text-heading">{t('managers.emptyTitle')}</h2>
          <p className="mt-1 text-body">{t('managers.emptyText')}</p>
        </section>
      ) : (
        <ul className="space-y-4">
          {managers.map((manager) => (
            <li key={manager.id} className="card-gray p-4 sm:p-5">
              <h2 id={`manager-${manager.id}`} className="font-display text-lg font-bold wrap-anywhere text-heading">
                {manager.full_name}
              </h2>
              <div
                role="group"
                aria-labelledby={`manager-${manager.id}`}
                className="mt-3 grid gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-4"
              >
                {departments.map((department) => {
                  const isAssigned = manager.departmentIds.includes(department.id)
                  const isSaving = saving.includes(boxKey(manager.id, department.id))
                  const id = boxId(manager.id, department.id)
                  return (
                    <label key={department.id} htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 text-body">
                      {/* aria-disabled instead of disabled: a disabled box would lose the keyboard focus. */}
                      <input
                        id={id}
                        type="checkbox"
                        checked={isAssigned}
                        aria-disabled={isSaving}
                        onChange={() => handleToggle(manager, department, isAssigned)}
                        className={`h-5 w-5 shrink-0 accent-brand ${isSaving ? 'opacity-60' : ''}`}
                      />
                      <span>{department.name_en}</span>
                      {isSaving && <span className="text-sm">{t('common.saving')}</span>}
                    </label>
                  )
                })}
              </div>
              {/* Always in the page, so screen readers announce the text when it appears. */}
              <div role="status">
                {messages[manager.id]?.text && <p className={`mt-3 ${successClass}`}>{messages[manager.id].text}</p>}
              </div>
              {messages[manager.id]?.error && (
                <div className="mt-3">
                  <ErrorMessage>{messages[manager.id].error}</ErrorMessage>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {toRemove && (
        <ConfirmDialog
          title={t('managers.removeTitle')}
          confirmLabel={t('managers.removeConfirm')}
          busyLabel={t('managers.removing')}
          busy={saving.includes(boxKey(toRemove.manager.id, toRemove.department.id))}
          error={removeError}
          onConfirm={handleRemove}
          onCancel={closeDialog}
        >
          {t('managers.removeText', { department: toRemove.department.name_en, name: toRemove.manager.full_name })}
        </ConfirmDialog>
      )}
    </div>
  )
}

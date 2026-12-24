import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import AreaSelect from './AreaSelect'
import FormField, { ErrorMessage, inputClass, secondaryButtonClass } from './FormField'
import ManagerComment from './ManagerComment'
import { CommentField, CommentList } from './CommentThread'
import { AI_TOOLS, MAX_HOURS_PER_WEEK, MAX_OTHER_TOOL_LENGTH, toolLabel } from '../lib/useCases'
import { FIRST_STATUS, statusLabel } from '../lib/statuses'

// Form for creating and editing a use case.
// Only for use cases with status Idea: after that the content is locked (isContentLocked).
// It never sends status or manager_comment: only a manager or higher may change those,
// and the database (trigger protect_use_case_fields) enforces that.
// When editing, the comments and an optional comment field are part of this form, so there is one
// "Save changes" and one "Cancel": onSave(values, comment). The comment is '' when nothing was typed.
export default function UseCaseForm({ initial, comments, departments, defaultAreaId, saving, serverError, onSave, onCancel }) {
  const { t } = useT()
  const isEdit = Boolean(initial)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [problem, setProblem] = useState(initial?.problem ?? '')
  const [aiTool, setAiTool] = useState(initial?.ai_tool ?? '')
  const [aiToolOther, setAiToolOther] = useState(initial?.ai_tool_other ?? '')
  const [areaId, setAreaId] = useState(initial?.area_id ?? defaultAreaId ?? '')
  const [hours, setHours] = useState(initial ? String(Number(initial.hours_saved_per_week)) : '')
  const [comment, setComment] = useState('')
  const [errors, setErrors] = useState({})
  const titleRef = useRef(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  // The user's area may load after the form opens.
  useEffect(() => {
    if (!isEdit && !areaId && defaultAreaId) setAreaId(defaultAreaId)
  }, [isEdit, areaId, defaultAreaId])

  function validate() {
    const next = {}
    if (!title.trim()) next.title = t('form.titleMissing')
    else if (title.trim().length > 200) next.title = t('form.titleTooLong', { max: 200 })
    if (!problem.trim()) next.problem = t('form.problemMissing')
    if (!aiTool) next.aiTool = t('form.toolMissing')
    if (aiTool === 'Other') {
      if (!aiToolOther.trim()) next.aiToolOther = t('form.otherToolMissing')
      else if (aiToolOther.trim().length > MAX_OTHER_TOOL_LENGTH)
        next.aiToolOther = t('form.otherToolTooLong', { max: MAX_OTHER_TOOL_LENGTH })
    }
    if (!areaId) next.areaId = t('form.areaMissing')
    const n = Number(hours)
    if (hours.trim() === '' || !Number.isFinite(n)) next.hours = t('form.hoursInvalid')
    else if (n < 0) next.hours = t('form.hoursNegative')
    else if (n > MAX_HOURS_PER_WEEK) next.hours = t('form.hoursTooMany', { max: MAX_HOURS_PER_WEEK })
    return next
  }

  function handleSubmit(e) {
    e.preventDefault()
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0) {
      const firstId = { title: 'uc-title', problem: 'uc-problem', aiTool: 'uc-tool', aiToolOther: 'uc-tool-other', areaId: 'uc-area', hours: 'uc-hours' }[
        Object.keys(next)[0]
      ]
      document.getElementById(firstId)?.focus()
      return
    }
    const values = {
      title: title.trim(),
      problem: problem.trim(),
      ai_tool: aiTool,
      // Only 'Other' keeps a tool name; every other tool saves null.
      ai_tool_other: aiTool === 'Other' ? aiToolOther.trim() : null,
      area_id: areaId,
      hours_saved_per_week: Math.round(Number(hours) * 100) / 100,
    }
    onSave(values, comment.trim())
  }

  const describedBy = (key, id) => (errors[key] ? `${id}-error` : undefined)

  return (
    <section className="rounded-2xl border-t-4 border-gold bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6">
      <h2 className="font-display text-xl font-bold text-ink">{isEdit ? t('form.editTitle') : t('myUseCases.new')}</h2>
      {!isEdit && (
        <p className="mt-1 text-sm text-muted">{t('form.intro', { status: statusLabel(FIRST_STATUS, t) })}</p>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        <FormField label={t('common.title')} htmlFor="uc-title" error={errors.title}>
          <input
            ref={titleRef}
            id="uc-title"
            type="text"
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={describedBy('title', 'uc-title')}
            className={inputClass}
            placeholder={t('form.titlePlaceholder')}
          />
        </FormField>

        <FormField label={t('form.problem')} htmlFor="uc-problem" error={errors.problem}>
          <textarea
            id="uc-problem"
            rows={4}
            value={problem}
            onChange={(e) => setProblem(e.target.value)}
            aria-invalid={Boolean(errors.problem)}
            aria-describedby={describedBy('problem', 'uc-problem')}
            className={`${inputClass} resize-y`}
            placeholder={t('form.problemPlaceholder')}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label={t('common.aiTool')} htmlFor="uc-tool" error={errors.aiTool}>
            <select
              id="uc-tool"
              value={aiTool}
              onChange={(e) => setAiTool(e.target.value)}
              aria-invalid={Boolean(errors.aiTool)}
              aria-describedby={describedBy('aiTool', 'uc-tool')}
              className={inputClass}
            >
              <option value="">{t('form.selectTool')}</option>
              {AI_TOOLS.map((tool) => (
                <option key={tool} value={tool}>
                  {toolLabel(tool, t)}
                </option>
              ))}
            </select>
            {aiTool === 'Other' && (
              <div className="mt-3">
                <FormField label={t('form.otherTool')} htmlFor="uc-tool-other" error={errors.aiToolOther}>
                  <input
                    id="uc-tool-other"
                    type="text"
                    maxLength={MAX_OTHER_TOOL_LENGTH}
                    value={aiToolOther}
                    onChange={(e) => setAiToolOther(e.target.value)}
                    aria-invalid={Boolean(errors.aiToolOther)}
                    aria-describedby={describedBy('aiToolOther', 'uc-tool-other')}
                    className={inputClass}
                    placeholder={t('form.otherToolPlaceholder')}
                  />
                </FormField>
              </div>
            )}
          </FormField>

          <FormField label={t('common.area')} htmlFor="uc-area" error={errors.areaId}>
            <AreaSelect
              id="uc-area"
              departments={departments}
              placeholder={departments.length ? t('form.selectArea') : t('common.loadingAreas')}
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              aria-invalid={Boolean(errors.areaId)}
              aria-describedby={describedBy('areaId', 'uc-area')}
              className={inputClass}
            />
          </FormField>

          <FormField label={t('form.hours')} htmlFor="uc-hours" error={errors.hours}>
            <input
              id="uc-hours"
              type="number"
              inputMode="decimal"
              min="0"
              max={MAX_HOURS_PER_WEEK}
              step="0.5"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              aria-invalid={Boolean(errors.hours)}
              aria-describedby={describedBy('hours', 'uc-hours')}
              className={inputClass}
              placeholder="0"
            />
          </FormField>
        </div>

        {isEdit && (
          <section aria-labelledby="uc-comments" className="space-y-2 border-t border-black/10 pt-4">
            <h3 id="uc-comments" className="font-display text-lg font-bold text-ink">
              {t('common.comments')}
            </h3>
            <ManagerComment text={initial.manager_comment} at={initial.manager_comment_at} comments={comments} />
            <CommentList comments={comments} />
            <CommentField label={t('form.optionalComment')} value={comment} onChange={setComment} readOnly={saving} />
          </section>
        )}

        <ErrorMessage>{serverError}</ErrorMessage>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onCancel} disabled={saving} className={secondaryButtonClass}>
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center rounded-lg bg-ink px-4 py-2.5 font-semibold text-gold-bright transition hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? t('common.saving') : isEdit ? t('form.saveChanges') : t('form.add')}
          </button>
        </div>
      </form>
    </section>
  )
}

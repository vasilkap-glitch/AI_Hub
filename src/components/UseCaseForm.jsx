import { useEffect, useRef, useState } from 'react'
import FormField, { ErrorMessage, inputClass, secondaryButtonClass } from './FormField'
import ManagerComment from './ManagerComment'
import { CommentField, CommentList } from './CommentThread'
import { AI_TOOLS, MAX_HOURS_PER_WEEK, MAX_OTHER_TOOL_LENGTH } from '../lib/useCases'

// Form for creating and editing a use case.
// It never sends status or manager_comment: only a manager may change those,
// and the database (trigger protect_use_case_fields) enforces that.
// When editing, the comments and an optional comment field are part of this form, so there is one
// "Save changes" and one "Cancel": onSave(values, comment). The comment is '' when nothing was typed.
export default function UseCaseForm({ initial, comments, departments, defaultDepartmentId, saving, serverError, onSave, onCancel }) {
  const isEdit = Boolean(initial)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [problem, setProblem] = useState(initial?.problem ?? '')
  const [aiTool, setAiTool] = useState(initial?.ai_tool ?? '')
  const [aiToolOther, setAiToolOther] = useState(initial?.ai_tool_other ?? '')
  const [departmentId, setDepartmentId] = useState(initial?.department_id ?? defaultDepartmentId ?? '')
  const [hours, setHours] = useState(initial ? String(Number(initial.hours_saved_per_week)) : '')
  const [comment, setComment] = useState('')
  const [errors, setErrors] = useState({})
  const titleRef = useRef(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  // The user's department may load after the form opens.
  useEffect(() => {
    if (!isEdit && !departmentId && defaultDepartmentId) setDepartmentId(defaultDepartmentId)
  }, [isEdit, departmentId, defaultDepartmentId])

  function validate() {
    const next = {}
    if (!title.trim()) next.title = 'Enter a title.'
    else if (title.trim().length > 200) next.title = 'The title can be at most 200 characters.'
    if (!problem.trim()) next.problem = 'Describe the problem this use case solves.'
    if (!aiTool) next.aiTool = 'Choose the AI tool.'
    if (aiTool === 'Other') {
      if (!aiToolOther.trim()) next.aiToolOther = 'Write which AI tool you use.'
      else if (aiToolOther.trim().length > MAX_OTHER_TOOL_LENGTH)
        next.aiToolOther = `The tool name can be at most ${MAX_OTHER_TOOL_LENGTH} characters.`
    }
    if (!departmentId) next.departmentId = 'Choose a department.'
    const n = Number(hours)
    if (hours.trim() === '' || !Number.isFinite(n)) next.hours = 'Enter a number, for example 2 or 1.5.'
    else if (n < 0) next.hours = 'Hours cannot be negative. Enter 0 or more.'
    else if (n > MAX_HOURS_PER_WEEK) next.hours = `A week has ${MAX_HOURS_PER_WEEK} hours. Enter a smaller number.`
    return next
  }

  function handleSubmit(e) {
    e.preventDefault()
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0) {
      const firstId = { title: 'uc-title', problem: 'uc-problem', aiTool: 'uc-tool', aiToolOther: 'uc-tool-other', departmentId: 'uc-department', hours: 'uc-hours' }[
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
      department_id: departmentId,
      hours_saved_per_week: Math.round(Number(hours) * 100) / 100,
    }
    onSave(values, comment.trim())
  }

  const describedBy = (key, id) => (errors[key] ? `${id}-error` : undefined)

  return (
    <section className="rounded-2xl border-t-4 border-gold bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6">
      <h2 className="font-display text-xl font-bold text-ink">{isEdit ? 'Edit use case' : 'New use case'}</h2>
      {!isEdit && (
        <p className="mt-1 text-sm text-muted">New use cases start with the status “Idea”. A manager reviews them later.</p>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        <FormField label="Title" htmlFor="uc-title" error={errors.title}>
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
            placeholder="e.g. Drafting customer follow-up emails"
          />
        </FormField>

        <FormField label="Problem it solves" htmlFor="uc-problem" error={errors.problem}>
          <textarea
            id="uc-problem"
            rows={4}
            value={problem}
            onChange={(e) => setProblem(e.target.value)}
            aria-invalid={Boolean(errors.problem)}
            aria-describedby={describedBy('problem', 'uc-problem')}
            className={`${inputClass} resize-y`}
            placeholder="What took time before, and how does AI help?"
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="AI tool" htmlFor="uc-tool" error={errors.aiTool}>
            <select
              id="uc-tool"
              value={aiTool}
              onChange={(e) => setAiTool(e.target.value)}
              aria-invalid={Boolean(errors.aiTool)}
              aria-describedby={describedBy('aiTool', 'uc-tool')}
              className={inputClass}
            >
              <option value="">Select a tool</option>
              {AI_TOOLS.map((tool) => (
                <option key={tool} value={tool}>
                  {tool}
                </option>
              ))}
            </select>
            {aiTool === 'Other' && (
              <div className="mt-3">
                <FormField label="Which tool?" htmlFor="uc-tool-other" error={errors.aiToolOther}>
                  <input
                    id="uc-tool-other"
                    type="text"
                    maxLength={MAX_OTHER_TOOL_LENGTH}
                    value={aiToolOther}
                    onChange={(e) => setAiToolOther(e.target.value)}
                    aria-invalid={Boolean(errors.aiToolOther)}
                    aria-describedby={describedBy('aiToolOther', 'uc-tool-other')}
                    className={inputClass}
                    placeholder="e.g. Perplexity"
                  />
                </FormField>
              </div>
            )}
          </FormField>

          <FormField label="Department" htmlFor="uc-department" error={errors.departmentId}>
            <select
              id="uc-department"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              aria-invalid={Boolean(errors.departmentId)}
              aria-describedby={describedBy('departmentId', 'uc-department')}
              className={inputClass}
            >
              <option value="">{departments.length ? 'Select a department' : 'Loading departments…'}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Hours saved per week" htmlFor="uc-hours" error={errors.hours}>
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
              Comments
            </h3>
            <ManagerComment text={initial.manager_comment} at={initial.manager_comment_at} comments={comments} />
            <CommentList comments={comments} />
            <CommentField label="Your comment (optional)" value={comment} onChange={setComment} readOnly={saving} />
          </section>
        )}

        <ErrorMessage>{serverError}</ErrorMessage>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onCancel} disabled={saving} className={secondaryButtonClass}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center rounded-lg bg-ink px-4 py-2.5 font-semibold text-gold-bright transition hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add use case'}
          </button>
        </div>
      </form>
    </section>
  )
}

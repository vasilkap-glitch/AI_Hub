// Shared values and helpers for use cases.
// The allowed values must match the CHECK constraints in supabase/migrations.
// The statuses are in statuses.js. Functions that return text for the user take t from useT().

export const AI_TOOLS = ['ChatGPT', 'Claude', 'Copilot', 'Gemini', 'Würth GPT', 'Other']

// Max length of the tool name typed when ai_tool = 'Other' (also checked in the database).
export const MAX_OTHER_TOOL_LENGTH = 50

// The name shown to the user. Product names are not translated, only "Other" is.
export function toolLabel(tool, t) {
  return tool === 'Other' ? t('tool.other') : tool
}

// "Other: Notion AI" when the user named the tool, otherwise just the tool.
export function formatAiTool(item, t) {
  if (item.ai_tool === 'Other' && item.ai_tool_other) {
    return t('tool.otherNamed', { name: item.ai_tool_other })
  }
  return toolLabel(item.ai_tool, t)
}

// Upper limit used by the form: a week has 168 hours.
export const MAX_HOURS_PER_WEEK = 168

// Comments under a use case. The database allows 1000 characters; the form allows 500.
export const MAX_COMMENT_LENGTH = 500
export const COMMENT_COLUMNS = 'id, author_name, author_role, body, created_at'

const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Europe/Skopje',
})

// "15 Dec 2026, 14:05", always in Skopje time, wherever the browser is.
export function formatDateTime(value) {
  return value ? dateTimeFormat.format(new Date(value)) : ''
}

export function formatHours(value, t) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '–'
  return t('common.hours', { value: n.toLocaleString('en', { maximumFractionDigits: 2 }) })
}

// Turns a Supabase / network error into a sentence a user can act on.
// action: what failed, one of the "action." texts, e.g. t('action.saveUseCase').
export function friendlyError(error, action, t) {
  if (!error) return ''
  const message = String(error.message || '')

  if (/failed to fetch|networkerror|network request failed/i.test(message)) {
    return t('error.offline')
  }
  if (/jwt|session/i.test(message) || error.status === 401) {
    return t('error.sessionExpired')
  }
  if (error.code === '42501') {
    return t('error.notAllowed', { action })
  }
  if (error.code === '23514' || error.code === '22003' || error.code === '23502') {
    return t('error.invalidValues')
  }
  if (error.code === '23503') {
    return t('error.areaGone')
  }
  return t('error.failed', { action, message: message || t('error.unknown') })
}

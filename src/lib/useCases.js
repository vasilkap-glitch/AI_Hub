// Shared values and helpers for use cases.
// The allowed values must match the CHECK constraints in supabase/migrations.

export const AI_TOOLS = ['ChatGPT', 'Claude', 'Copilot', 'Gemini', 'Other']
export const STATUSES = ['Idea', 'Testing', 'In use', 'Rejected']

// Max length of the tool name typed when ai_tool = 'Other' (also checked in the database).
export const MAX_OTHER_TOOL_LENGTH = 50

// "Other: Notion AI" when the user named the tool, otherwise just the tool.
export function formatAiTool(item) {
  if (item.ai_tool === 'Other' && item.ai_tool_other) return `Other: ${item.ai_tool_other}`
  return item.ai_tool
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

export function formatHours(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '–'
  return `${n.toLocaleString('en', { maximumFractionDigits: 2 })} h`
}

// Turns a Supabase / network error into a sentence a user can act on.
export function friendlyError(error, action = 'complete this action') {
  if (!error) return ''
  const message = String(error.message || '')

  if (/failed to fetch|networkerror|network request failed/i.test(message)) {
    return 'Could not reach the server. Check your internet connection and try again.'
  }
  if (/jwt|session/i.test(message) || error.status === 401) {
    return 'Your session has expired. Please log out and log in again.'
  }
  if (error.code === '42501') {
    return `You are not allowed to ${action}.`
  }
  if (error.code === '23514' || error.code === '22003' || error.code === '23502') {
    return 'Some of the values are not valid. Check the form and try again.'
  }
  if (error.code === '23503') {
    return 'The selected department no longer exists. Pick another one.'
  }
  return `Could not ${action}. Please try again. (${message || 'unknown error'})`
}

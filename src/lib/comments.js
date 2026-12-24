import { hasRole } from './auth'
import { supabase } from './supabase'
import { COMMENT_COLUMNS, formatDateTime, friendlyError } from './useCases'

// When a manager edits the manager comment, the old text is kept as a comment in this format.
// It is stored in the database and never shown as it is, so it is not translated.
const PREVIOUS_PREFIX = 'Previous manager comment ('
const PREVIOUS_PATTERN = /^Previous manager comment \(([^)]*)\): ([\s\S]*)$/

export function previousVersionBody(at, text) {
  return `${PREVIOUS_PREFIX}${formatDateTime(at)}): ${text}`
}

// True when this comment was written by a manager or higher (author_role is a copy of the role).
export function isByManager(comment) {
  return hasRole({ role: comment.author_role }, 'manager')
}

// Separates the thread from the old versions of the manager comment (only comments written by a
// manager or higher count as such). Both lists are newest first, by the time the comment was created.
export function splitComments(comments = []) {
  const isPrevious = (c) => isByManager(c) && c.body.startsWith(PREVIOUS_PREFIX)
  // reverse() first: comments with the same time stay newest first too (the sort keeps their order).
  const newestFirst = [...comments].reverse().sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  return {
    thread: newestFirst.filter((c) => !isPrevious(c)),
    previousVersions: newestFirst
      .filter(isPrevious)
      .map((c) => {
        const [, date = '', text = c.body] = c.body.match(PREVIOUS_PATTERN) ?? []
        return { id: c.id, date, text }
      }),
  }
}

// Adds a comment to the thread of a use case. Returns { comment } or { error } (a readable sentence).
// t: from useT(). Only use_case_id and body are sent; the database sets the author, role and time.
export async function addComment(useCaseId, body, t) {
  const { data, error } = await supabase
    .from('use_case_comments')
    .insert({ use_case_id: useCaseId, body })
    .select(COMMENT_COLUMNS)
    .single()
  if (!error) return { comment: data }
  // 23503: the use case was deleted in the meantime; 42501: refused by the database rules.
  if (error.code === '23503' || error.code === '42501') {
    return { error: t('comments.notAllowed') }
  }
  return { error: friendlyError(error, t('action.saveComment'), t) }
}

// Returns the list of use cases with the new comment at the end of that use case's thread.
export function appendComment(items, useCaseId, comment) {
  return items.map((item) =>
    item.id === useCaseId ? { ...item, use_case_comments: [...(item.use_case_comments ?? []), comment] } : item,
  )
}

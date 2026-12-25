// The status of a use case: the only place in the app where the values are written.
// They must match the CHECK constraint use_cases_status_check in supabase/migrations.
import { hasRole } from './roles.js' // with .js: scripts/check-i18n.mjs loads this file in Node

// The normal flow, in order.
export const STATUS_FLOW = ['Idea', 'Manager approved', 'Committee approved', 'In development', 'Testing', 'In use']

// Possible at any step.
export const REJECTED = 'Rejected'

// All seven allowed values, in the order used by dropdowns, filters and the dashboard.
export const STATUSES = [...STATUS_FLOW, REJECTED]

// The name shown to the user. The value itself is never translated: it is what the database stores.
export function statusLabel(status, t) {
  return t(`status.${status}`)
}

// The look of each status: the only place that decides it. The colors are tokens in src/index.css;
// icon is a name in STATUS_ICONS (src/components/icons.jsx). Every status in STATUSES needs an entry.
export const STATUS_STYLES = {
  Idea: { badge: 'bg-idea text-idea-text border-idea-line', bar: 'bg-idea-bar', icon: 'bulb' },
  'Manager approved': { badge: 'bg-manager text-manager-text border-manager-line', bar: 'bg-manager-bar', icon: 'userCheck' },
  'Committee approved': { badge: 'bg-committee text-committee-text border-committee-line', bar: 'bg-committee-bar', icon: 'users' },
  'In development': { badge: 'bg-development text-development-text border-development-line', bar: 'bg-development-bar', icon: 'tools' },
  Testing: { badge: 'bg-testing text-testing-text border-testing-line', bar: 'bg-testing-bar', icon: 'flask' },
  'In use': { badge: 'bg-in-use text-in-use-text border-in-use-line', bar: 'bg-in-use-bar', icon: 'check' },
  [REJECTED]: { badge: 'bg-rejected text-rejected-text border-rejected-line', bar: 'bg-rejected-bar', icon: 'warning' },
}

export const FIRST_STATUS = 'Idea'
export const IN_USE = 'In use'

// The only changes a manager may make (reviewer and admin: any change).
// The database trigger protect_use_case_fields enforces the same list.
const MANAGER_CHANGES = {
  Idea: ['Manager approved', REJECTED],
  'Manager approved': [REJECTED],
}

// The statuses a manager may choose from the current one; empty when there is none.
export function managerNextStatuses(status) {
  return MANAGER_CHANGES[status] ?? []
}

// Once the status is not Idea, nobody can change the content (title, problem, tool, area, hours).
export function isContentLocked(useCase) {
  return useCase.status !== FIRST_STATUS
}

// Reviewer and admin may delete any use case, in any status. Everyone else only their own, while the status is Idea.
// This only decides who sees the button; the database trigger protect_use_case_fields enforces the same rule.
// useCase needs user_id and status; profile is the logged-in user.
export function canDelete(useCase, profile) {
  if (hasRole(profile, 'reviewer')) return true
  return useCase.user_id === profile?.id && useCase.status === FIRST_STATUS
}

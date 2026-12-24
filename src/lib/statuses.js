// The status of a use case: the only place in the app where the values are written.
// They must match the CHECK constraint use_cases_status_check in supabase/migrations.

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

// An author may delete their own use case only while the status is Idea (reviewer and admin: always, but not in
// this app yet). The database policy use_cases_delete enforces the same rule.
export function canAuthorDelete(useCase) {
  return useCase.status === FIRST_STATUS
}

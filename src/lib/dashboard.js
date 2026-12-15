// Dashboard numbers. Pure functions: they take the loaded use cases (and departments) and return
// plain numbers or rows. No React, no Supabase, no formatting, so each can be checked by hand.
import { AI_TOOLS, STATUSES } from './useCases'

// The status whose hours count as "saved". It is one of STATUSES.
const IN_USE = STATUSES.find((s) => s === 'In use')

// hours_saved_per_week is numeric(6,2) in the database and may arrive as a string.
function toHours(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

// Two decimals, like the database, so sums never show 0.30000000000000004.
function round2(n) {
  return Math.round(n * 100) / 100
}

// Card 1: total hours saved per week, only status "In use".
export function totalHoursInUse(useCases) {
  return round2(
    useCases.filter((u) => u.status === IN_USE).reduce((sum, u) => sum + toHours(u.hours_saved_per_week), 0),
  )
}

// Card 2: number of use cases per status, every status from STATUSES (0 when none).
export function countByStatus(useCases) {
  return STATUSES.map((status) => ({
    label: status,
    value: useCases.filter((u) => u.status === status).length,
  }))
}

// Card 3: hours per department, every department from the departments table (0 when none).
// inUse = only status "In use" (adds up to totalHoursInUse); all = every status.
// A use case whose department is missing from the list goes to one extra row, so no hours are lost.
export function hoursByDepartment(useCases, departments) {
  const rows = departments.map((d) => ({ id: d.id, label: d.name, inUse: 0, all: 0 }))
  const byId = new Map(rows.map((row) => [row.id, row]))
  let unknown = null

  for (const u of useCases) {
    let row = byId.get(u.department_id)
    if (!row) {
      unknown ??= { id: null, label: 'Unknown department', inUse: 0, all: 0 }
      row = unknown
    }
    const hours = toHours(u.hours_saved_per_week)
    row.all += hours
    if (u.status === IN_USE) row.inUse += hours
  }

  return (unknown ? [...rows, unknown] : rows).map(({ label, inUse, all }) => ({
    label,
    inUse: round2(inUse),
    all: round2(all),
  }))
}

// Card 4: number of use cases per AI tool, all statuses. Grouped by ai_tool only
// ("Other" is one group; ai_tool_other is ignored). Most used first; ties keep the AI_TOOLS order
// (Array.prototype.sort is stable).
export function countByTool(useCases) {
  return AI_TOOLS.map((tool) => ({
    label: tool,
    value: useCases.filter((u) => u.ai_tool === tool).length,
  })).sort((a, b) => b.value - a.value)
}

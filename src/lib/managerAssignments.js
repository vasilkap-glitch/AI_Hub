import { loadDepartments } from './areas'
import { supabase } from './supabase'
import { friendlyError } from './useCases'

// Which manager is responsible for which department (table manager_departments).
// Only an admin may add and delete rows; the database policies enforce that.
// t: from useT(). Errors come back as readable sentences.

// Returns { managers, departments } or { error }.
// managers: every user with role manager, by name, each with departmentIds (a list of ids).
export async function loadManagerAssignments(t) {
  const [managers, assignments, departments] = await Promise.all([
    supabase.from('profiles').select('id, full_name').eq('role', 'manager').order('full_name'),
    supabase.from('manager_departments').select('manager_id, department_id'),
    loadDepartments(),
  ])
  const error = managers.error || assignments.error || departments.error
  if (error) return { error: friendlyError(error, t('action.loadManagers'), t) }
  return {
    managers: managers.data.map((m) => ({
      ...m,
      departmentIds: assignments.data.filter((a) => a.manager_id === m.id).map((a) => a.department_id),
    })),
    departments: departments.data,
  }
}

// Returns {} when the department is assigned, or { error }.
// adminId is the logged-in admin; the database refuses any other value.
export async function assignDepartment(managerId, departmentId, adminId, t) {
  const { error } = await supabase
    .from('manager_departments')
    .insert({ manager_id: managerId, department_id: departmentId, assigned_by: adminId })
  // 23505: another admin assigned it in the meantime, so it is already as wanted.
  if (!error || error.code === '23505') return {}
  // 23514: the user is not a manager any more; 23503: the user or the department was deleted.
  if (error.code === '23514' || error.code === '23503') return { error: t('managers.changedMeanwhile') }
  return { error: friendlyError(error, t('action.changeAssignment'), t) }
}

// Returns {} when the department is removed, or { error }.
export async function removeDepartment(managerId, departmentId, t) {
  const { data, error } = await supabase
    .from('manager_departments')
    .delete()
    .eq('manager_id', managerId)
    .eq('department_id', departmentId)
    .select('department_id')
  if (error) return { error: friendlyError(error, t('action.changeAssignment'), t) }
  // A delete that is not allowed, or a row that is already gone, gives 0 rows and no error.
  if (data.length === 0) return { error: t('managers.changedMeanwhile') }
  return {}
}

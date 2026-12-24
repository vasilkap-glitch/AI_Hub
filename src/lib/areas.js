import { supabase } from './supabase'

// Company departments with their areas of work, both in the order set in the database.
// Users and use cases are attached to an area; the department comes from the area.
// Returns { data, error } like every Supabase query.
export function loadDepartments() {
  return supabase
    .from('departments')
    .select('id, name_en, areas(id, name_en)')
    .order('sort_order')
    .order('sort_order', { referencedTable: 'areas' })
}

// "Telesales · Sales", or just "Finance" when the area and the department have the same name.
export function formatArea(area) {
  if (!area) return '–'
  const department = area.departments?.name_en
  return department && department !== area.name_en ? `${area.name_en} · ${department}` : area.name_en
}

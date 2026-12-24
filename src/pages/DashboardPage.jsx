import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { loadDepartments } from '../lib/areas'
import { friendlyError } from '../lib/useCases'
import { ErrorMessage } from '../components/FormField'
import TotalHoursCard from '../components/dashboard/TotalHoursCard'
import StatusCountCard from '../components/dashboard/StatusCountCard'
import DepartmentHoursCard from '../components/dashboard/DepartmentHoursCard'
import ToolsCard from '../components/dashboard/ToolsCard'

// "Dashboard": for managers and higher (ManagerRoute). The data is loaded once and every card is computed
// in the browser from that list. The real protection is the database policy use_cases_select_manager.
export default function DashboardPage() {
  const [useCases, setUseCases] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    const [cases, depts] = await Promise.all([
      supabase.from('use_cases').select('status, hours_saved_per_week, ai_tool, area_id, areas(name_en, department_id)'),
      loadDepartments(),
    ])
    const error = cases.error || depts.error
    if (error) {
      setLoadError(friendlyError(error, 'load the dashboard'))
    } else {
      setUseCases(cases.data)
      setDepartments(depts.data)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">Dashboard</h1>
        <p className="mt-1 text-muted">How much time AI saves across the company.</p>
      </div>

      {loadError ? (
        <div className="space-y-3">
          <ErrorMessage>{loadError}</ErrorMessage>
          <button type="button" onClick={loadData} className="text-sm font-semibold text-gold-text underline">
            Try again
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <TotalHoursCard useCases={useCases} loading={loading} />
          <StatusCountCard useCases={useCases} loading={loading} />
          <DepartmentHoursCard useCases={useCases} departments={departments} loading={loading} />
          <ToolsCard useCases={useCases} loading={loading} />
        </div>
      )}
    </div>
  )
}

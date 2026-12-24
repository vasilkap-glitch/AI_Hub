import { Navigate, Outlet } from 'react-router-dom'
import { hasRole, useAuth } from '../lib/auth'
import { useT } from '../i18n'

// Pages for managers and higher (reviewer, admin). This check is only for comfort (an employee is sent back to their own page);
// the real protection is the database: RLS policies and the protect_use_case_fields trigger.
export default function ManagerRoute() {
  const { t } = useT()
  const { session, profile, loading } = useAuth()

  // Right after login the profile arrives a moment after the session.
  // Wait for it, so a manager is not sent away while it is still loading.
  if (loading || (session && !profile)) {
    return (
      <p role="status" aria-live="polite" className="text-muted">
        {t('access.checking')}
      </p>
    )
  }
  if (!hasRole(profile, 'manager')) return <Navigate to="/my-use-cases" replace />
  return <Outlet />
}

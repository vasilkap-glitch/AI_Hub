import { Navigate, Outlet } from 'react-router-dom'
import { hasRole, useAuth } from '../lib/auth'
import { useT } from '../i18n'

// Pages for admins only. This check is only for comfort (everyone else is sent back to their own page);
// the real protection is the database: the insert and delete policies on manager_departments.
export default function AdminRoute() {
  const { t } = useT()
  const { session, profile, loading } = useAuth()

  // Right after login the profile arrives a moment after the session.
  // Wait for it, so an admin is not sent away while it is still loading.
  if (loading || (session && !profile)) {
    return (
      <p role="status" aria-live="polite" className="text-body">
        {t('access.checking')}
      </p>
    )
  }
  if (!hasRole(profile, 'admin')) return <Navigate to="/my-use-cases" replace />
  return <Outlet />
}

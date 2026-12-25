import { Navigate, Outlet } from 'react-router-dom'
import { hasRole, useAuth } from '../lib/auth'
import { useT } from '../i18n'

// Pages for reviewers and admins. This check is only for comfort (everyone else is sent back to their own page);
// the real protection is the database: only they can read and restore deleted use cases.
export default function ReviewerRoute() {
  const { t } = useT()
  const { session, profile, loading } = useAuth()

  // Right after login the profile arrives a moment after the session.
  // Wait for it, so a reviewer is not sent away while it is still loading.
  if (loading || (session && !profile)) {
    return (
      <p role="status" aria-live="polite" className="text-body">
        {t('access.checking')}
      </p>
    )
  }
  if (!hasRole(profile, 'reviewer')) return <Navigate to="/my-use-cases" replace />
  return <Outlet />
}

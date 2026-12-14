import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import FullPageLoader from './FullPageLoader'

// Login and sign-up: a user who is already logged in goes straight into the app.
export default function PublicOnlyRoute() {
  const { session, loading } = useAuth()

  if (loading) return <FullPageLoader />
  if (session) return <Navigate to="/my-use-cases" replace />
  return <Outlet />
}

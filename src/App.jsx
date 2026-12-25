import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './lib/auth'
import ProtectedRoute from './components/ProtectedRoute'
import PublicOnlyRoute from './components/PublicOnlyRoute'
import AppLayout from './components/AppLayout'
import ManagerRoute from './components/ManagerRoute'
import ReviewerRoute from './components/ReviewerRoute'
import AdminRoute from './components/AdminRoute'
import LoginPage from './pages/LoginPage'
import SignupPage from './pages/SignupPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import MyUseCasesPage from './pages/MyUseCasesPage'
import ReviewPage from './pages/ReviewPage'
import DashboardPage from './pages/DashboardPage'
import DeletedPage from './pages/DeletedPage'
import ManagersPage from './pages/ManagersPage'

export default function App() {
  const { recovery } = useAuth()
  const { pathname } = useLocation()

  // After the link from the email: no other page opens until the password is changed.
  if (recovery && pathname !== '/reset-password') return <Navigate to="/reset-password" replace />

  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
      </Route>

      {/* Open to everyone, logged in or not */}
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/my-use-cases" element={<MyUseCasesPage />} />
          <Route element={<ManagerRoute />}>
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
          </Route>
          <Route element={<ReviewerRoute />}>
            <Route path="/deleted" element={<DeletedPage />} />
          </Route>
          <Route element={<AdminRoute />}>
            <Route path="/admin/managers" element={<ManagersPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/my-use-cases" replace />} />
    </Routes>
  )
}

import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import PublicOnlyRoute from './components/PublicOnlyRoute'
import AppLayout from './components/AppLayout'
import ManagerRoute from './components/ManagerRoute'
import LoginPage from './pages/LoginPage'
import SignupPage from './pages/SignupPage'
import MyUseCasesPage from './pages/MyUseCasesPage'
import ReviewPage from './pages/ReviewPage'
import DashboardPage from './pages/DashboardPage'

export default function App() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/my-use-cases" element={<MyUseCasesPage />} />
          <Route element={<ManagerRoute />}>
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/my-use-cases" replace />} />
    </Routes>
  )
}

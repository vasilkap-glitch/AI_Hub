import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { hasRole, useAuth } from '../lib/auth'
import Footer from './Footer'

// Inner pages: dark header, flat light background, light footer. No radar here.
export default function AppLayout() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await signOut()
    navigate('/login', { replace: true })
  }

  const navClass = ({ isActive }) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition ${
      isActive ? 'bg-gold text-ink' : 'text-paper hover:bg-white/10'
    }`

  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <header className="sticky top-0 z-40 border-b-2 border-gold bg-ink text-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
          <NavLink to="/my-use-cases" className="flex items-center gap-3">
            <img src="/transability_icon.svg" alt="" className="h-9 w-9 rounded-lg ring-1 ring-gold/40" />
            <span className="leading-tight">
              <span className="block font-display text-sm font-bold tracking-[0.22em] text-gold">TRANS·ABILITY</span>
              <span className="block text-xs text-muted-dark">AI Use-Case Tracker</span>
            </span>
          </NavLink>

          <nav aria-label="Main" className="order-3 flex w-full gap-2 sm:order-none sm:w-auto">
            <NavLink to="/my-use-cases" className={navClass}>
              My use cases
            </NavLink>
            {hasRole(profile, 'manager') && (
              <>
                <NavLink to="/review" className={navClass}>
                  Review
                </NavLink>
                <NavLink to="/dashboard" className={navClass}>
                  Dashboard
                </NavLink>
              </>
            )}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            {profile && (
              <span className="hidden text-right text-sm leading-tight sm:block">
                <span className="block font-medium text-paper">{profile.full_name}</span>
                <span className="block text-xs capitalize text-muted-dark">{profile.role}</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-md border border-gold/60 px-3 py-1.5 text-sm font-medium text-gold-bright transition hover:bg-gold hover:text-ink"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        <Outlet />
      </main>

      <Footer variant="dark" className="sticky bottom-0 z-40 border-t-2 border-gold bg-ink" />
    </div>
  )
}

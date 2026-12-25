import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { hasRole, useAuth } from '../lib/auth'
import { useT } from '../i18n'
import Footer from './Footer'

// Inner pages: dark header that stays on top, dark footer at the end of the page. No radar here.
export default function AppLayout() {
  const { t } = useT()
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await signOut()
    navigate('/login', { replace: true })
  }

  const navClass = ({ isActive }) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition ${
      isActive ? 'tab-active' : 'text-body hover:bg-white/10'
    }`

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b-2 border-brand bg-header/92 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3">
          <NavLink to="/my-use-cases" className="text-[22px] leading-7 font-medium tracking-[0.5px] text-heading">
            {t('app.name')}
          </NavLink>
          {/* Between the name and the tabs; hidden while the tabs are on their own row below the name. */}
          <span aria-hidden="true" className="hidden h-7 w-px shrink-0 bg-field-line sm:block" />

          <nav aria-label={t('nav.label')} className="order-3 flex w-full flex-wrap gap-2 sm:order-none sm:w-auto">
            <NavLink to="/my-use-cases" className={navClass}>
              {t('nav.myUseCases')}
            </NavLink>
            {hasRole(profile, 'manager') && (
              <>
                <NavLink to="/review" className={navClass}>
                  {t('nav.review')}
                </NavLink>
                <NavLink to="/dashboard" className={navClass}>
                  {t('nav.dashboard')}
                </NavLink>
              </>
            )}
            {hasRole(profile, 'reviewer') && (
              <NavLink to="/deleted" className={navClass}>
                {t('nav.deleted')}
              </NavLink>
            )}
            {hasRole(profile, 'admin') && (
              <NavLink to="/admin/managers" className={navClass}>
                {t('nav.managers')}
              </NavLink>
            )}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            {profile && (
              <span className="hidden text-right text-sm leading-tight sm:block">
                <span className="block font-medium text-heading">{profile.full_name}</span>
                <span className="block text-xs capitalize text-body">{t(`role.${profile.role}`)}</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="btn btn-secondary btn-sm"
            >
              {t('nav.logOut')}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        <Outlet />
      </main>

      <Footer className="border-t-2 border-brand bg-header/92" />
    </div>
  )
}

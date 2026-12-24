import AppBrand from './AppBrand'
import Radar from './Radar'
import Footer from './Footer'
import { useT } from '../i18n'

// Login and sign-up: app name on the left (on top on mobile), form on the right with the radar behind it.
// overflow-hidden: the radar is larger than the card and must not make the page scroll sideways.
export default function AuthLayout({ children }) {
  const { t } = useT()
  return (
    <div className="auth-bg relative flex min-h-dvh flex-col overflow-hidden">
      <main className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-6 px-4 py-6 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:py-4">
        <section className="relative z-10 flex flex-col items-center text-center" aria-label={t('app.name')}>
          <AppBrand />
          <p className="mt-1 font-display text-lg font-medium text-body lg:mt-2 lg:text-[23px]">{t('brand.motto')}</p>
        </section>

        <section className="relative mx-auto w-full max-w-md">
          <Radar className="absolute top-1/2 left-1/2 w-[640px] -translate-x-1/2 -translate-y-1/2 lg:w-[760px]" />
          <div className="relative">{children}</div>
        </section>
      </main>
      <Footer className="relative" />
    </div>
  )
}

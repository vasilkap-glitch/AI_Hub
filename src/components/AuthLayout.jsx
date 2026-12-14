import Radar from './Radar'
import Footer from './Footer'
import { MOTTO } from '../config'

// Login and sign-up: brand on the left (on top on mobile), form on the right.
export default function AuthLayout({ children }) {
  return (
    <div className="auth-bg flex min-h-dvh flex-col text-paper">
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-6 px-4 py-6 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:py-4">
        <section className="flex flex-col items-center text-center" aria-label="Trans·Ability">
          <Radar className="w-[170px] sm:w-[210px] lg:w-[300px]" />
          <p className="mt-3 font-display text-2xl font-bold tracking-[0.28em] text-gold lg:mt-5 lg:text-[32px]">
            TRANS·ABILITY
          </p>
          <p className="mt-1 font-display text-lg font-medium text-paper lg:mt-2 lg:text-[23px]">{MOTTO}</p>
        </section>

        <section className="mx-auto w-full max-w-md">
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-gold-bright">
            AI Use-Case Tracker
          </p>
          {children}
        </section>
      </main>
      <Footer variant="dark" />
    </div>
  )
}

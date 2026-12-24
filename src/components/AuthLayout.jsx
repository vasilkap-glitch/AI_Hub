import Radar from './Radar'
import Footer from './Footer'

// Login and sign-up: the form in the middle with the radar behind it.
// overflow-hidden: the radar is larger than the card and must not make the page scroll sideways.
export default function AuthLayout({ children }) {
  return (
    <div className="auth-bg relative flex min-h-dvh flex-col overflow-hidden">
      <main className="flex w-full flex-1 flex-col justify-center px-4 py-6 sm:px-6 lg:py-4">
        <div className="relative mx-auto w-full max-w-md">
          <Radar className="absolute top-1/2 left-1/2 w-[640px] -translate-x-1/2 -translate-y-1/2 lg:w-[760px]" />
          <div className="relative">{children}</div>
        </div>
      </main>
      <Footer className="relative" />
    </div>
  )
}

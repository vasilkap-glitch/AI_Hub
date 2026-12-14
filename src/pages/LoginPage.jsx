import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import AuthLayout from '../components/AuthLayout'
import FormField, { ErrorMessage, inputClass, primaryButtonClass } from '../components/FormField'
import { DEMO_MANAGER } from '../config'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Browsers do not autofill read-only fields. The fields stay read-only until the user
  // touches the form, so a saved account is offered only after a click or tap, not on page load
  // or after Log out. Unlocking happens on pointer/touch down, before the field gets focus,
  // so on mobile the keyboard opens with a single tap.
  const [unlocked, setUnlocked] = useState(false)
  const emailRef = useRef(null)
  const passwordRef = useRef(null)

  function unlock() {
    if (emailRef.current) emailRef.current.readOnly = false
    if (passwordRef.current) passwordRef.current.readOnly = false
    setUnlocked(true)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) {
      setError(error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message)
      return
    }
    navigate(location.state?.from || '/my-use-cases', { replace: true })
  }

  const demoReady = DEMO_MANAGER.email && DEMO_MANAGER.password

  return (
    <AuthLayout>
      <div className="rounded-2xl bg-white p-5 text-ink shadow-2xl ring-1 ring-gold/30 sm:p-6">
        <h1 className="font-display text-2xl font-bold">Log in</h1>
        <form
          onSubmit={handleSubmit}
          onPointerDownCapture={unlock}
          onTouchStartCapture={unlock}
          className="mt-4 space-y-3"
        >
          <FormField label="Email" htmlFor="email">
            <input
              ref={emailRef}
              id="email"
              type="email"
              autoComplete="username"
              required
              readOnly={!unlocked}
              onFocus={unlock}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <FormField label="Password" htmlFor="password">
            <input
              ref={passwordRef}
              id="password"
              type="password"
              autoComplete="current-password"
              required
              readOnly={!unlocked}
              onFocus={unlock}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <ErrorMessage>{error}</ErrorMessage>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? 'Logging in…' : 'Log in'}
          </button>
        </form>
        <p className="mt-3 text-sm text-muted">
          No account yet?{' '}
          <Link to="/signup" className="font-semibold text-gold-text underline underline-offset-4 hover:text-ink">
            Sign up
          </Link>
        </p>
      </div>

      <aside
        aria-labelledby="demo-title"
        className="mt-3 rounded-xl border border-gold/50 bg-black/40 px-4 py-3 text-sm"
      >
        <p id="demo-title" className="font-semibold text-gold-bright">
          Demo manager account
        </p>
        {demoReady ? (
          <>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-paper">
              <dt className="text-muted-dark">Email</dt>
              <dd className="break-all font-mono">{DEMO_MANAGER.email}</dd>
              <dt className="text-muted-dark">Password</dt>
              <dd className="break-all font-mono">{DEMO_MANAGER.password}</dd>
            </dl>
            <button
              type="button"
              onClick={() => {
                unlock()
                setEmail(DEMO_MANAGER.email)
                setPassword(DEMO_MANAGER.password)
              }}
              className="mt-2 font-medium text-gold-bright underline underline-offset-4 hover:text-gold"
            >
              Fill in the form
            </button>
          </>
        ) : (
          <p className="mt-1 text-muted-dark">The demo account details will be added here.</p>
        )}
      </aside>
    </AuthLayout>
  )
}

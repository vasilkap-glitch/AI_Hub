import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import AuthLayout from '../components/AuthLayout'
import FormField, { ErrorMessage, inputClass, primaryButtonClass } from '../components/FormField'
import PasswordInput from '../components/PasswordInput'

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
            <PasswordInput
              ref={passwordRef}
              id="password"
              autoComplete="current-password"
              required
              readOnly={!unlocked}
              onFocus={unlock}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
    </AuthLayout>
  )
}

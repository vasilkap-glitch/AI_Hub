import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useT } from '../i18n'
import { supabase } from '../lib/supabase'
import AuthHeading from '../components/AuthHeading'
import AuthLayout from '../components/AuthLayout'
import FormField, { ErrorMessage, inputClass, primaryButtonClass, successClass } from '../components/FormField'
import PasswordInput from '../components/PasswordInput'

export default function LoginPage() {
  const { t } = useT()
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
      setError(error.message === 'Invalid login credentials' ? t('login.wrongCredentials') : error.message)
      return
    }
    navigate(location.state?.from || '/my-use-cases', { replace: true })
  }

  return (
    <AuthLayout>
      <div className="glass-card p-5 shadow-2xl sm:p-6">
        <AuthHeading title={t('login.title', { app: t('app.name') })} />
        <form
          onSubmit={handleSubmit}
          onPointerDownCapture={unlock}
          onTouchStartCapture={unlock}
          className="mt-4 space-y-3"
        >
          <FormField label={t('common.email')} htmlFor="email">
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
          <FormField label={t('common.password')} htmlFor="password">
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
          <p className="text-sm">
            <Link to="/forgot-password" className="link">
              {t('login.forgot')}
            </Link>
          </p>
          {location.state?.passwordChanged && !error && (
            <p role="status" className={successClass}>
              {t('login.passwordChanged')}
            </p>
          )}
          <ErrorMessage>{error}</ErrorMessage>
          <button type="submit" disabled={busy} className={`${primaryButtonClass} w-full`}>
            {busy ? t('login.busy') : t('common.logIn')}
          </button>
        </form>
        <p className="mt-3 text-sm text-body">
          {t('login.noAccount')}{' '}
          <Link to="/signup" className="link">
            {t('common.signUp')}
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}

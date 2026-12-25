import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useT } from '../i18n'
import { supabase } from '../lib/supabase'
import AuthHeading from '../components/AuthHeading'
import AuthLayout from '../components/AuthLayout'
import FormField, { ErrorMessage, inputClass, primaryButtonClass, successClass } from '../components/FormField'
import PasswordInput from '../components/PasswordInput'

// A confirmation link that has expired or was already used comes back here with the error in the address,
// after # or after ?: /login#error=access_denied&error_code=otp_expired&...
function hasLinkError({ hash, search }) {
  return [hash.slice(1), search].some((part) => {
    const params = new URLSearchParams(part)
    return [params.get('error'), params.get('error_code')].some(
      (value) => value === 'otp_expired' || value === 'access_denied',
    )
  })
}

export default function LoginPage() {
  const { t } = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Read once, when the page opens; then the error is removed from the address, so a refresh does not show it.
  const [linkExpired] = useState(() => hasLinkError(location))
  useEffect(() => {
    if (hasLinkError(location)) navigate('/login', { replace: true, state: location.state })
  }, [location, navigate])

  // The address that still has to be confirmed. Supabase checks the password first, so only the owner sees this.
  const [unconfirmed, setUnconfirmed] = useState('')
  const [resend, setResend] = useState({ busy: false, sent: false, error: '' })
  const resending = useRef(false) // a double click must not send two emails

  async function handleResend() {
    if (resending.current) return
    resending.current = true
    setResend({ busy: true, sent: false, error: '' })
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: unconfirmed,
      options: { emailRedirectTo: `${window.location.origin}/login` },
    })
    resending.current = false

    // As on "Forgot password?", only no connection and too many requests are shown. The limit on emails
    // may be shown here, because this user has already typed the right password.
    let message = ''
    if (error?.name === 'AuthRetryableFetchError' && !error.status) message = t('error.offline')
    else if (error?.code === 'over_request_rate_limit' || error?.code === 'over_email_send_rate_limit') {
      message = t('forgot.tooMany')
    }
    setResend({ busy: false, sent: !message, error: message })
  }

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
    setUnconfirmed('')
    setResend({ busy: false, sent: false, error: '' })
    setBusy(true)
    const address = email.trim()
    const { error } = await supabase.auth.signInWithPassword({ email: address, password })
    setBusy(false)
    if (error?.code === 'email_not_confirmed') {
      setError(t('login.notConfirmed'))
      setUnconfirmed(address)
      return
    }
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
          {linkExpired && !error && (
            <p role="status" className="rounded-lg border border-line bg-field px-3 py-2 text-sm text-body">
              {t('login.linkExpired')}
            </p>
          )}
          <ErrorMessage>{error}</ErrorMessage>
          {unconfirmed && (
            <>
              <ErrorMessage>{resend.error}</ErrorMessage>
              {resend.sent && (
                <p role="status" className={successClass}>
                  {t('login.resent')}
                </p>
              )}
              <p className="text-sm">
                <button type="button" onClick={handleResend} disabled={resend.busy} className="link">
                  {resend.busy ? t('forgot.busy') : t('login.resend')}
                </button>
              </p>
            </>
          )}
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

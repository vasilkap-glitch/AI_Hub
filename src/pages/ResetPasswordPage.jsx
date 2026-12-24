import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useT } from '../i18n'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import AuthHeading from '../components/AuthHeading'
import AuthLayout from '../components/AuthLayout'
import FormField, { ErrorMessage, primaryButtonClass, successClass } from '../components/FormField'
import FullPageLoader from '../components/FullPageLoader'
import PasswordInput from '../components/PasswordInput'

// The same rule as on the sign-up page.
const MIN_LENGTH = 6

// Opened from the link in the email. The form is shown only while the user is in recovery (see lib/auth.jsx);
// a normal login, no login, or an expired link gets "Request a new link" instead.
export default function ResetPasswordPage() {
  const { t } = useT()
  const navigate = useNavigate()
  const { recovery, loading } = useAuth()
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [changed, setChanged] = useState(false)
  const [linkExpired, setLinkExpired] = useState(false)

  // Ends the session from the link and opens the log in page. Without a connection the page stays open.
  async function leave(passwordChanged) {
    setError('')
    setBusy(true)
    const { error } = await supabase.auth.signOut()
    setBusy(false)
    if (error) return setError(t('error.offline'))
    navigate('/login', { replace: true, state: { passwordChanged } })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (password.length < MIN_LENGTH) return setError(t('signup.passwordShort'))
    if (password !== repeat) return setError(t('reset.mismatch'))

    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (!error) {
      setChanged(true)
      return leave(true)
    }
    if (error.name === 'AuthRetryableFetchError' && !error.status) return setError(t('error.offline'))
    if (error.code === 'same_password') return setError(t('reset.samePassword'))
    if (error.code === 'weak_password') return setError(t('reset.weakPassword'))
    if (error.name === 'AuthSessionMissingError' || error.status === 401 || error.status === 403) {
      return setLinkExpired(true)
    }
    setError(t('reset.failed'))
  }

  if (loading) return <FullPageLoader />

  return (
    <AuthLayout>
      <div className="glass-card p-5 shadow-2xl sm:p-6">
        <AuthHeading title={t('reset.title')} />
        {changed ? (
          <div className="mt-4 space-y-3">
            <p role="status" className={successClass}>
              {t('reset.changed')}
            </p>
            <ErrorMessage>{error}</ErrorMessage>
            <button
              type="button"
              onClick={() => leave(true)}
              disabled={busy}
              className={`${primaryButtonClass} w-full`}
            >
              {t('common.backToLogin')}
            </button>
          </div>
        ) : recovery && !linkExpired ? (
          <>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <FormField label={t('reset.newPassword')} htmlFor="new_password" hint={t('signup.passwordHint')}>
                <PasswordInput
                  id="new_password"
                  autoComplete="new-password"
                  required
                  minLength={MIN_LENGTH}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </FormField>
              <FormField label={t('reset.repeatPassword')} htmlFor="repeat_password">
                <PasswordInput
                  id="repeat_password"
                  autoComplete="new-password"
                  required
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                />
              </FormField>
              <ErrorMessage>{error}</ErrorMessage>
              <button type="submit" disabled={busy} className={`${primaryButtonClass} w-full`}>
                {busy ? t('common.saving') : t('reset.save')}
              </button>
            </form>
            <p className="mt-3 text-sm text-body">
              <button type="button" onClick={() => leave(false)} disabled={busy} className="link">
                {t('common.backToLogin')}
              </button>
            </p>
          </>
        ) : (
          <div className="mt-4 space-y-3">
            <ErrorMessage>{t('reset.linkExpired')}</ErrorMessage>
            <p className="text-sm text-body">
              <Link to="/forgot-password" className="link">
                {t('reset.requestNew')}
              </Link>
            </p>
          </div>
        )}
      </div>
    </AuthLayout>
  )
}

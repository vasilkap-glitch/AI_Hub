import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useT } from '../i18n'
import { supabase } from '../lib/supabase'
import AuthHeading from '../components/AuthHeading'
import AuthLayout from '../components/AuthLayout'
import FormField, { ErrorMessage, inputClass, primaryButtonClass, successClass } from '../components/FormField'

// Asks Supabase to send the link for a new password.
export default function ForgotPasswordPage() {
  const { t } = useT()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSent(false)
    setBusy(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setBusy(false)

    // Only two errors are shown, because both happen before Supabase looks up the account:
    // no connection (status 0) and too many requests from this address (over_request_rate_limit).
    // Everything else, also the limits on emails (over_email_send_rate_limit), comes back only for
    // accounts that exist, so showing it would reveal who has an account.
    if (error?.name === 'AuthRetryableFetchError' && !error.status) return setError(t('error.offline'))
    if (error?.code === 'over_request_rate_limit') return setError(t('forgot.tooMany'))
    setSent(true)
  }

  return (
    <AuthLayout>
      <div className="glass-card p-5 shadow-2xl sm:p-6">
        <AuthHeading title={t('forgot.title')} />
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <FormField label={t('common.email')} htmlFor="email" hint={t('forgot.hint')}>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <ErrorMessage>{error}</ErrorMessage>
          {sent && (
            <p role="status" className={successClass}>
              {t('forgot.sent')}
            </p>
          )}
          <button type="submit" disabled={busy} className={`${primaryButtonClass} w-full`}>
            {busy ? t('forgot.busy') : t('forgot.send')}
          </button>
        </form>
        <p className="mt-3 text-sm text-body">
          <Link to="/login" className="link">
            {t('common.backToLogin')}
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}

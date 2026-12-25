import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useT } from '../i18n'
import { supabase } from '../lib/supabase'
import { loadDepartments } from '../lib/areas'
import AreaSelect from '../components/AreaSelect'
import AuthHeading from '../components/AuthHeading'
import AuthLayout from '../components/AuthLayout'
import FormField, { ErrorMessage, inputClass, primaryButtonClass, successClass } from '../components/FormField'
import PasswordInput from '../components/PasswordInput'

// Only addresses of Würth Macedonia. This check is only for a clear message; the real protection is
// the trigger enforce_wurth_email_domain in the database, with the same rule.
const WURTH_EMAIL = /^[^@\s]+@wurth\.com\.mk$/

// The message for a failed sign-up. The technical text from Supabase is never shown: when the database
// refuses the address, it only says "Database error saving new user".
function signUpError(error, t) {
  if (error.name === 'AuthRetryableFetchError' && !error.status) return t('error.offline')
  if (error.status === 429) return t('forgot.tooMany')
  if (error.code === 'user_already_exists') return t('signup.alreadyRegistered')
  if (error.code === 'weak_password') return t('reset.weakPassword')
  return t('signup.failed')
}

export default function SignupPage() {
  const { t } = useT()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [areaId, setAreaId] = useState('')
  const [departments, setDepartments] = useState([])
  const [areaStatus, setAreaStatus] = useState('loading') // loading | ready | error
  const [emailError, setEmailError] = useState('')
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState('') // the address that must be confirmed; shows "Check your email"
  const [busy, setBusy] = useState(false)

  // Departments and areas are readable by signed-out visitors (RLS policies departments_select_all
  // and areas_select_all).
  useEffect(() => {
    loadDepartments().then(({ data, error }) => {
      if (error) {
        setAreaStatus('error')
      } else {
        setDepartments(data)
        setAreaStatus('ready')
      }
    })
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setEmailError('')

    const address = email.trim().toLowerCase()
    if (!WURTH_EMAIL.test(address)) return setEmailError(t('signup.wrongDomain'))
    if (!fullName.trim()) return setError(t('signup.nameMissing'))
    if (!areaId) return setError(t('signup.areaMissing'))
    if (password.length < 6) return setError(t('signup.passwordShort'))

    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email: address,
      password,
      options: {
        data: { full_name: fullName.trim(), area_id: areaId },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    })
    setBusy(false)

    if (error) return setError(signUpError(error, t))
    // With "Confirm email" off in Supabase the user is logged in at once. With it on there is no session.
    // An address that already has an account gets the same answer, only without identities: it is not
    // treated differently, so the page never reveals who has an account.
    if (data.session) return navigate('/my-use-cases', { replace: true })
    setSentTo(address)
  }

  if (sentTo) {
    return (
      <AuthLayout>
        <div className="glass-card p-5 shadow-2xl sm:p-6">
          <AuthHeading title={t('signup.checkEmail')} />
          <p role="status" className={`${successClass} mt-4 wrap-anywhere`}>
            {t('signup.checkEmailText', { email: sentTo })}
          </p>
          <p className="mt-3 text-sm text-body">
            <Link to="/login" className="link">
              {t('common.backToLogin')}
            </Link>
          </p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <div className="glass-card p-5 shadow-2xl sm:p-6">
        <AuthHeading title={t('signup.title')} />
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <FormField label={t('signup.fullName')} htmlFor="full_name">
            <input
              id="full_name"
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <FormField label={t('common.email')} htmlFor="email" error={emailError}>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? 'email-error' : undefined}
              className={inputClass}
            />
          </FormField>
          <FormField label={t('common.password')} htmlFor="password" hint={t('signup.passwordHint')}>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </FormField>
          <FormField label={t('signup.area')} htmlFor="area">
            <AreaSelect
              id="area"
              required
              departments={departments}
              placeholder={
                areaStatus === 'loading'
                  ? t('common.loadingAreas')
                  : areaStatus === 'error'
                    ? t('signup.areasFailed')
                    : t('signup.chooseArea')
              }
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              disabled={areaStatus !== 'ready'}
              className={inputClass}
            />
          </FormField>
          <ErrorMessage>
            {error || (areaStatus === 'error' ? t('signup.areasFailedHelp') : '')}
          </ErrorMessage>
          <button type="submit" disabled={busy || areaStatus !== 'ready'} className={`${primaryButtonClass} w-full`}>
            {busy ? t('signup.busy') : t('common.signUp')}
          </button>
        </form>
        <p className="mt-3 text-sm text-body">
          {t('signup.haveAccount')}{' '}
          <Link to="/login" className="link">
            {t('common.logIn')}
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}

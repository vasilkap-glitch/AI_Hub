import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useT } from '../i18n'
import { supabase } from '../lib/supabase'
import { loadDepartments } from '../lib/areas'
import AreaSelect from '../components/AreaSelect'
import AuthLayout from '../components/AuthLayout'
import FormField, { ErrorMessage, inputClass, primaryButtonClass } from '../components/FormField'
import PasswordInput from '../components/PasswordInput'

export default function SignupPage() {
  const { t } = useT()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [areaId, setAreaId] = useState('')
  const [departments, setDepartments] = useState([])
  const [areaStatus, setAreaStatus] = useState('loading') // loading | ready | error
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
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
    setInfo('')

    if (!fullName.trim()) return setError(t('signup.nameMissing'))
    if (!areaId) return setError(t('signup.areaMissing'))
    if (password.length < 6) return setError(t('signup.passwordShort'))

    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim(), area_id: areaId } },
    })
    setBusy(false)

    if (error) return setError(error.message)
    if (data.session) {
      navigate('/my-use-cases', { replace: true })
    } else {
      setInfo(t('signup.created'))
    }
  }

  return (
    <AuthLayout>
      <div className="rounded-2xl bg-white p-5 text-ink shadow-2xl ring-1 ring-gold/30 sm:p-6">
        <h1 className="font-display text-2xl font-bold">{t('signup.title')}</h1>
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
          <FormField label={t('common.email')} htmlFor="email">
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
          {info && (
            <p role="status" className="rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm text-ink">
              {info}
            </p>
          )}
          <button type="submit" disabled={busy || areaStatus !== 'ready'} className={primaryButtonClass}>
            {busy ? t('signup.busy') : t('common.signUp')}
          </button>
        </form>
        <p className="mt-3 text-sm text-muted">
          {t('signup.haveAccount')}{' '}
          <Link to="/login" className="font-semibold text-gold-text underline underline-offset-4 hover:text-ink">
            {t('common.logIn')}
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}

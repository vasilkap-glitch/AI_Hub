import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import AuthLayout from '../components/AuthLayout'
import FormField, { ErrorMessage, inputClass, primaryButtonClass } from '../components/FormField'

export default function SignupPage() {
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [departments, setDepartments] = useState([])
  const [deptStatus, setDeptStatus] = useState('loading') // loading | ready | error
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  // Departments are readable by signed-out visitors (RLS policy departments_select_all).
  useEffect(() => {
    supabase
      .from('departments')
      .select('id, name')
      .order('name')
      .then(({ data, error }) => {
        if (error) {
          setDeptStatus('error')
        } else {
          setDepartments(data)
          setDeptStatus('ready')
        }
      })
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setInfo('')

    if (!fullName.trim()) return setError('Please enter your full name.')
    if (!departmentId) return setError('Please choose your department.')
    if (password.length < 6) return setError('The password must have at least 6 characters.')

    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim(), department_id: departmentId } },
    })
    setBusy(false)

    if (error) return setError(error.message)
    if (data.session) {
      navigate('/my-use-cases', { replace: true })
    } else {
      setInfo('Account created. Check your email to confirm it, then log in.')
    }
  }

  return (
    <AuthLayout>
      <div className="rounded-2xl bg-white p-5 text-ink shadow-2xl ring-1 ring-gold/30 sm:p-6">
        <h1 className="font-display text-2xl font-bold">Create an account</h1>
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <FormField label="Full name" htmlFor="full_name">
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
          <FormField label="Email" htmlFor="email">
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
          <FormField label="Password" htmlFor="password" hint="At least 6 characters.">
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <FormField label="Department" htmlFor="department">
            <select
              id="department"
              required
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              disabled={deptStatus !== 'ready'}
              className={inputClass}
            >
              <option value="">
                {deptStatus === 'loading'
                  ? 'Loading departments…'
                  : deptStatus === 'error'
                    ? 'Could not load departments'
                    : 'Choose your department'}
              </option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </FormField>
          <ErrorMessage>
            {error || (deptStatus === 'error' ? 'Departments could not be loaded. Refresh the page.' : '')}
          </ErrorMessage>
          {info && (
            <p role="status" className="rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm text-ink">
              {info}
            </p>
          )}
          <button type="submit" disabled={busy || deptStatus !== 'ready'} className={primaryButtonClass}>
            {busy ? 'Creating account…' : 'Sign up'}
          </button>
        </form>
        <p className="mt-3 text-sm text-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-gold-text underline underline-offset-4 hover:text-ink">
            Log in
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}

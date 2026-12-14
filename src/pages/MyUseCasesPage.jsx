import { useAuth } from '../lib/auth'

// Placeholder until feature/use-case-form: shows who is logged in.
export default function MyUseCasesPage() {
  const { user, profile } = useAuth()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">My use cases</h1>
        <p className="mt-1 text-muted">Your AI use cases will appear here.</p>
      </div>

      <section className="rounded-2xl border-t-4 border-gold bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6">
        {profile ? (
          <dl className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-gold-text">Name</dt>
              <dd className="mt-1 font-display text-xl font-semibold text-ink">{profile.full_name}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-gold-text">Role</dt>
              <dd className="mt-1">
                <span className="inline-block rounded-full bg-ink px-3 py-1 text-sm font-semibold capitalize text-gold-bright">
                  {profile.role}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-gold-text">Department</dt>
              <dd className="mt-1 text-ink">{profile.departments?.name ?? 'Not set'}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-muted">
            Loading your profile… If this stays, your profile was not found for {user?.email}.
          </p>
        )}
      </section>
    </div>
  )
}

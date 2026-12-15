import { formatHours } from '../../lib/useCases'
import { totalHoursInUse } from '../../lib/dashboard'

// Card 1: total hours saved per week, only use cases with status "In use".
export default function TotalHoursCard({ useCases, loading }) {
  return (
    <section
      aria-labelledby="card-total-hours"
      className="rounded-2xl border-t-4 border-gold bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5"
    >
      <h2 id="card-total-hours" className="font-display text-lg font-bold text-ink">
        Total hours saved per week
      </h2>
      <p className="text-sm text-muted">Hours saved per week · status In use</p>
      <div className="mt-4">
        {loading ? (
          <p className="text-muted">Loading…</p>
        ) : useCases.length === 0 ? (
          <p className="text-muted">No use cases yet</p>
        ) : (
          <p className="font-display text-4xl font-bold text-ink">{formatHours(totalHoursInUse(useCases))}</p>
        )}
      </div>
    </section>
  )
}

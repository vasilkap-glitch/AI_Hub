import { useT } from '../../i18n'
import { formatHours } from '../../lib/useCases'
import { IN_USE, statusLabel } from '../../lib/statuses'
import { totalHoursInUse } from '../../lib/dashboard'

// Card 1: total hours saved per week, only use cases with status "In use".
export default function TotalHoursCard({ useCases, loading }) {
  const { t } = useT()
  return (
    <section
      aria-labelledby="card-total-hours"
      className="rounded-2xl border-t-4 border-gold bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5"
    >
      <h2 id="card-total-hours" className="font-display text-lg font-bold text-ink">
        {t('dashboard.totalHours')}
      </h2>
      <p className="text-sm text-muted">{t('dashboard.totalHoursHint', { status: statusLabel(IN_USE, t) })}</p>
      <div className="mt-4">
        {loading ? (
          <p className="text-muted">{t('common.loading')}</p>
        ) : useCases.length === 0 ? (
          <p className="text-muted">{t('common.noUseCases')}</p>
        ) : (
          <p className="font-display text-4xl font-bold text-ink">{formatHours(totalHoursInUse(useCases), t)}</p>
        )}
      </div>
    </section>
  )
}

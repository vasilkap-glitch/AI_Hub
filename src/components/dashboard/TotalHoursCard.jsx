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
      className="card p-4 sm:p-5"
    >
      <h2 id="card-total-hours" className="font-display text-lg font-bold text-heading">
        {t('dashboard.totalHours')}
      </h2>
      <p className="text-sm text-body">{t('dashboard.totalHoursHint', { status: statusLabel(IN_USE, t) })}</p>
      <div className="mt-4">
        {loading ? (
          <p className="text-body">{t('common.loading')}</p>
        ) : useCases.length === 0 ? (
          <p className="text-body">{t('common.noUseCases')}</p>
        ) : (
          <p className="font-display text-4xl font-bold text-heading">{formatHours(totalHoursInUse(useCases), t)}</p>
        )}
      </div>
    </section>
  )
}

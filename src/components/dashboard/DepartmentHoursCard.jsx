import { useT } from '../../i18n'
import { formatHours } from '../../lib/useCases'
import { IN_USE, statusLabel } from '../../lib/statuses'
import { hoursByDepartment, totalHoursInUse } from '../../lib/dashboard'

// Grid rows instead of a wide table, so it never scrolls sideways on a phone.
const rowClass = 'grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-start gap-x-3 sm:grid-cols-[minmax(0,1fr)_6rem_6rem]'
const headClass = 'text-xs font-semibold uppercase tracking-wider text-gold-text'

// Card 3: hours saved per week by department. Every department shows, also with 0 h.
export default function DepartmentHoursCard({ useCases, departments, loading }) {
  const { t } = useT()
  const rows = hoursByDepartment(useCases, departments, t('dashboard.unknownDepartment'))
  const max = Math.max(0, ...rows.map((r) => r.inUse))
  const totalInUse = totalHoursInUse(useCases)
  const totalAll = Math.round(rows.reduce((sum, r) => sum + r.all, 0) * 100) / 100

  return (
    <section
      aria-labelledby="card-department-hours"
      className="rounded-2xl border-t-4 border-gold bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5"
    >
      <h2 id="card-department-hours" className="font-display text-lg font-bold text-ink">
        {t('dashboard.byDepartment')}
      </h2>
      <p className="text-sm text-muted">{t('dashboard.byDepartmentHint', { status: statusLabel(IN_USE, t) })}</p>
      <div className="mt-4">
        {loading ? (
          <p className="text-muted">{t('common.loading')}</p>
        ) : useCases.length === 0 ? (
          <p className="text-muted">{t('common.noUseCases')}</p>
        ) : (
          <div role="table" aria-labelledby="card-department-hours" className="text-sm">
            <div role="row" className={`${rowClass} border-b border-black/10 pb-2`}>
              <span role="columnheader" className={headClass}>{t('common.department')}</span>
              <span role="columnheader" className={`${headClass} text-right`}>{statusLabel(IN_USE, t)}</span>
              <span role="columnheader" className={`${headClass} text-right`}>{t('dashboard.allStatuses')}</span>
            </div>
            {rows.map((row) => (
              <div key={row.label} role="row" className={`${rowClass} border-b border-black/5 py-2`}>
                <span role="cell" className="min-w-0">
                  <span className="block break-words text-ink">{row.label}</span>
                  {/* Decoration only: the "In use" hours are written in the next column. */}
                  <span aria-hidden="true" className="mt-1 block h-1.5 rounded-full bg-paper">
                    <span
                      className="block h-full rounded-full bg-gold"
                      style={{ width: `${max > 0 ? (row.inUse / max) * 100 : 0}%` }}
                    />
                  </span>
                </span>
                <span role="cell" className="text-right font-display font-semibold text-ink">
                  {formatHours(row.inUse, t)}
                </span>
                <span role="cell" className="text-right text-muted">
                  {formatHours(row.all, t)}
                </span>
              </div>
            ))}
            <div role="row" className={`${rowClass} pt-2`}>
              <span role="rowheader" className="font-semibold text-ink">{t('dashboard.total')}</span>
              <span role="cell" className="text-right font-display font-bold text-ink">
                {formatHours(totalInUse, t)}
              </span>
              <span role="cell" className="text-right font-semibold text-ink">
                {formatHours(totalAll, t)}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

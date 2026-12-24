import { useT } from '../../i18n'
import StatusBadge from '../StatusBadge'
import { countByStatus } from '../../lib/dashboard'
import { IN_USE, REJECTED } from '../../lib/statuses'

const barClass = {
  [IN_USE]: 'bg-brand-bright',
  [REJECTED]: 'border border-delete-line bg-rejected-bar',
}

// Card 2: number of use cases per status. Every status shows, also with 0.
export default function StatusCountCard({ useCases, loading }) {
  const { t } = useT()
  const rows = countByStatus(useCases)
  const max = Math.max(0, ...rows.map((r) => r.value))

  return (
    <section
      aria-labelledby="card-status-count"
      className="card-gray p-4 sm:p-5"
    >
      <h2 id="card-status-count" className="font-display text-lg font-bold text-heading">
        {t('dashboard.perStatus')}
      </h2>
      <p className="text-sm text-body">{t('dashboard.countHint')}</p>
      <div className="mt-4">
        {loading ? (
          <p className="text-body">{t('common.loading')}</p>
        ) : useCases.length === 0 ? (
          <p className="text-body">{t('common.noUseCases')}</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((row) => (
              <li key={row.label} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-2">
                <span className="min-w-0">
                  <StatusBadge status={row.label} />
                </span>
                {/* Decoration only: the number is written next to it. */}
                <div aria-hidden="true" className="h-2 rounded-full bg-white/10">
                  {row.value > 0 && (
                    <div
                      className={`h-full rounded-full ${barClass[row.label] ?? 'bg-bar'}`}
                      style={{ width: `${(row.value / max) * 100}%` }}
                    />
                  )}
                </div>
                <span className="text-right font-display font-semibold text-heading">{row.value}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

import { useT } from '../../i18n'
import StatusBadge from '../StatusBadge'
import { countByStatus } from '../../lib/dashboard'

// Card 2: number of use cases per status. Every status shows, also with 0.
export default function StatusCountCard({ useCases, loading }) {
  const { t } = useT()
  const rows = countByStatus(useCases)
  const max = Math.max(0, ...rows.map((r) => r.value))

  return (
    <section
      aria-labelledby="card-status-count"
      className="rounded-2xl border-t-4 border-gold bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5"
    >
      <h2 id="card-status-count" className="font-display text-lg font-bold text-ink">
        {t('dashboard.perStatus')}
      </h2>
      <p className="text-sm text-muted">{t('dashboard.countHint')}</p>
      <div className="mt-4">
        {loading ? (
          <p className="text-muted">{t('common.loading')}</p>
        ) : useCases.length === 0 ? (
          <p className="text-muted">{t('common.noUseCases')}</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((row) => (
              <li key={row.label} className="grid grid-cols-[minmax(0,9.5rem)_1fr_auto] items-center gap-2">
                <span className="min-w-0">
                  <StatusBadge status={row.label} />
                </span>
                {/* Decoration only: the number is written next to it. */}
                <div aria-hidden="true" className="h-2 rounded-full bg-paper">
                  <div
                    className="h-full rounded-full bg-gold"
                    style={{ width: `${max > 0 ? (row.value / max) * 100 : 0}%` }}
                  />
                </div>
                <span className="text-right font-display font-semibold text-ink">{row.value}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

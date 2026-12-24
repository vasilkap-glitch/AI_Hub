import { useT } from '../../i18n'
import { countByTool } from '../../lib/dashboard'
import { toolLabel } from '../../lib/useCases'

// Card 4: most used AI tools, all statuses, most used first. Every tool shows, also with 0.
export default function ToolsCard({ useCases, loading }) {
  const { t } = useT()
  const rows = countByTool(useCases)
  const max = Math.max(0, ...rows.map((r) => r.value))

  return (
    <section
      aria-labelledby="card-tools"
      className="rounded-2xl border-t-4 border-gold bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5"
    >
      <h2 id="card-tools" className="font-display text-lg font-bold text-ink">
        {t('dashboard.tools')}
      </h2>
      <p className="text-sm text-muted">{t('dashboard.countHint')}</p>
      <div className="mt-4">
        {loading ? (
          <p className="text-muted">{t('common.loading')}</p>
        ) : useCases.length === 0 ? (
          <p className="text-muted">{t('common.noUseCases')}</p>
        ) : (
          <ol className="space-y-3">
            {rows.map((row) => (
              <li key={row.label} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-2">
                <span className="min-w-0 break-words text-sm font-medium text-ink">{toolLabel(row.label, t)}</span>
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
          </ol>
        )}
      </div>
    </section>
  )
}

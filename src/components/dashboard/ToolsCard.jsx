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
      className="card-gray p-4 sm:p-5"
    >
      <h2 id="card-tools" className="font-display text-lg font-bold text-heading">
        {t('dashboard.tools')}
      </h2>
      <p className="text-sm text-body">{t('dashboard.countHint')}</p>
      <div className="mt-4">
        {loading ? (
          <p className="text-body">{t('common.loading')}</p>
        ) : useCases.length === 0 ? (
          <p className="text-body">{t('common.noUseCases')}</p>
        ) : (
          <ol className="space-y-3">
            {rows.map((row) => (
              <li key={row.label} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-2">
                <span className="min-w-0 break-words text-sm font-medium text-heading">{toolLabel(row.label, t)}</span>
                {/* Decoration only: the number is written next to it. */}
                <div aria-hidden="true" className="h-2 rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-bar"
                    style={{ width: `${max > 0 ? (row.value / max) * 100 : 0}%` }}
                  />
                </div>
                <span className="text-right font-display font-semibold text-heading">{row.value}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}

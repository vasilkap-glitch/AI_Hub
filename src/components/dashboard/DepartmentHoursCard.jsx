import { useT } from '../../i18n'
import { formatHours } from '../../lib/useCases'
import { IN_USE, statusLabel } from '../../lib/statuses'
import { hoursByDepartment, totalHoursInUse } from '../../lib/dashboard'

const cellClass = 'px-1.5 py-2 lg:px-2'
const hoursClass = `${cellClass} text-right whitespace-nowrap`

// The small square in the header has the color of the bar it explains.
function HoursHeader({ squareClass, children }) {
  return (
    <span className="inline-flex items-center justify-end gap-1.5">
      <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-[2px] ${squareClass}`} />
      {children}
    </span>
  )
}

// Card 3: hours per week by department. Every department shows, also with 0 h.
export default function DepartmentHoursCard({ useCases, departments, loading }) {
  const { t } = useT()
  const rows = hoursByDepartment(useCases, departments, t('dashboard.unknownDepartment'))
  const max = Math.max(0, ...rows.map((r) => r.all))
  const width = (hours) => ({ width: `${max > 0 ? (hours / max) * 100 : 0}%` })
  const totalInUse = totalHoursInUse(useCases)
  const totalAll = Math.round(rows.reduce((sum, r) => sum + r.all, 0) * 100) / 100

  return (
    <section
      aria-labelledby="card-department-hours"
      className="card p-4 sm:p-5"
    >
      <h2 id="card-department-hours" className="font-display text-lg font-bold text-heading">
        {t('dashboard.byDepartment')}
      </h2>
      <p className="text-sm text-body">{t('dashboard.byDepartmentHint', { status: statusLabel(IN_USE, t) })}</p>
      <div className="mt-4">
        {loading ? (
          <p className="text-body">{t('common.loading')}</p>
        ) : useCases.length === 0 ? (
          <p className="text-body">{t('common.noUseCases')}</p>
        ) : (
          // table-fixed with narrow hour columns: it fits on a phone without scrolling sideways.
          <table aria-labelledby="card-department-hours" className="w-full table-fixed text-left text-sm">
            <thead className="border-t-2 border-brand bg-thead text-xs text-body">
              <tr>
                <th scope="col" className={`${cellClass} w-[32%] font-semibold`}>{t('common.department')}</th>
                <th scope="col" className={cellClass}>
                  <span className="sr-only">{t('dashboard.barColumn')}</span>
                </th>
                <th scope="col" className={`${cellClass} w-17 text-right font-semibold lg:w-24`}>
                  <HoursHeader squareClass="bg-brand-bright">{statusLabel(IN_USE, t)}</HoursHeader>
                </th>
                <th scope="col" className={`${cellClass} w-24 text-right font-semibold lg:w-28`}>
                  <HoursHeader squareClass="bg-bar">{t('dashboard.allStatuses')}</HoursHeader>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-b border-line">
                  <th scope="row" className={`${cellClass} font-normal break-words text-heading`}>{row.label}</th>
                  <td className={cellClass}>
                    {/* Decoration only: gray = all statuses, red = the part in use. The hours are in the next columns. */}
                    <div aria-hidden="true" className="relative h-2 overflow-hidden rounded-full bg-white/10">
                      <div className="absolute inset-y-0 left-0 rounded-full bg-bar" style={width(row.all)} />
                      <div className="absolute inset-y-0 left-0 rounded-full bg-brand-bright" style={width(row.inUse)} />
                    </div>
                  </td>
                  <td className={`${hoursClass} font-display font-semibold text-heading`}>{formatHours(row.inUse, t)}</td>
                  <td className={`${hoursClass} font-display text-heading`}>{formatHours(row.all, t)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-bar font-bold text-heading">
                <th scope="row" colSpan={2} className={cellClass}>{t('dashboard.total')}</th>
                <td className={`${hoursClass} font-display`}>{formatHours(totalInUse, t)}</td>
                <td className={`${hoursClass} font-display`}>{formatHours(totalAll, t)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </section>
  )
}

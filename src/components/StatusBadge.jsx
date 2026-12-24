import { useT } from '../i18n'
import { FIRST_STATUS, STATUS_STYLES, statusLabel } from '../lib/statuses'
import { STATUS_ICONS } from './icons'

// Pill for a use case status: always an icon and the text, never color only. All pairs meet WCAG AA (4.5:1).
// The colors and the icon come from STATUS_STYLES.
export default function StatusBadge({ status }) {
  const { t } = useT()
  const { badge, icon } = STATUS_STYLES[status] ?? STATUS_STYLES[FIRST_STATUS]
  const Icon = STATUS_ICONS[icon]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-[11px] py-[3px] text-[13px] leading-[1.4] font-semibold ${badge}`}
    >
      <Icon className="h-4 w-4" />
      {statusLabel(status, t)}
    </span>
  )
}

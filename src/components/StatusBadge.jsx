import { useT } from '../i18n'
import { IN_USE, REJECTED, statusLabel } from '../lib/statuses'
import { CheckIcon, ClockIcon, WarningIcon } from './icons'

// Pill for a use case status: always an icon and the text, never color only. All pairs meet WCAG AA (4.5:1).
const special = {
  [IN_USE]: { Icon: CheckIcon, className: 'border-ok-line bg-ok text-ok-text' },
  [REJECTED]: { Icon: WarningIcon, className: 'border-brand bg-bad text-bad-text' },
}
const neutral = { Icon: ClockIcon, className: 'border-bar bg-neutral-badge text-heading' }

export default function StatusBadge({ status }) {
  const { t } = useT()
  const { Icon, className } = special[status] ?? neutral
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${className}`}
    >
      <Icon className="h-3 w-3" />
      {statusLabel(status, t)}
    </span>
  )
}

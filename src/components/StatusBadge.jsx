import { useT } from '../i18n'
import { statusLabel } from '../lib/statuses'

// Coloured pill for a use case status. All pairs meet WCAG AA (4.5:1).
const styles = {
  Idea: 'bg-paper text-ink ring-1 ring-black/15',
  'Manager approved': 'bg-sky-100 text-sky-900',
  'Committee approved': 'bg-indigo-100 text-indigo-900',
  'In development': 'bg-violet-100 text-violet-900',
  Testing: 'bg-amber-100 text-amber-900',
  'In use': 'bg-green-100 text-green-900',
  Rejected: 'bg-red-50 text-danger ring-1 ring-danger/20',
}

export default function StatusBadge({ status }) {
  const { t } = useT()
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        styles[status] ?? styles.Idea
      }`}
    >
      {statusLabel(status, t)}
    </span>
  )
}

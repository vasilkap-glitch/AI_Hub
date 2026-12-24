// Small inline icons. Decoration only: the text next to an icon always says the same thing.
function Icon({ className = 'h-3.5 w-3.5', strokeWidth = 2.5, children }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export function CheckIcon(props) {
  return (
    <Icon {...props}>
      <path d="m4 12.5 5.5 5.5L20 7" />
    </Icon>
  )
}

export function WarningIcon(props) {
  return (
    <Icon {...props}>
      <path d="M12 3 2 21h20L12 3Z" />
      <path d="M12 10v4.5" />
      <path d="M12 17.8v.1" />
    </Icon>
  )
}

// The icons below have more detail, so their lines are a little thinner.
export function BulbIcon(props) {
  return (
    <Icon strokeWidth={2} {...props}>
      <path d="M8.5 16.5c0-1.6-3-3.2-3-7a6.5 6.5 0 0 1 13 0c0 3.8-3 5.4-3 7Z" />
      <path d="M9.5 21.5h5" />
    </Icon>
  )
}

export function UserCheckIcon(props) {
  return (
    <Icon strokeWidth={2} {...props}>
      <circle cx="9" cy="7.5" r="4" />
      <path d="M2 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5" />
      <path d="m16.5 10.5 2 2 4-4.5" />
    </Icon>
  )
}

export function UsersIcon(props) {
  return (
    <Icon strokeWidth={2} {...props}>
      <circle cx="8.5" cy="7.5" r="4" />
      <path d="M1.5 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5" />
      <path d="M15.5 3.8a4 4 0 0 1 0 7.4" />
      <path d="M18 15c2.8.8 4.5 3 4.5 6" />
    </Icon>
  )
}

// A wrench and a screwdriver, crossed
export function ToolsIcon(props) {
  return (
    <Icon strokeWidth={2} {...props}>
      <path d="M20.8 6.2a4.8 4.8 0 0 1-6.4 5.6L6 20.2a1.6 1.6 0 0 1-2.2-2.2l8.4-8.4a4.8 4.8 0 0 1 5.6-6.4L15 6l3 3Z" />
      <path d="m3 3 2.8.8 4 4M3 3l.8 2.8 4 4" />
      <path d="m15.5 15.5 5 5" strokeWidth={3.5} />
    </Icon>
  )
}

export function FlaskIcon(props) {
  return (
    <Icon strokeWidth={2} {...props}>
      <path d="M8.5 2.5h7" />
      <path d="M10 2.5v6.5L4 19a1.7 1.7 0 0 0 1.5 2.5h13A1.7 1.7 0 0 0 20 19L14 9V2.5" />
      <path d="M7 15h10" />
    </Icon>
  )
}

export function TrashIcon(props) {
  return (
    <Icon {...props}>
      <path d="M3 6h18" />
      <path d="M8 6V3h8v3" />
      <path d="M5.5 6 7 21h10l1.5-15" />
      <path d="M10 10.5v6M14 10.5v6" />
    </Icon>
  )
}

// The icon names used in STATUS_STYLES (src/lib/statuses.js)
export const STATUS_ICONS = {
  bulb: BulbIcon,
  userCheck: UserCheckIcon,
  users: UsersIcon,
  tools: ToolsIcon,
  flask: FlaskIcon,
  check: CheckIcon,
  warning: WarningIcon,
}

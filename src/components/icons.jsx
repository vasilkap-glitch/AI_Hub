// Small inline icons. Decoration only: the text next to an icon always says the same thing.
function Icon({ className = 'h-3.5 w-3.5', children }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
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

export function ClockIcon(props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6.5V12l3.5 2.5" />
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

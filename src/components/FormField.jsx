// Label + input/select, full width, one column. Used by every form.
export const inputClass =
  'mt-1 block w-full rounded-lg border border-black/20 bg-white px-3 py-2 text-base text-ink placeholder:text-muted/70 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/40 disabled:bg-paper'

export default function FormField({ label, htmlFor, hint, error, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && (
        <p id={`${htmlFor}-error`} className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

export function ErrorMessage({ children }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
      {children}
    </p>
  )
}

export const primaryButtonClass =
  'inline-flex w-full items-center justify-center rounded-lg bg-ink px-4 py-2.5 font-semibold text-gold-bright transition hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-60'

export const secondaryButtonClass =
  'inline-flex items-center justify-center rounded-lg border border-black/20 bg-white px-4 py-2.5 font-semibold text-ink transition hover:bg-paper disabled:cursor-not-allowed disabled:opacity-60'

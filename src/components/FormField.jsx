// Label + input/select, full width, one column. Used by every form.
// The looks of fields and buttons are in index.css (.field, .btn, .btn-primary, ...).
export const inputClass = 'field mt-1'

export default function FormField({ label, htmlFor, hint, error, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-heading">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-body">{hint}</p>}
      {error && (
        <p id={`${htmlFor}-error`} className="mt-1 text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  )
}

export function ErrorMessage({ children }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-lg border border-brand bg-bad px-3 py-2 text-sm text-bad-text">
      {children}
    </p>
  )
}

// Green box for a message that something worked.
export const successClass = 'rounded-lg border border-ok-line bg-ok px-3 py-2 text-sm text-ok-text'

export const primaryButtonClass = 'btn btn-primary'

export const secondaryButtonClass = 'btn btn-secondary'

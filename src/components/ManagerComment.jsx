// Read-only manager comment: gold left border, small uppercase label, the text with its line breaks.
// Renders nothing when there is no comment. Used in the "My use cases" list and in the edit form.
export default function ManagerComment({ text, className = 'mt-2' }) {
  if (!text) return null
  return (
    <div className={`${className} rounded-lg border-l-4 border-gold bg-paper px-3 py-2`}>
      <p className="text-xs font-semibold uppercase tracking-wider text-gold-text">Manager comment</p>
      <p className="mt-0.5 whitespace-pre-line break-words text-sm text-ink">{text}</p>
    </div>
  )
}

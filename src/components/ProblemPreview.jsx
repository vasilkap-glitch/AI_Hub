import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useT } from '../i18n'

// Short preview of the Problem text with a "Show more" / "Show less" toggle.
// variant "table": one line; variant "card": at most two lines.
// The button appears only when the preview is really cut off; this is re-checked
// whenever the element or the window changes size.
const collapsedClass = {
  table: 'truncate text-xs',
  card: 'line-clamp-2 wrap-anywhere text-sm',
}

export default function ProblemPreview({ text, variant = 'table' }) {
  const { t } = useT()
  const [expanded, setExpanded] = useState(false)
  const [truncated, setTruncated] = useState(false)
  const ref = useRef(null)
  const id = useId()

  const measure = useCallback(() => {
    const el = ref.current
    if (!el || expanded) return
    setTruncated(el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
  }, [expanded])

  useLayoutEffect(() => {
    measure()
  }, [measure, text])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [measure])

  const sizeClass = variant === 'card' ? 'text-sm' : 'text-xs'

  return (
    <div className={variant === 'card' ? 'mt-1' : 'mt-0.5'}>
      <p
        ref={ref}
        id={id}
        className={`text-muted ${
          expanded ? `whitespace-pre-line wrap-anywhere ${sizeClass}` : collapsedClass[variant]
        }`}
      >
        {text}
      </p>
      {(truncated || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-controls={id}
          className="mt-0.5 rounded text-xs font-semibold text-gold-text underline underline-offset-2 hover:text-ink"
        >
          {expanded ? t('preview.showLess') : t('preview.showMore')}
        </button>
      )}
    </div>
  )
}

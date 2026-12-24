import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { inputClass } from './FormField'

// Password field with an eye button that shows / hides the text.
// - Hidden by default.
// - The button is type="button", so it never submits the form.
// - Right before the form is submitted the field switches back to type="password",
//   so browser password managers still recognise it and offer to save it.
// All other props (id, autoComplete, readOnly, onFocus, value, ...) go to the <input>.
export default function PasswordInput({ ref, className = '', ...props }) {
  const { t } = useT()
  const [visible, setVisible] = useState(false)
  const inputRef = useRef(null)

  function setRefs(el) {
    inputRef.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) ref.current = el
  }

  useEffect(() => {
    const form = inputRef.current?.form
    if (!form) return
    function hideOnSubmit() {
      if (inputRef.current) inputRef.current.type = 'password'
      setVisible(false)
    }
    form.addEventListener('submit', hideOnSubmit, true)
    return () => form.removeEventListener('submit', hideOnSubmit, true)
  }, [])

  return (
    // flow-root keeps the input's mt-1 inside this box, so top-1 lines the button up with the field
    <div className="relative flow-root">
      <input
        ref={setRefs}
        type={visible ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={`${inputClass} pr-12 ${className}`}
        {...props}
      />
      {/* top-1 matches the input's mt-1, so the button sits exactly on the field */}
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? t('password.hide') : t('password.show')}
        aria-controls={props.id}
        className="absolute top-1 right-0 bottom-0 flex w-11 items-center justify-center rounded-r-lg text-body transition hover:text-heading focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  )
}

function EyeIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.6 3.6" />
      <path d="M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <path d="m2 2 20 20" />
    </svg>
  )
}

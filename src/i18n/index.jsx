import { Fragment, createContext, createElement, isValidElement, useContext, useMemo, useState } from 'react'
import en from './en'
import mk from './mk'

const TEXTS = { en, mk }

const LanguageContext = createContext(null)

// The text of a key. An empty or missing text falls back to English; an unknown key shows the key itself.
// params fills the {placeholders}. A value may also be a React element (for example a bold number);
// the result is then a React fragment instead of a string.
function translate(language, key, params) {
  const text = TEXTS[language]?.[key] || en[key] || key
  if (!params) return text
  // split() with a group: even positions are text, odd positions are placeholder names
  const parts = text.split(/\{(\w+)\}/).map((part, i) => (i % 2 === 0 ? part : (params[part] ?? `{${part}}`)))
  return parts.some(isValidElement) ? createElement(Fragment, null, ...parts) : parts.join('')
}

// Keeps the current language. Only English is used for now; setLanguage is for a later phase.
export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState('en')
  // t stays the same function until the language changes, so it is safe in effect dependencies.
  const value = useMemo(
    () => ({ language, setLanguage, t: (key, params) => translate(language, key, params) }),
    [language],
  )
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

// const { t, language } = useT()
export function useT() {
  return useContext(LanguageContext)
}

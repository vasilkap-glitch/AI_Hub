import { useT } from '../i18n'

// Top of the login and sign-up card: the official Würth mark (never redraw or recolor it),
// the title of the page and the company.
export default function AuthHeading({ title }) {
  const { t } = useT()
  return (
    <div className="flex flex-col items-center text-center">
      <img src="/wurth-mark.png" alt={t('auth.markAlt')} width="476" height="520" className="h-auto w-14" />
      <h1 className="mt-3 font-display text-2xl font-bold text-heading">{title}</h1>
      <p className="mt-0.5 text-sm text-body">{t('auth.company')}</p>
    </div>
  )
}

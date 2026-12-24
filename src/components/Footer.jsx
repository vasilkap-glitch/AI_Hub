import { useT } from '../i18n'

// The same dark footer on every page; the layout adds the background and the border.
export default function Footer({ className = '' }) {
  const { t } = useT()
  return (
    <footer className={`px-4 py-4 text-sm text-body ${className}`}>
      <p className="mx-auto max-w-6xl text-center sm:text-left">{t('footer.copyright')}</p>
    </footer>
  )
}

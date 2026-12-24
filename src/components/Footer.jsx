import { GITHUB_URL } from '../config'
import { useT } from '../i18n'

// The same dark footer on every page; the layout adds the background and the border.
export default function Footer({ className = '' }) {
  const { t } = useT()
  return (
    <footer className={`px-4 py-4 text-sm text-body ${className}`}>
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-1 text-center sm:flex-row sm:justify-start sm:gap-6 sm:text-left">
        <p>
          {t('footer.copyright', { year: new Date().getFullYear() })} <span className="text-heading">{t('brand.trademark')}</span>
        </p>
        <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="link">
          {t('footer.github')}
        </a>
      </div>
    </footer>
  )
}

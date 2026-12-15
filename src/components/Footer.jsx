import { GITHUB_URL } from '../config'

// dark = login / sign-up, light = inner pages
export default function Footer({ variant = 'light', className = '' }) {
  const dark = variant === 'dark'
  return (
    <footer
      className={`px-4 py-4 text-sm ${
        dark ? 'text-muted-dark' : 'border-t border-black/10 bg-white text-muted'
      } ${className}`}
    >
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-1 text-center sm:flex-row sm:justify-start sm:gap-6 sm:text-left">
        <p>
          © {new Date().getFullYear()} <span className={dark ? 'text-paper' : 'text-ink'}>Trans·Ability™</span>
        </p>
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noreferrer"
          className={`font-medium underline underline-offset-4 ${
            dark ? 'text-gold-bright hover:text-gold' : 'text-gold-text hover:text-ink'
          }`}
        >
          GitHub repository
        </a>
      </div>
    </footer>
  )
}

import { useT } from '../i18n'

export default function FullPageLoader() {
  const { t } = useT()
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink" role="status" aria-live="polite">
      <span className="text-sm text-muted-dark">{t('common.loading')}</span>
    </div>
  )
}

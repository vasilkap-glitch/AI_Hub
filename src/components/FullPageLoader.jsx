import { useT } from '../i18n'

export default function FullPageLoader() {
  const { t } = useT()
  return (
    <div className="flex min-h-screen items-center justify-center" role="status" aria-live="polite">
      <span className="text-sm text-body">{t('common.loading')}</span>
    </div>
  )
}

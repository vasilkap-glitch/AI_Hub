import { useT } from '../i18n'

// The name of the app with a small red square in front of it. The app has no logo.
export default function AppBrand() {
  const { t } = useT()
  return (
    <span className="inline-flex items-center gap-2 text-sm font-medium text-heading">
      <span aria-hidden="true" className="app-mark" />
      {t('app.name')}
    </span>
  )
}

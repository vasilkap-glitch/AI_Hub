export default function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink" role="status" aria-live="polite">
      <span className="text-sm text-muted-dark">Loading…</span>
    </div>
  )
}

// Thin radar rings with one red sector that turns slowly. It lies behind the login / sign-up card.
// The sweep stops for users who prefer reduced motion (see index.css).
export default function Radar({ className = '' }) {
  return (
    <div className={`radar ${className}`} aria-hidden="true">
      <svg viewBox="0 0 200 200" className="h-full w-full" fill="none" strokeWidth="1">
        <g className="stroke-ring-1">
          <circle cx="100" cy="100" r="99" vectorEffect="non-scaling-stroke" />
          <circle cx="100" cy="100" r="54" vectorEffect="non-scaling-stroke" />
        </g>
        <g className="stroke-ring-2">
          <circle cx="100" cy="100" r="77" vectorEffect="non-scaling-stroke" />
          <circle cx="100" cy="100" r="31" vectorEffect="non-scaling-stroke" />
          <path d="M1 100h198M100 1v198" vectorEffect="non-scaling-stroke" />
        </g>
        {/* A 50° sector; the sweep line is its leading edge. */}
        <g className="radar-sweep">
          <path d="M100 100 24.16 36.36A99 99 0 0 1 100 1Z" className="fill-brand" fillOpacity="0.16" />
          <path d="M100 100V1" className="stroke-brand" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
    </div>
  )
}

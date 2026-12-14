// Thin gold radar rings with a slow sweep and the logo in the centre.
// The sweep stops for users who prefer reduced motion (see index.css).
export default function Radar({ className = '' }) {
  return (
    <div className={`radar ${className}`} aria-hidden="true">
      <div className="radar-glow" />
      <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full">
        <g fill="none" stroke="#D4AF37">
          <circle cx="100" cy="100" r="98" strokeOpacity="0.22" strokeWidth="0.6" />
          <circle cx="100" cy="100" r="76" strokeOpacity="0.30" strokeWidth="0.6" />
          <circle cx="100" cy="100" r="54" strokeOpacity="0.40" strokeWidth="0.6" />
          <line x1="2" y1="100" x2="198" y2="100" strokeOpacity="0.12" strokeWidth="0.5" />
          <line x1="100" y1="2" x2="100" y2="198" strokeOpacity="0.12" strokeWidth="0.5" />
        </g>
        <g fill="#D4AF37">
          <circle cx="152" cy="62" r="1.6" fillOpacity="0.8" />
          <circle cx="44" cy="132" r="1.3" fillOpacity="0.6" />
          <circle cx="138" cy="160" r="1.1" fillOpacity="0.5" />
        </g>
      </svg>
      <div className="radar-sweep" />
      <img
        src="/transability_icon.svg"
        alt=""
        className="absolute left-1/2 top-1/2 h-[46%] w-[46%] -translate-x-1/2 -translate-y-1/2 rounded-[22%] shadow-[0_0_40px_rgba(212,175,55,0.35)] ring-1 ring-gold/40"
      />
    </div>
  )
}

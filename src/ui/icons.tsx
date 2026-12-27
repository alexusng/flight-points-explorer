const PLANE = 'M44 10c3 0 5 4 5 9v17l30 18v8L49 53v18l9 7v6l-14-4-14 4v-6l9-7V53L9 62v-8l30-18V19c0-5 2-9 5-9z'

/** The same drawing as the app icon. It points up; turn it with a class. */
export const Plane = ({ className }: { className: string }) => (
  <svg viewBox="0 0 88 94" className={className} aria-hidden="true"><path d={PLANE} fill="currentColor" /></svg>
)

export const Chevron = ({ className }: { className: string }) => (
  <svg viewBox="0 0 12 12" className={className} aria-hidden="true">
    <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const TAB_ICONS: Record<string, string> = {
  '#search': 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 20 20',
  '#results': 'M4 6h16M4 12h16M4 18h10',
  '#trips': 'M6 4h12v16l-6-4.5L6 20z',
  '#settings': 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5v-5M9 19.5v-5',
}

export const TabIcon = ({ tab }: { tab: string }) => (
  <svg viewBox="0 0 24 24" className="size-6 sm:hidden" aria-hidden="true">
    <path d={TAB_ICONS[tab]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

/** A flight path over the curve of the earth, behind the search heading. */
export const FlightPath = () => (
  <svg viewBox="0 0 800 300" preserveAspectRatio="xMaxYMid slice" className="absolute inset-0 size-full" aria-hidden="true">
    <defs>
      <radialGradient id="glow" cx="0.78" cy="1" r="0.75">
        <stop offset="0" stopColor="#0f8397" /><stop offset="1" stopColor="#0f8397" stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect width="800" height="300" fill="url(#glow)" />
    <g fill="none" stroke="#fff" strokeOpacity="0.1">
      <circle cx="610" cy="430" r="300" /><ellipse cx="610" cy="430" rx="200" ry="300" /><ellipse cx="610" cy="430" rx="90" ry="300" />
      <path d="M328 330h564M352 280h516M397 220h426M480 160h260" />
    </g>
    {/* On a phone only the right end of the drawing shows, so a shorter path climbs beside the heading. */}
    <g className="sm:hidden">
      <path d="M704 168C708 112 730 84 766 72" fill="none" stroke="#ff7a45" strokeWidth="2.5" strokeDasharray="1 7" strokeLinecap="round" />
      <circle cx="704" cy="168" r="4.5" fill="#fff" />
      <g transform="translate(772 70) rotate(68) scale(0.34) translate(-44 -47)"><path d={PLANE} fill="#fff" /></g>
    </g>
    <g className="hidden sm:inline">
      <path d="M430 236C500 70 690 40 770 176" fill="none" stroke="#ff7a45" strokeWidth="2.5" strokeDasharray="1 8" strokeLinecap="round" />
      <circle cx="430" cy="236" r="6" fill="#fff" /><circle cx="770" cy="176" r="6" fill="#ff7a45" />
      <g transform="translate(612 90) rotate(87) scale(0.42) translate(-44 -47)"><path d={PLANE} fill="#fff" /></g>
    </g>
  </svg>
)

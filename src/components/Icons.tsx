// Schlichte Linien-Icons als SVG.
type P = { className?: string }
const base = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export const IconHome = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M3 11 12 4l9 7" />
    <path d="M5 10v10h14V10" />
    <path d="M10 20v-6h4v6" />
  </svg>
)
export const IconShirt = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M8 3 3 6l2 5 3-1v11h8V10l3 1 2-5-5-3a4 4 0 0 1-8 0Z" />
  </svg>
)
export const IconBoard = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 12h18" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)
export const IconTable = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" />
    <path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
  </svg>
)
export const IconSwap = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 8h14l-4-4M20 16H6l4 4" />
  </svg>
)
export const IconMenu = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </svg>
)
export const IconPlay = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="m7 4 13 8-13 8V4Z" fill="currentColor" />
  </svg>
)
export const IconPause = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M7 4h3v16H7zM14 4h3v16h-3z" fill="currentColor" />
  </svg>
)
export const IconForward = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="m4 5 8 7-8 7V5ZM12 5l8 7-8 7V5Z" fill="currentColor" />
  </svg>
)
export const IconClose = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
)
export const IconCoins = ({ className }: P) => (
  <svg {...base} className={className}>
    <ellipse cx="9" cy="7" rx="6" ry="3" />
    <path d="M3 7v4c0 1.7 2.7 3 6 3s6-1.3 6-3V7" />
    <path d="M9 17c0 1.7 2.7 3 6 3s6-1.3 6-3v-4c0-1.7-2.7-3-6-3" />
  </svg>
)
export const IconCross = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
export const IconLock = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
)
export const IconGrounds = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M3 21h18" />
    <path d="M5 21V10l5-3v14" />
    <path d="M10 21V4l9 4v13" />
    <path d="M13 11h3M13 15h3" />
  </svg>
)

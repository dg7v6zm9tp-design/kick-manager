import type { ReactNode } from 'react'

/** Spielfeld hochkant als Hintergrund; Kinder werden absolut positioniert. */
export function Pitch({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return (
    <div className={`relative aspect-[68/100] w-full overflow-hidden rounded-2xl bg-grass ${className}`}>
      <svg viewBox="0 0 68 100" className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <rect key={i} x={0} y={i * 10} width={68} height={5} fill="#ffffff" opacity=".045" />
        ))}
        <g fill="none" stroke="#eaf6ee" strokeOpacity=".55" strokeWidth=".4">
          <rect x={2} y={2} width={64} height={96} />
          <line x1={2} y1={50} x2={66} y2={50} />
          <circle cx={34} cy={50} r={9} />
          <rect x={14} y={2} width={40} height={16} />
          <rect x={24} y={2} width={20} height={6} />
          <rect x={14} y={82} width={40} height={16} />
          <rect x={24} y={92} width={20} height={6} />
          <path d="M27 18 A8 8 0 0 0 41 18" />
          <path d="M27 82 A8 8 0 0 1 41 82" />
        </g>
        <circle cx={34} cy={50} r={0.7} fill="#eaf6ee" opacity=".6" />
      </svg>
      {children}
    </div>
  )
}

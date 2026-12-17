import { useId } from 'react'
import type { Team } from '../types'

const SHAPES: Record<Team['crest']['shape'], string> = {
  shield: 'M8 6 H92 V48 C92 74 72 90 50 98 C28 90 8 74 8 48 Z',
  round: 'M50 4 A46 46 0 1 1 49.9 4 Z',
  diamond: 'M50 2 L96 50 L50 98 L4 50 Z',
  badge: 'M50 3 L93 18 V58 C93 81 73 94 50 98 C27 94 7 81 7 58 V18 Z',
}

function Pattern({ pattern, color }: { pattern: Team['crest']['pattern']; color: string }) {
  switch (pattern) {
    case 'stripes':
      return (
        <g fill={color}>
          {[14, 38, 62, 86].map((x) => (
            <rect key={x} x={x - 6} y={0} width={12} height={100} />
          ))}
        </g>
      )
    case 'half':
      return <rect x={50} y={0} width={50} height={100} fill={color} />
    case 'band':
      return <path d="M-10 70 L70 -10 L100 -10 L100 10 L10 100 L-10 100 Z" fill={color} />
    case 'cross':
      return (
        <g fill={color}>
          <rect x={42} y={0} width={16} height={100} />
          <rect x={0} y={36} width={100} height={16} />
        </g>
      )
    case 'hoops':
      return (
        <g fill={color}>
          {[18, 46, 74].map((y) => (
            <rect key={y} x={0} y={y} width={100} height={12} />
          ))}
        </g>
      )
    default:
      return null
  }
}

/** Fiktives Vereinswappen als SVG aus Form, Muster und Vereinsfarben. */
export function Crest({ team, size = 40, className = '' }: { team: Team; size?: number; className?: string }) {
  const id = useId().replace(/:/g, '')
  const d = SHAPES[team.crest.shape]
  const { primary, secondary } = team.colors
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
      role="img"
      aria-label={`Wappen ${team.name}`}
    >
      <defs>
        <clipPath id={`c${id}`}>
          <path d={d} />
        </clipPath>
      </defs>
      <g clipPath={`url(#c${id})`}>
        <rect width={100} height={100} fill={primary} />
        <Pattern pattern={team.crest.pattern} color={secondary} />
        <rect x={18} y={34} width={64} height={30} rx={6} fill={primary} stroke={secondary} strokeWidth={3} />
        <text
          x={50}
          y={56}
          textAnchor="middle"
          fontFamily="'Barlow Condensed', sans-serif"
          fontWeight={700}
          fontSize={24}
          fill={secondary}
        >
          {team.abbr}
        </text>
      </g>
      <path d={d} fill="none" stroke="rgba(0,0,0,.35)" strokeWidth={3} />
    </svg>
  )
}

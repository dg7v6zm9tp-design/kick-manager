// Stadion bei Flutlicht – Titelbild des Startbildschirms.
export function Stadium({ accent = '#e7c63f' }: { accent?: string }) {
  return (
    <svg viewBox="0 0 400 220" className="block h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#060a12" />
          <stop offset="1" stopColor="#14223a" />
        </linearGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffbe6" stopOpacity=".55" />
          <stop offset="1" stopColor="#fffbe6" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2b7a47" />
          <stop offset="1" stopColor="#1a5432" />
        </linearGradient>
        <linearGradient id="standFar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d2a3d" />
          <stop offset="1" stopColor="#111a28" />
        </linearGradient>
      </defs>
      <rect width="400" height="220" fill="url(#sky)" />
      {/* Sterne */}
      {[
        [30, 20], [80, 38], [140, 14], [210, 30], [260, 12], [330, 26], [372, 44], [110, 52], [300, 54],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.2 : 0.8} fill="#cfd8e6" opacity=".7" />
      ))}
      {/* Lichtkegel */}
      <path d="M44 40 L-20 210 L170 210 Z" fill="url(#beam)" />
      <path d="M356 40 L230 210 L420 210 Z" fill="url(#beam)" />
      {/* Masten */}
      {[44, 356].map((x) => (
        <g key={x}>
          <rect x={x - 2} y={44} width={4} height={90} fill="#2a3446" />
          <rect x={x - 16} y={28} width={32} height={16} rx={2} fill="#3a465c" />
          {[0, 1, 2].map((c) =>
            [0, 1].map((r) => <circle key={`${c}${r}`} cx={x - 9 + c * 9} cy={33 + r * 6} r={2.4} fill="#fff8d6" />),
          )}
        </g>
      ))}
      {/* Tribünen */}
      <path d="M0 118 Q200 78 400 118 L400 150 L0 150 Z" fill="url(#standFar)" />
      <path d="M0 118 Q200 78 400 118" stroke={accent} strokeWidth={3} fill="none" opacity=".9" />
      {/* Zuschauerpunkte */}
      {Array.from({ length: 70 }, (_, i) => {
        const x = 6 + i * 5.6
        const y = 124 + ((i * 7) % 4) * 5 - Math.sin((x / 400) * Math.PI) * 14
        return <circle key={i} cx={x} cy={y} r={1.3} fill={i % 5 === 0 ? accent : '#5b6b84'} opacity=".8" />
      })}
      {/* Rasen in Perspektive */}
      <path d="M-40 220 L60 146 L340 146 L440 220 Z" fill="url(#grass)" />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const t0 = i / 6
        const t1 = (i + 0.5) / 6
        const y0 = 146 + (220 - 146) * t0 ** 1.4
        const y1 = 146 + (220 - 146) * t1 ** 1.4
        return <path key={i} d={`M${60 - 100 * ((y0 - 146) / 74)} ${y0} L${340 + 100 * ((y0 - 146) / 74)} ${y0} L${340 + 100 * ((y1 - 146) / 74)} ${y1} L${60 - 100 * ((y1 - 146) / 74)} ${y1} Z`} fill="#ffffff" opacity=".05" />
      })}
      {/* Linien */}
      <g stroke="#e9f5ec" strokeOpacity=".75" strokeWidth={1.4} fill="none">
        <path d="M60 146 L340 146 L440 220 M60 146 L-40 220" />
        <path d="M200 146 L200 220" />
        <ellipse cx="200" cy="178" rx="44" ry="11" />
        <path d="M150 146 L146 156 L254 156 L250 146" />
      </g>
      {/* Tor */}
      <g stroke="#f4f4f4" strokeWidth={2} fill="none">
        <path d="M176 146 V134 H224 V146" />
      </g>
      <path d="M177 135 H223 V146 H177 Z" fill="#ffffff" opacity=".08" />
      {/* Ball */}
      <circle cx="232" cy="196" r="6" fill="#f7f7f2" />
      <path d="M229 194 l3 -2 3 2 -1 3.4 h-4 Z" fill="#1d2430" />
      <ellipse cx="236" cy="203" rx="7" ry="2" fill="#000" opacity=".3" />
    </svg>
  )
}

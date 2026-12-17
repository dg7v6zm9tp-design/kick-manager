import type { MatchStats, Team } from '../types'

/** Statistik-Vergleich zweier Teams als gegenüberliegende Balken */
export function MatchStatsView({ stats, home, away }: { stats: MatchStats; home: Team; away: Team }) {
  const rows: [string, number, number, string?][] = [
    ['Ballbesitz', stats.possession[0], stats.possession[1], '%'],
    ['Torschüsse', stats.shots[0], stats.shots[1]],
    ['Aufs Tor', stats.onTarget[0], stats.onTarget[1]],
    ['Gelbe Karten', stats.yellow[0], stats.yellow[1]],
    ['Rote Karten', stats.red[0], stats.red[1]],
  ]
  return (
    <div className="grid gap-2">
      <div className="flex justify-between text-xs font-semibold text-mut">
        <span>{home.shortName}</span>
        <span>{away.shortName}</span>
      </div>
      {rows.map(([label, h, a, unit]) => {
        const total = h + a || 1
        return (
          <div key={label}>
            <div className="flex justify-between text-sm num">
              <span className="font-semibold">
                {h}
                {unit}
              </span>
              <span className="text-mut">{label}</span>
              <span className="font-semibold">
                {a}
                {unit}
              </span>
            </div>
            <div className="mt-1 flex h-1.5 gap-1">
              <div className="flex flex-1 justify-end rounded-full bg-line">
                <div className="h-full rounded-full" style={{ width: `${(h / total) * 100}%`, background: home.colors.primary === '#111111' ? home.colors.secondary : home.colors.primary }} />
              </div>
              <div className="flex-1 rounded-full bg-line">
                <div className="h-full rounded-full" style={{ width: `${(a / total) * 100}%`, background: away.colors.primary === '#111111' ? away.colors.secondary : away.colors.primary }} />
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

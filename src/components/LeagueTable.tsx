import { belowLowest, zoneOf, type Zone } from '../engine/world'
import type { GameState, TableRow } from '../types'
import { Crest } from './Crest'
import { FormGuide } from './ui'

const ZONE_COLOR: Record<Exclude<Zone, null>, string> = { auf: 'var(--color-win)', relegation: 'var(--color-draw)', ab: 'var(--color-loss)' }

/** Eigene Tabellenzonen (z. B. Europapokal: Achtelfinale, Play-offs, ausgeschieden) */
export interface TableZones {
  at: (place: number) => Zone
  labels: Record<Exclude<Zone, null>, string>
}

/**
 * Ligatabelle; compact zeigt nur Platz, Verein, Spiele, Differenz, Punkte.
 * Mit `level` werden Auf- und Abstiegsplätze markiert, mit `zones` eigene Zonen;
 * `offset` = Platz der ersten Zeile − 1.
 */
export function LeagueTable({
  game,
  rows,
  compact = false,
  level,
  size,
  offset = 0,
  zones,
  highlight,
}: {
  game: GameState
  /** weiteres eigenes Team (z. B. die U23) hervorheben */
  highlight?: string
  rows: TableRow[]
  compact?: boolean
  level?: number
  size?: number
  offset?: number
  zones?: TableZones
}) {
  const all = rows
  const total = size ?? rows.length
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm num">
        <thead>
          <tr className="text-left text-xs text-mut">
            <th className="w-8 py-2 pl-2 font-medium">Pl.</th>
            <th className="py-2 font-medium">Verein</th>
            <th className="w-8 py-2 text-center font-medium">Sp</th>
            {!compact && <th className="hidden w-20 py-2 text-center font-medium sm:table-cell">S-U-N</th>}
            {!compact && <th className="hidden w-16 py-2 text-center font-medium sm:table-cell">Tore</th>}
            <th className="w-10 py-2 text-center font-medium">Diff</th>
            <th className="w-10 py-2 pr-2 text-right font-medium">Pkt</th>
            {!compact && <th className="hidden py-2 pl-3 font-medium md:table-cell">Form</th>}
          </tr>
        </thead>
        <tbody>
          {all.map((r) => {
            const place = rows.indexOf(r) + 1 + offset
            const team = game.teams.find((t) => t.id === r.teamId)!
            const user = r.teamId === game.userTeamId || r.teamId === highlight
            const zone = zones ? zones.at(place) : level ? zoneOf(level, total, place) : null
            return (
              <tr key={r.teamId} className={`border-t border-line ${user ? 'bg-panel2 font-semibold' : ''}`}>
                <td
                  className={`py-2 pl-2 ${user ? 'text-club' : ''}`}
                  style={zone ? { boxShadow: `inset 3px 0 0 ${ZONE_COLOR[zone]}` } : undefined}
                  title={zone ? (zones ? zones.labels[zone] : zone === 'auf' ? 'Aufstiegsplatz' : zone === 'relegation' ? 'Relegation' : 'Abstiegsplatz') : undefined}
                >
                  {place}
                </td>
                <td className="py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <Crest team={team} size={22} />
                    <span className="truncate">{team.shortName}</span>
                  </span>
                </td>
                <td className="py-2 text-center">{r.played}</td>
                {!compact && (
                  <td className="hidden py-2 text-center sm:table-cell">
                    {r.won}-{r.drawn}-{r.lost}
                  </td>
                )}
                {!compact && (
                  <td className="hidden py-2 text-center sm:table-cell">
                    {r.goalsFor}:{r.goalsAgainst}
                  </td>
                )}
                <td className="py-2 text-center">{r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}</td>
                <td className="py-2 pr-2 text-right font-display text-base font-bold" title={r.deducted ? `${r.deducted} Punkte Abzug` : undefined}>
                  {r.points}
                  {r.deducted ? <span className="align-super text-[10px] text-mut">*</span> : null}
                </td>
                {!compact && (
                  <td className="hidden py-2 pl-3 md:table-cell">
                    <FormGuide guide={r.formGuide} />
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
      {all.some((r) => r.deducted) && (
        <p className="px-2 pt-2 text-xs text-mut">
          * Punktabzug:{' '}
          {all
            .filter((r) => r.deducted)
            .map((r) => `${game.teams.find((t) => t.id === r.teamId)?.shortName ?? r.teamId} −${r.deducted}`)
            .join(', ')}
        </p>
      )}
      {zones && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-2 pt-2 text-xs text-mut">
          <ZoneKey color={ZONE_COLOR.auf} label={zones.labels.auf} />
          <ZoneKey color={ZONE_COLOR.relegation} label={zones.labels.relegation} />
          <ZoneKey color={ZONE_COLOR.ab} label={zones.labels.ab} />
        </div>
      )}
      {level && !compact && !zones && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-2 pt-2 text-xs text-mut">
          {level > 1 && <ZoneKey color={ZONE_COLOR.auf} label="Aufstieg" />}
          {(level <= 3) && <ZoneKey color={ZONE_COLOR.relegation} label="Relegation" />}
          <ZoneKey color={ZONE_COLOR.ab} label={level >= 10 ? `Abstieg in die ${belowLowest(game)}` : 'Abstieg (mindestens)'} />
        </div>
      )}
    </div>
  )
}

function ZoneKey({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-3 w-1 rounded" style={{ background: color }} />
      {label}
    </span>
  )
}

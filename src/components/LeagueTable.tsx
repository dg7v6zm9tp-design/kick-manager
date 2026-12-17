import type { GameState, TableRow } from '../types'
import { Crest } from './Crest'
import { FormGuide } from './ui'

/** Ligatabelle; compact zeigt nur Platz, Verein, Spiele, Differenz, Punkte */
export function LeagueTable({ game, rows, compact = false }: { game: GameState; rows: TableRow[]; compact?: boolean }) {
  const all = rows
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
            const place = rows.indexOf(r) + 1
            const team = game.teams.find((t) => t.id === r.teamId)!
            const user = r.teamId === game.userTeamId
            return (
              <tr key={r.teamId} className={`border-t border-line ${user ? 'bg-panel2 font-semibold' : ''}`}>
                <td className={`py-2 pl-2 ${user ? 'text-club' : ''}`}>{place}</td>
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
                <td className="py-2 pr-2 text-right font-display text-base font-bold">{r.points}</td>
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
    </div>
  )
}

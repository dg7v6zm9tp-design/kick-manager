import type { GameState, Match } from '../types'
import { Crest } from './Crest'

/** Eine Spielzeile: Heim – Ergebnis – Gast */
export function MatchLine({ game, match, onClick }: { game: GameState; match: Match; onClick?: () => void }) {
  const home = game.teams.find((t) => t.id === match.homeId)!
  const away = game.teams.find((t) => t.id === match.awayId)!
  const user = match.homeId === game.userTeamId || match.awayId === game.userTeamId
  const r = match.result
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      onClick={onClick}
      className={`grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl px-3 py-2 text-left ${user ? 'bg-panel2' : ''} ${onClick ? 'hover:bg-line' : ''}`}
    >
      <span className="flex min-w-0 items-center justify-end gap-2 text-right">
        <span className={`truncate ${match.homeId === game.userTeamId ? 'font-semibold text-club' : ''}`}>{home.shortName}</span>
        <Crest team={home} size={24} />
      </span>
      <span className="min-w-14 rounded-lg bg-night px-2 py-1 text-center font-display text-lg font-bold num">
        {r ? `${r.homeGoals} : ${r.awayGoals}` : '– : –'}
      </span>
      <span className="flex min-w-0 items-center gap-2">
        <Crest team={away} size={24} />
        <span className={`truncate ${match.awayId === game.userTeamId ? 'font-semibold text-club' : ''}`}>{away.shortName}</span>
      </span>
    </Tag>
  )
}

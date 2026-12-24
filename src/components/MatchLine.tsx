import type { GameState, MatchResult } from '../types'
import { Crest } from './Crest'

/** Paarung aus Liga oder Pokal */
export interface Pairing {
  id: string
  homeId: string
  awayId: string
  result?: MatchResult
}

/**
 * Eine Spielzeile: Heim – Ergebnis – Gast; bei Pokalspielen mit "n. V." bzw.
 * Elfmeterschießen. `note` ersetzt diesen Zusatz (z. B. Gesamtstand im Rückspiel).
 */
export function MatchLine({
  game,
  match,
  onClick,
  note,
  highlight,
}: {
  game: GameState
  match: Pairing
  onClick?: () => void
  note?: string
  /** weiteres eigenes Team (Jugend, U23) hervorheben */
  highlight?: string
}) {
  const home = game.teams.find((t) => t.id === match.homeId)!
  const away = game.teams.find((t) => t.id === match.awayId)!
  const own = (id: string) => id === game.userTeamId || (!!highlight && id === highlight)
  const user = own(match.homeId) || own(match.awayId)
  const r = match.result
  const extra = note ?? (r?.penalties ? `i. E. ${r.penalties[0]}:${r.penalties[1]}` : r?.extraTime ? 'n. V.' : '')
  const winner = r?.winnerId
  const Tag = onClick ? 'button' : 'div'
  const nameClass = (id: string) =>
    `truncate ${own(id) ? 'font-semibold text-club' : winner && winner !== id ? 'text-mut' : ''}`
  return (
    <Tag
      onClick={onClick}
      className={`grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl px-3 py-2 text-left ${user ? 'bg-panel2' : ''} ${onClick ? 'hover:bg-line' : ''}`}
    >
      <span className="flex min-w-0 items-center justify-end gap-2 text-right">
        <span className={nameClass(match.homeId)}>{home.shortName}</span>
        <Crest team={home} size={24} />
      </span>
      <span className="grid justify-items-center">
        <span className="min-w-14 rounded-lg bg-night px-2 py-1 text-center font-display text-lg font-bold num">
          {r ? `${r.homeGoals} : ${r.awayGoals}` : '– : –'}
        </span>
        {extra && <span className="mt-0.5 text-[11px] leading-none text-mut num">{extra}</span>}
      </span>
      <span className="flex min-w-0 items-center gap-2">
        <Crest team={away} size={24} />
        <span className={nameClass(match.awayId)}>{away.shortName}</span>
      </span>
    </Tag>
  )
}

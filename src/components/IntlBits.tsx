import { callUps, intlText, nationOf, nextBreak } from '../engine/nations'
import { playerName } from '../engine/query'
import { youthIdOf } from '../engine/youth'
import type { GameState, Player } from '../types'
import { Card } from './ui'

/** Hinweis auf die nächste Länderspielpause mit den voraussichtlich Nominierten */
export function IntlBreakCard({ game }: { game: GameState }) {
  const round = nextBreak(game)
  // erst kurz vorher anzeigen (höchstens zwei Spieltage)
  if (round === null || game.gameOver || round - game.season.played > 2) return null
  const youthId = youthIdOf(game.userTeamId)
  const own = callUps(game)
    .map((c) => ({ c, p: game.players[c.playerId] }))
    .filter(({ p }) => p.teamId === game.userTeamId || p.teamId === youthId)
  const soon = round === game.season.played + 1
  const names = own
    .slice()
    .sort((a, b) => (a.c.level === b.c.level ? b.p.strength - a.p.strength : a.c.level === 'A' ? -1 : b.c.level === 'A' ? 1 : a.c.level.localeCompare(b.c.level)))
    .slice(0, 5)
    .map(({ c, p }) => `${playerName(p)}${c.level === 'A' ? '' : ` (${c.level})`}`)
  return (
    <Card className="text-sm">
      <span className="font-semibold">{soon ? 'Nach diesem Spieltag ist Länderspielpause.' : `Länderspielpause nach dem ${round}. Spieltag.`}</span>{' '}
      {own.length === 0
        ? 'Voraussichtlich ist keiner deiner Spieler dabei.'
        : `Voraussichtlich nominiert: ${names.join(', ')}${own.length > names.length ? ` und ${own.length - names.length} weitere` : ''}. Sie kommen müde zurück, manchmal verletzt.`}
    </Card>
  )
}

/** Nationalität und Länderspiele für die Spieleransicht */
export function IntlLine({ game, player }: { game: GameState; player: Player }) {
  const text = intlText(game, player)
  return (
    <p className="text-sm">
      <span className="text-mut">Nationalität:</span> <b>{nationOf(player).name}</b>
      {text && <span className="text-mut"> · {text}</span>}
    </p>
  )
}

/** Abzeichen für aktuelle Nationalspieler (Nominierung in dieser oder der letzten Saison) */
export function IntlTag({ game, player }: { game: Pick<GameState, 'season'>; player: Player }) {
  const last = player.intl?.last
  if (!last || last.season < game.season.number - 1) return null
  const label = last.level === 'A' ? 'Nationalspieler' : `${last.level}-Nationalspieler`
  return <span className="shrink-0 rounded bg-line px-1.5 py-0.5 text-[11px] font-semibold text-ink">{label}</span>
}

/** Länderkürzel für Spieler, die nicht Deutsche sind (in Listen neben dem Namen) */
export function NationTag({ player }: { player: Pick<Player, 'id' | 'nation'> }) {
  const n = nationOf(player)
  if (n.id === 'GER') return null
  return (
    <abbr title={n.name} className="shrink-0 rounded border border-line px-1 text-[10px] font-semibold leading-4 text-mut no-underline">
      {n.id}
    </abbr>
  )
}

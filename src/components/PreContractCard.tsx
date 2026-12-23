import { deadlineText, incomingPreContracts, nextSquadSize, outgoingPreContracts } from '../engine/precontract'
import { playerName, teamById, userLeague } from '../engine/query'
import { MAX_SQUAD } from '../engine/transfers'
import { formatMoney } from '../engine/value'
import type { GameState } from '../types'
import { Crest } from './Crest'
import { Card, Title } from './ui'

/**
 * Vorabverträge im Überblick: Zugänge und Abgänge zur neuen Saison sowie
 * offene Abwerbeversuche. Unsichtbar, solange es keine gibt.
 */
export function PreContractCard({ game, onOpen }: { game: GameState; onOpen?: (playerId: string) => void }) {
  const incoming = incomingPreContracts(game)
  const outgoing = outgoingPreContracts(game)
  const courted = (game.preInterest ?? []).filter((c) => game.players[c.playerId]?.teamId === game.userTeamId)
  if (incoming.length + outgoing.length + courted.length === 0) return null
  const rounds = userLeague(game).matchdays.length
  const row = (playerId: string, label: string, teamId: string, detail: string) => (
    <li key={playerId}>
      <button
        onClick={() => onOpen?.(playerId)}
        disabled={!onOpen || !game.players[playerId]}
        className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-panel2 px-3 py-2 text-left text-sm enabled:hover:bg-line"
      >
        <Crest team={teamById(game, teamId)} size={20} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{label}</span>
          <span className="block truncate text-xs text-mut num">{detail}</span>
        </span>
      </button>
    </li>
  )
  return (
    <Card className="grid gap-3">
      <Title>Vorabverträge</Title>
      <p className="text-sm text-mut">
        Kader der neuen Saison: <b className="text-ink num">{nextSquadSize(game)}</b> von {MAX_SQUAD} Plätzen fest vergeben.
      </p>
      {incoming.length > 0 && (
        <div className="grid gap-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-win">✓ Zugänge zur neuen Saison</h3>
          <ul className="grid gap-1">
            {incoming.map((c) => row(c.playerId, `${c.name} (${c.position})`, c.fromId, `von ${teamById(game, c.fromId).shortName} · ${formatMoney(c.salary)}/Saison · ${c.years} J.`))}
          </ul>
        </div>
      )}
      {outgoing.length > 0 && (
        <div className="grid gap-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-loss">→ Abgänge zur neuen Saison</h3>
          <ul className="grid gap-1">
            {outgoing.map((c) => row(c.playerId, `${c.name} (${c.position})`, c.toId, `zu ${teamById(game, c.toId).shortName} · ablösefrei`))}
          </ul>
        </div>
      )}
      {courted.length > 0 && (
        <div className="grid gap-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-draw">! Abwerbeversuche</h3>
          <ul className="grid gap-1">
            {courted.map((c) => {
              const p = game.players[c.playerId]
              return row(c.playerId, `${playerName(p)} (${p.position})`, c.teamId, `${teamById(game, c.teamId).shortName} bietet ${formatMoney(c.salary)} · ${deadlineText(c.deadline, rounds)}`)
            })}
          </ul>
        </div>
      )}
    </Card>
  )
}

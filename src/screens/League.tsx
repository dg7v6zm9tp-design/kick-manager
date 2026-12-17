import { useState } from 'react'
import { Crest } from '../components/Crest'
import { LeagueTable } from '../components/LeagueTable'
import { MatchLine } from '../components/MatchLine'
import { Card, Empty, Tabs } from '../components/ui'
import { computeTable, playerName, topScorers } from '../engine/season'
import { useGame, type LigaTab } from '../store/game'
import type { GameState, Match } from '../types'

export function League() {
  const game = useGame((s) => s.game)!
  const tab = useGame((s) => s.ligaTab)
  const setTab = useGame((s) => s.setLigaTab)
  return (
    <div className="grid gap-4">
      <Tabs<LigaTab>
        value={tab}
        onChange={setTab}
        options={[
          { id: 'tabelle', label: 'Tabelle' },
          { id: 'spielplan', label: 'Spielplan' },
          { id: 'torschuetzen', label: 'Torschützen' },
        ]}
      />
      {tab === 'tabelle' && (
        <Card className="px-2">
          <LeagueTable game={game} rows={computeTable(game)} />
        </Card>
      )}
      {tab === 'spielplan' && <Fixtures game={game} />}
      {tab === 'torschuetzen' && <Scorers game={game} />}
    </div>
  )
}

function Fixtures({ game }: { game: GameState }) {
  const current = Math.min(game.season.played, 17)
  const [md, setMd] = useState(game.season.played > 0 ? Math.min(game.season.played - 1, 17) : 0)
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="grid gap-3">
      <div className="flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Spieltag">
        {game.season.matchdays.map((_, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={md === i}
            onClick={() => setMd(i)}
            className={`grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl text-sm font-semibold num ${md === i ? 'bg-club text-club-ink' : i < game.season.played ? 'bg-panel text-ink' : i === current ? 'bg-panel2 text-ink ring-1 ring-club' : 'bg-panel text-mut'}`}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <Card>
        <div className="mb-2 text-sm text-mut">
          Spieltag {md + 1}
          {md === 8 ? ' · danach Winterpause' : ''}
        </div>
        <div className="grid gap-1">
          {game.season.matchdays[md].map((m) => (
            <div key={m.id}>
              <MatchLine game={game} match={m} onClick={m.result ? () => setOpen(open === m.id ? null : m.id) : undefined} />
              {open === m.id && <Goals game={game} match={m} />}
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

function Goals({ game, match }: { game: GameState; match: Match }) {
  const goals = match.result?.events.filter((e) => e.type === 'goal' || e.type === 'red' || e.type === 'secondYellow') ?? []
  if (goals.length === 0) return <p className="px-3 pb-2 text-sm text-mut">Keine Tore.</p>
  return (
    <ul className="grid gap-0.5 px-3 pb-2 text-sm">
      {goals.map((e, i) => {
        const p = e.playerId ? game.players[e.playerId] : undefined
        const name = p ? playerName(p) : 'Unbekannt'
        const home = e.side === 'home'
        const label = e.type === 'goal' ? `${e.score[0]}:${e.score[1]} ${name}` : `${e.type === 'red' ? 'Rot' : 'Gelb-Rot'} ${name}`
        return (
          <li key={i} className={`flex gap-2 ${home ? '' : 'justify-end text-right'}`}>
            <span className="w-8 text-mut num">{e.minute}.</span>
            <span className={e.type === 'goal' ? '' : 'text-loss'}>{label}</span>
          </li>
        )
      })}
    </ul>
  )
}

function Scorers({ game }: { game: GameState }) {
  const rows = topScorers(game, 20)
  if (rows.length === 0) return <Card><Empty>Noch keine Tore gefallen.</Empty></Card>
  return (
    <Card className="px-2">
      <table className="w-full text-sm num">
        <thead>
          <tr className="text-left text-xs text-mut">
            <th className="w-8 py-2 pl-2 font-medium">#</th>
            <th className="py-2 font-medium">Spieler</th>
            <th className="w-12 py-2 text-center font-medium">Tore</th>
            <th className="w-12 py-2 pr-2 text-center font-medium">Vorl.</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const own = r.player.teamId === game.userTeamId
            return (
              <tr key={r.player.id} className={`border-t border-line ${own ? 'bg-panel2 font-semibold' : ''}`}>
                <td className="py-2 pl-2">{i + 1}</td>
                <td className="py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    {r.team && <Crest team={r.team} size={20} />}
                    <span className="truncate">{playerName(r.player)}</span>
                    <span className="text-xs text-mut">{r.player.position}</span>
                  </span>
                </td>
                <td className="py-2 text-center font-display text-base font-bold">{r.goals}</td>
                <td className="py-2 pr-2 text-center">{r.assists}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Card>
  )
}

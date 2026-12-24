import { useState } from 'react'
import { Crest } from '../components/Crest'
import { PlayerAvatar } from '../components/Face'
import { LeagueTable } from '../components/LeagueTable'
import { PlayerSheet } from '../components/PlayerSheet'
import { SellActions } from '../components/TransferActions'
import { Feedback } from '../components/TransferActions'
import { Button, Card, Empty, Tabs, Title } from '../components/ui'
import { leagueTable, playerName, squadOf, teamById } from '../engine/season'
import {
  disbandBlocker,
  foundBlocker,
  foundCost,
  overage,
  runningCost,
  secondCandidates,
  secondLeague,
  secondOf,
  secondSquad,
  secondStatsOf,
  secondTeam,
  toFirstBlocker,
  toSecondBlocker,
  U23_AGE,
  U23_MAX,
  U23_OVERAGE,
  U23_REGULAR,
} from '../engine/second'
import { MAX_SQUAD } from '../engine/transfers'
import { formatMoney } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, Player } from '../types'
import { YouthMatches } from './Youth'

type Tab = 'kader' | 'tabelle' | 'spiele' | 'profis'

/** Eigene zweite Mannschaft (U23) */
export function SecondScreen() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const [tab, setTab] = useState<Tab>('kader')
  const [openId, setOpenId] = useState<string | null>(null)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const disband = useGame((s) => s.disbandSecond)
  const s = secondOf(game)
  const club = teamById(game, game.userTeamId)
  if (!s) return <FoundCard game={game} />
  const team = secondTeam(game)
  const league = secondLeague(game)
  const table = league ? leagueTable(game, league) : []
  const place = team ? table.findIndex((r) => r.teamId === team.id) + 1 : 0
  const row = place > 0 ? table[place - 1] : undefined
  const squad = secondSquad(game).sort((a, b) => b.strength - a.strength)
  const sheet = openId ? game.players[openId] : null
  const blocker = disbandBlocker(game)
  return (
    <div className="grid gap-4">
      <Card className="flex items-center gap-3">
        <Crest team={club} size={48} />
        <div className="min-w-0 flex-1">
          <Title>{team?.name ?? `${club.shortName} U23`}</Title>
          <p className="text-sm text-mut num">
            {league
              ? `${league.name} · ${row && row.played > 0 ? `Platz ${place} · ${row.points} Punkte` : `${league.matchdays.length} Spieltage`}`
              : 'Spielbetrieb ab der neuen Saison'}{' '}
            · {squad.length}/{U23_MAX} Spieler
          </p>
        </div>
      </Card>
      <button className="-mt-2 justify-self-start px-1 text-sm font-semibold text-club" onClick={() => go('kader')}>
        ← Zum Profikader
      </button>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        fit
        options={[
          { id: 'kader', label: 'U23' },
          { id: 'profis', label: 'Profis' },
          { id: 'tabelle', label: 'Tabelle' },
          { id: 'spiele', label: 'Spiele' },
        ]}
      />

      {tab === 'kader' && (
        <Card className="grid gap-2 p-2">
          <p className="px-2 text-xs text-mut">
            U23-Spieler bleiben unter Vertrag (Gehalt wie bisher), zählen aber nicht zum Profikader. Ab {U23_REGULAR} Einsätzen gilt ein Spieler als Stammspieler; Spieler
            bis {U23_AGE} legen dann oft noch einen Punkt zu. Höchstens {U23_OVERAGE} Spieler über {U23_AGE} ({overage(game)} im Kader).
          </p>
          {squad.length === 0 ? (
            <Empty>Noch niemand in der U23. Schick junge Profis mit wenig Spielzeit hierher oder zieh Talente aus der U19 hoch.</Empty>
          ) : (
            <ul className="grid gap-1">
              {squad.map((p) => (
                <PlayerLine key={p.id} game={game} p={p} onOpen={() => setOpenId(p.id)} second />
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === 'profis' && <Candidates game={game} onOpen={setOpenId} />}

      {tab === 'tabelle' &&
        (league && team ? (
          <Card className="px-2">
            <LeagueTable game={game} rows={table} highlight={team.id} />
          </Card>
        ) : (
          <Card>
            <Empty>Die U23 spielt ab der neuen Saison in einer eigenen Runde mit den zweiten Mannschaften deiner Liga.</Empty>
          </Card>
        ))}

      {tab === 'spiele' &&
        (league && team ? (
          <YouthMatches game={game} league={league} teamId={team.id} />
        ) : (
          <Card>
            <Empty>Noch keine Spiele angesetzt.</Empty>
          </Card>
        ))}

      {s.history.length > 0 && (
        <Card className="grid gap-2">
          <h3 className="font-display text-xl font-bold">Bisherige Spielzeiten</h3>
          <ul className="grid gap-1 text-sm num">
            {[...s.history].reverse().map((h) => (
              <li key={h.season} className="flex justify-between gap-2">
                <span className="truncate">{h.league}</span>
                <span className="shrink-0 font-semibold">
                  {h.place === 1 ? '🏆 ' : ''}Platz {h.place}/{h.size} · {h.points} Pkt.
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="grid gap-2">
        <p className="text-sm text-mut">
          Spielbetrieb: {formatMoney(runningCost(club))} pro Saison. Spielstärke der Runde: zwischen U19 und Profis.
        </p>
        <Button variant="ghost" disabled={!!blocker} title={blocker ?? undefined} onClick={() => setFb(disband())}>
          U23 abmelden
        </Button>
        {blocker && <p className="text-xs text-mut">{blocker}</p>}
        <Feedback fb={fb} />
      </Card>

      {sheet && <PlayerSheet player={sheet} onClose={() => setOpenId(null)} actions={<SellActions game={game} player={sheet} />} />}
    </div>
  )
}

function FoundCard({ game }: { game: GameState }) {
  const found = useGame((s) => s.foundSecond)
  const go = useGame((s) => s.go)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const club = teamById(game, game.userTeamId)
  const blocker = foundBlocker(game)
  return (
    <Card className="grid gap-3">
      <Title>Zweite Mannschaft (U23)</Title>
      <p className="text-sm text-mut">
        Die Brücke zwischen U19 und Profis: Junge Spieler ohne Einsätze bei den Profis sammeln in der U23 Spielpraxis und entwickeln sich besser. Talente, die für
        die U19 zu alt werden, finden hier einen Platz, ohne den Profikader ({MAX_SQUAD} Spieler) zu belasten. Die U23 spielt in einer eigenen Runde mit den zweiten
        Mannschaften der Vereine aus deiner Liga.
      </p>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-panel2 p-3">
          <dt className="text-xs text-mut">Gründung</dt>
          <dd className="font-semibold num">{formatMoney(foundCost(club))}</dd>
        </div>
        <div className="rounded-xl bg-panel2 p-3">
          <dt className="text-xs text-mut">Spielbetrieb je Saison</dt>
          <dd className="font-semibold num">{formatMoney(runningCost(club))}</dd>
        </div>
      </dl>
      <Button disabled={!!blocker} title={blocker ?? undefined} onClick={() => setFb(found())}>
        U23 gründen
      </Button>
      {blocker && !fb && <p className="text-xs text-mut">{blocker}</p>}
      <Feedback fb={fb} />
      <Button variant="ghost" onClick={() => go('kader')}>
        Zurück zum Kader
      </Button>
    </Card>
  )
}

/** Profis, die in die U23 könnten: junge Spieler mit wenig Einsätzen zuerst */
function Candidates({ game, onOpen }: { game: GameState; onOpen: (id: string) => void }) {
  const list = secondCandidates(game)
  return (
    <Card className="grid gap-2 p-2">
      <p className="px-2 text-xs text-mut">
        Profikader ({squadOf(game, game.userTeamId).length}/{MAX_SQUAD}): Junge Spieler mit wenigen Einsätzen zuerst. Wer bei den Profis gesetzt ist, empfindet die U23
        als Degradierung.
      </p>
      <ul className="grid gap-1">
        {list.map((p) => (
          <PlayerLine key={p.id} game={game} p={p} onOpen={() => onOpen(p.id)} />
        ))}
      </ul>
    </Card>
  )
}

function PlayerLine({ game, p, onOpen, second = false }: { game: GameState; p: Player; onOpen: () => void; second?: boolean }) {
  const toSecond = useGame((s) => s.toSecond)
  const toFirst = useGame((s) => s.toFirst)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const st = secondStatsOf(game, p.id)
  const blocker = second ? toFirstBlocker(game, p) : toSecondBlocker(game, p)
  return (
    <li className="grid gap-1">
      <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-panel2">
        <button onClick={onOpen} aria-label={`${playerName(p)} öffnen`}>
          <PlayerAvatar player={p} />
        </button>
        <button onClick={onOpen} className="min-w-0 text-left">
          <span className="block truncate font-semibold">
            {playerName(p)} <span className="font-display num">{p.strength}</span>
          </span>
          <span className="flex flex-wrap gap-x-2 text-xs text-mut num">
            <span>
              {p.position} · {p.age} J. · Pot. {p.potential}
            </span>
            <span>{second ? `${st.apps} Sp. · ${st.goals} Tore` : `${p.stats.apps} Profi-Spiele`}</span>
            {p.age > U23_AGE && <span className="font-semibold text-draw">über {U23_AGE}</span>}
          </span>
        </button>
        <button
          disabled={!!blocker}
          title={blocker ?? undefined}
          onClick={() => setFb(second ? toFirst(p.id) : toSecond(p.id))}
          className="min-h-11 rounded-lg bg-panel2 px-3 text-xs font-semibold hover:bg-line disabled:opacity-40"
        >
          {second ? '↑ Profis' : '↓ U23'}
        </button>
      </div>
      {fb?.outcome === 'fehler' && <Feedback fb={fb} />}
    </li>
  )
}

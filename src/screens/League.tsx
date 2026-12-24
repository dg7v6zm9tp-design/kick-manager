import { useEffect, useRef, useState } from 'react'
import { Crest } from '../components/Crest'
import { LeagueTable } from '../components/LeagueTable'
import { MatchLine } from '../components/MatchLine'
import { PreviewCard } from '../components/PreviewCard'
import { Card, Empty, Tabs } from '../components/ui'
import { leagueTable, playerName, topScorers, userLeague, winterBreak } from '../engine/season'
import { senior } from '../engine/world'
import { CupView } from './CupView'
import { EuroView } from './EuroView'
import { useGame, type LigaTab } from '../store/game'
import type { GameState, League as LeagueT, Match } from '../types'
import { derbyOf } from '../engine/rivals'

export function League() {
  const game = useGame((s) => s.game)!
  const tab = useGame((s) => s.ligaTab)
  const setTab = useGame((s) => s.setLigaTab)
  const own = userLeague(game)
  const [leagueId, setLeagueId] = useState(own.id)
  const league = game.leagues.find((l) => l.id === leagueId) ?? own
  const isOwn = league.id === own.id
  const tabs = (
    <Tabs<LigaTab>
      value={tab}
      onChange={setTab}
      options={[
        { id: 'tabelle', label: 'Tabelle' },
        { id: 'spielplan', label: 'Spielplan' },
        { id: 'torschuetzen', label: 'Tore' },
        { id: 'pokal', label: 'Pokal' },
        { id: 'europa', label: 'Europa' },
      ]}
      fit
    />
  )
  if (tab === 'pokal' || tab === 'europa') {
    return (
      <div className="grid gap-4">
        {tabs}
        {tab === 'pokal' ? <CupView game={game} /> : <EuroView game={game} />}
      </div>
    )
  }
  return (
    <div className="grid gap-4">
      <label className="grid gap-1">
        <span className="sr-only">Liga</span>
        <select
          value={league.id}
          onChange={(e) => setLeagueId(e.target.value)}
          className="min-h-11 rounded-xl border border-line bg-panel px-3 text-base font-semibold"
        >
          {senior(game).map((l) => (
            <option key={l.id} value={l.id}>
              {l.level}. {l.name}
              {l.id === own.id ? ' (deine Liga)' : ''}
            </option>
          ))}
        </select>
      </label>
      {tabs}
      {tab === 'tabelle' && (
        <Card className="px-2">
          <LeagueTable game={game} rows={leagueTable(game, league)} level={league.level} />
        </Card>
      )}
      {tab === 'tabelle' && isOwn && <PreviewCard game={game} />}
      {tab === 'spielplan' && <Fixtures key={league.id} game={game} league={league} isOwn={isOwn} />}
      {tab === 'torschuetzen' &&
        (isOwn ? (
          <Scorers game={game} />
        ) : (
          <Card>
            <Empty>Torschützen werden nur für deine eigene Liga erfasst.</Empty>
          </Card>
        ))}
    </div>
  )
}

function Fixtures({ game, league, isOwn }: { game: GameState; league: LeagueT; isOwn: boolean }) {
  const last = league.matchdays.length - 1
  const current = Math.min(league.played, last)
  const [md, setMd] = useState(league.played > 0 ? Math.min(league.played - 1, last) : 0)
  const [open, setOpen] = useState<string | null>(null)
  const strip = useRef<HTMLDivElement>(null)
  const wb = isOwn ? winterBreak(game) : -1
  useEffect(() => {
    // gewählten Spieltag in den sichtbaren Bereich schieben
    const el = strip.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    el?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [md])
  return (
    <div className="grid gap-3">
      <div ref={strip} className="flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Spieltag">
        {league.matchdays.map((_, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={md === i}
            onClick={() => setMd(i)}
            className={`grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl text-sm font-semibold num ${md === i ? 'bg-club text-club-ink' : i < league.played ? 'bg-panel text-ink' : i === current ? 'bg-panel2 text-ink ring-1 ring-club' : 'bg-panel text-mut'}`}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <Card>
        <div className="mb-2 text-sm text-mut">
          Spieltag {md + 1}
          {md === wb - 1 ? ' · danach Winterpause' : ''}
        </div>
        <div className="grid gap-1">
          {league.matchdays[md].map((m) => (
            <div key={m.id}>
              <MatchLine game={game} match={m} onClick={m.result?.events ? () => setOpen(open === m.id ? null : m.id) : undefined} />
              <DerbyTag game={game} match={m} />
              {open === m.id && <Goals game={game} match={m} />}
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

function Goals({ game, match }: { game: GameState; match: Match }) {
  const goals = match.result?.events?.filter((e) => e.type === 'goal' || e.type === 'red' || e.type === 'secondYellow') ?? []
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

/** Derby-Hinweis unter einer Paarung */
function DerbyTag({ game, match }: { game: GameState; match: Match }) {
  const derby = derbyOf(game, match.homeId, match.awayId)
  if (!derby) return null
  return (
    <div className="-mt-0.5 px-3 pb-1 text-center text-xs font-semibold text-draw">
      <span aria-hidden>⚔ </span>
      {derby.name}
    </div>
  )
}

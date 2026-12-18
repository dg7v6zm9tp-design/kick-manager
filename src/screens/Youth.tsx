import { useState } from 'react'
import { Crest } from '../components/Crest'
import { LeagueTable } from '../components/LeagueTable'
import { MatchLine } from '../components/MatchLine'
import { PlayerAvatar } from '../components/Face'
import { PlayerSheet } from '../components/PlayerSheet'
import { Feedback } from '../components/TransferActions'
import { Button, Card, Empty, Tabs, Title } from '../components/ui'
import { leagueTable, playerName, squadOf, teamById } from '../engine/season'
import { MAX_SQUAD } from '../engine/transfers'
import { ACADEMY_LEVELS, academyBuildCost, academyLevel, academyUpkeep, MAX_ACADEMY, toAcademy } from '../engine/academy'
import { formatMoney } from '../engine/value'
import {
  YOUTH_MAX_AGE,
  youthScoutLabels,
  youthContractSalary,
  youthLeague,
  youthScoutFee,
  youthScoutPaid,
  youthSquad,
  youthTeam,
} from '../engine/youth'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, Match, Player } from '../types'
import { sortPlayers } from './Squad'

type Tab = 'kader' | 'akademie' | 'tabelle' | 'spiele'
type AgeFilter = 'alle' | 15 | 16 | 17 | 18

export function Youth() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const [tab, setTab] = useState<Tab>('kader')
  const [openId, setOpenId] = useState<string | null>(null)
  const [age, setAge] = useState<AgeFilter>('alle')
  const team = youthTeam(game)
  const league = youthLeague(game)
  const club = teamById(game, game.userTeamId)

  if (!team || !league) {
    return (
      <Card>
        <Title>U19</Title>
        <p className="mt-1 text-mut">Die U19 von {club.name} stellt sich zur neuen Saison vor.</p>
        <Button className="mt-3" variant="ghost" onClick={() => go('kader')}>
          Zurück zum Kader
        </Button>
      </Card>
    )
  }

  const all = youthSquad(game)
  const squad = sortPlayers(age === 'alle' ? all : all.filter((p) => Math.min(p.age, YOUTH_MAX_AGE) === age), 'position')
  const capacity = ACADEMY_LEVELS[academyLevel(game)].capacity
  const table = leagueTable(game, league)
  const place = table.findIndex((r) => r.teamId === team.id) + 1
  const row = table[place - 1]
  const open = openId ? game.players[openId] : null

  return (
    <div className="grid gap-4">
      <Card className="flex items-center gap-3">
        <Crest team={team} size={48} />
        <div className="min-w-0 flex-1">
          <Title>{team.name}</Title>
          <p className="text-sm text-mut num">
            {league.name} · {row.played > 0 ? `Platz ${place} · ${row.points} Punkte` : `${league.matchdays.length} Spieltage`} · {all.length}/{capacity} Plätze
          </p>
        </div>
      </Card>
      <button className="-mt-2 justify-self-start px-1 text-sm font-semibold text-club" onClick={() => go('kader')}>
        ← Zum Kader der ersten Mannschaft
      </button>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        fit
        options={[
          { id: 'kader', label: `Spieler (${all.length})` },
          { id: 'akademie', label: 'Akademie' },
          { id: 'tabelle', label: 'Tabelle' },
          { id: 'spiele', label: 'Spiele' },
        ]}
      />

      {tab === 'kader' && (
        <>
          <Card className="p-2">
            <p className="px-2 pb-2 text-xs text-mut">
              Potenzial in Klammern. Wer {YOUTH_MAX_AGE} ist, spielt seine letzte U19-Saison – hol ihn rechtzeitig in den Kader.
            </p>
            <div className="flex flex-wrap gap-1 px-2 pb-2" role="group" aria-label="Jahrgang">
              {(['alle', 18, 17, 16, 15] as const).map((a) => {
                const n = a === 'alle' ? all.length : all.filter((p) => Math.min(p.age, YOUTH_MAX_AGE) === a).length
                return (
                  <button
                    key={a}
                    aria-pressed={age === a}
                    onClick={() => setAge(a)}
                    className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${age === a ? 'bg-club text-club-ink' : 'bg-panel2 text-mut hover:text-ink'}`}
                  >
                    {a === 'alle' ? 'Alle' : `${a} J.`} <span className="num opacity-75">{n}</span>
                  </button>
                )
              })}
            </div>
            {squad.length === 0 && <Empty>Kein Spieler in diesem Jahrgang.</Empty>}
            <ul className="grid gap-1">
              {squad.map((p) => (
                <li key={p.id}>
                  <button
                    onClick={() => setOpenId(p.id)}
                    className="grid w-full grid-cols-[2.75rem_minmax(0,1fr)_4.5rem] items-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-panel2"
                  >
                    <PlayerAvatar player={p} />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{playerName(p)}</span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-mut num">
                        <span>
                          {p.age} J. · {p.stats.apps} Spiele · {p.stats.goals} Tore
                        </span>
                        {p.age >= YOUTH_MAX_AGE && <span className="rounded bg-draw/20 px-1.5 py-0.5 text-[11px] font-semibold text-draw">letzte Saison</span>}
                      </span>
                    </span>
                    <span className="text-right num">
                      <span className="font-display text-2xl font-bold">{p.strength}</span>
                      <span className="ml-1 text-sm text-mut">({p.potential})</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      {tab === 'akademie' && (
        <>
          <AcademyCard game={game} />
          <YouthScouting game={game} />
        </>
      )}

      {tab === 'tabelle' && (
        <Card className="px-2">
          <LeagueTable game={game} rows={table} />
        </Card>
      )}

      {tab === 'spiele' && <YouthMatches game={game} teamId={team.id} />}

      {open && <PlayerSheet player={open} onClose={() => setOpenId(null)} actions={<YouthActions game={game} player={open} />} />}
    </div>
  )
}

/** Hochziehen oder freigeben */
function YouthActions({ game, player }: { game: GameState; player: Player }) {
  const { promote, releaseYouthPlayer } = useGame()
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  if (player.teamId !== youthTeam(game)?.id) return <Feedback fb={fb} />
  const full = squadOf(game, game.userTeamId).length >= MAX_SQUAD
  return (
    <div className="grid gap-2 rounded-2xl bg-panel2 p-3">
      <div className="text-sm">
        Profivertrag über 3 Saisons · Gehalt <b>{formatMoney(youthContractSalary(player))}</b>/Saison
      </div>
      {full && !fb && <p className="text-sm text-loss">Der Kader ist voll ({MAX_SQUAD} Spieler).</p>}
      <Button disabled={full} onClick={() => setFb(promote(player.id))}>
        In den Kader hochziehen
      </Button>
      <Button variant="ghost" onClick={() => setFb(releaseYouthPlayer(player.id))}>
        Freigeben
      </Button>
      <Feedback fb={fb} />
    </div>
  )
}

/** Ausbaustufe der Jugendakademie */
export function AcademyCard({ game }: { game: GameState }) {
  const change = useGame((s) => s.changeAcademy)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const club = teamById(game, game.userTeamId)
  const level = academyLevel(game)
  const def = ACADEMY_LEVELS[level]
  const next = ACADEMY_LEVELS[level + 1]
  const cost = next ? academyBuildCost(club, level + 1) : 0
  const players = youthSquad(game).length
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Jugendakademie</Title>
        <p className="mt-1 text-sm text-mut">
          Mehr Plätze bringen jedes Jahr mehr Talente, bessere Anlagen lassen sie schneller wachsen. Der Unterhalt wird zum Saisonstart fällig.
        </p>
      </div>
      <ol className="grid gap-1" aria-label="Ausbaustufen">
        {ACADEMY_LEVELS.map((l, i) => (
          <li
            key={l.name}
            aria-current={i === level ? 'step' : undefined}
            className={`rounded-xl px-3 py-2 text-sm ${i === level ? 'bg-club text-club-ink' : i < level ? 'bg-panel2' : 'bg-panel2 text-mut'}`}
          >
            <span className="block hyphens-auto break-words font-semibold">{l.name}</span>
            <span className="block text-xs num opacity-80">
              {l.capacity} Plätze{l.growth > 0 ? ` · +${l.growth.toLocaleString('de-DE')} Stärke/Saison` : ''} ·{' '}
              {l.upkeep > 0 ? `Unterhalt ${formatMoney(academyUpkeep(club, i))}/Saison` : 'kein Unterhalt'}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-sm num">
        Belegt: <b>{players}</b> von {def.capacity} Plätzen
        {players > def.capacity && <span className="text-loss"> – zu viele, bis wieder Platz ist, kommen keine Talente</span>}
      </p>
      <div className="flex flex-wrap gap-2">
        {next && (
          <Button disabled={cost > club.balance || game.gameOver} onClick={() => setFb(change(1))}>
            Ausbau {toAcademy(next)} · {formatMoney(cost)}
          </Button>
        )}
        {level > 0 && (
          <Button variant="ghost" onClick={() => setFb(change(-1))}>
            Zurückbauen
          </Button>
        )}
      </div>
      {next && cost > club.balance && <p className="text-xs text-mut">Für den Ausbau fehlen {formatMoney(cost - club.balance)}.</p>}
      {level === MAX_ACADEMY && <p className="text-xs text-mut">Voll ausgebaut.</p>}
      <Feedback fb={fb} />
    </Card>
  )
}

/** Stufe des Jugendscoutings */
function YouthScouting({ game }: { game: GameState }) {
  const setLevel = useGame((s) => s.setYouthScouting)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const club = teamById(game, game.userTeamId)
  const paid = youthScoutPaid(game)
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Jugendscouting</Title>
        <p className="mt-1 text-sm text-mut">
          Bessere Scouts finden stärkere Talente mit mehr Potenzial. Die Jahresgebühr wird zum Saisonstart fällig; bei einem Ausbau zahlst du jetzt die Differenz.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {youthScoutLabels(game).map((label, level) => {
          const fee = youthScoutFee(club, level)
          const active = game.youthScout === level
          return (
            <button
              key={label}
              aria-pressed={active}
              onClick={() => setFb(setLevel(level))}
              className={`min-h-14 rounded-xl px-3 py-2 text-left ${active ? 'bg-club text-club-ink' : 'bg-panel2 hover:bg-line'}`}
            >
              <div className="text-sm font-semibold">{label}</div>
              <div className={`text-xs num ${active ? '' : 'text-mut'}`}>{fee === 0 ? 'kostenlos' : `${formatMoney(fee)} pro Saison`}</div>
            </button>
          )
        })}
      </div>
      {paid > 0 && <p className="text-xs text-mut">In dieser Saison bezahlt: {formatMoney(paid)}</p>}
      <Feedback fb={fb} />
    </Card>
  )
}

/** Spiele der eigenen U19 mit Torschützen */
function YouthMatches({ game, teamId }: { game: GameState; teamId: string }) {
  const league = youthLeague(game)!
  const [open, setOpen] = useState<string | null>(null)
  const matches = league.matchdays.flat().filter((m) => m.homeId === teamId || m.awayId === teamId)
  if (matches.length === 0) return <Card><Empty>Noch keine Spiele angesetzt.</Empty></Card>
  return (
    <Card>
      <div className="grid gap-1">
        {matches.map((m, i) => (
          <div key={m.id}>
            <div className="px-3 pt-1 text-xs text-mut">{i + 1}. Spieltag</div>
            <MatchLine game={game} match={m} onClick={m.result?.events?.length ? () => setOpen(open === m.id ? null : m.id) : undefined} />
            {open === m.id && <YouthGoals game={game} match={m} />}
          </div>
        ))}
      </div>
    </Card>
  )
}

function YouthGoals({ game, match }: { game: GameState; match: Match }) {
  const goals = match.result?.events ?? []
  return (
    <ul className="grid gap-0.5 px-3 pb-2 text-sm">
      {goals.map((e, i) => {
        const p = e.playerId ? game.players[e.playerId] : undefined
        const name = p ? playerName(p) : teamById(game, e.side === 'home' ? match.homeId : match.awayId).shortName
        return (
          <li key={i} className={`flex gap-2 ${e.side === 'home' ? '' : 'justify-end text-right'}`}>
            <span className="w-8 text-mut num">{e.minute}.</span>
            <span>
              {e.score[0]}:{e.score[1]} {name}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

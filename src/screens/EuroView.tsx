import { useEffect, useRef, useState } from 'react'
import { Crest } from '../components/Crest'
import { LeagueTable, type TableZones } from '../components/LeagueTable'
import { MatchLine } from '../components/MatchLine'
import { Card, Empty, Tabs } from '../components/ui'
import { COUNTRY_NAMES } from '../data/europe'
import { involves } from '../engine/cup'
import { DIRECT, EURO_DATES, describeEuroResult, euroOf, euroResultText, euroTable, KO_NAMES, LEAGUE_DAYS, PLAYOFF_LAST } from '../engine/euro'
import { teamById } from '../engine/season'
import type { CupTie, EuroComp, EuroKind, EuroTie, GameState } from '../types'

const STAGES = ['Ligaphase', 'Play-offs', 'AF', 'VF', 'HF', 'Finale']

const ZONES: TableZones = {
  at: (place) => (place <= DIRECT ? 'auf' : place <= PLAYOFF_LAST ? 'relegation' : 'ab'),
  labels: { auf: 'Achtelfinale', relegation: 'Play-offs', ab: 'ausgeschieden' },
}

/** Termin als Text: "vor dem 4. Spieltag" */
function when(comp: EuroComp, i: number): string {
  const at = comp.at[i]
  return at === 0 ? 'vor dem 1. Spieltag' : `vor dem ${at + 1}. Spieltag`
}

/** Eigene Spiele zuerst, dann deutsche Vereine */
function byInterest(game: GameState) {
  const german = (id: string) => !teamById(game, id).country
  const score = (m: Pick<CupTie, 'homeId' | 'awayId'>) => (involves(m, game.userTeamId) ? 2 : german(m.homeId) || german(m.awayId) ? 1 : 0)
  return (a: Pick<CupTie, 'homeId' | 'awayId'>, b: Pick<CupTie, 'homeId' | 'awayId'>) => score(b) - score(a)
}

/** Europapokal: Wettbewerb wählen, Ligaphase und K.-o.-Runden ansehen */
export function EuroView({ game }: { game: GameState }) {
  const own = euroOf(game, game.userTeamId)
  const [kind, setKind] = useState<EuroKind | undefined>(own?.kind ?? game.euro[0]?.kind)
  const comp = game.euro.find((c) => c.kind === kind) ?? game.euro[0]
  if (!comp) {
    return (
      <Card>
        <Empty>Die europäischen Wettbewerbe beginnen mit der nächsten Saison.</Empty>
      </Card>
    )
  }
  return (
    <div className="grid gap-3">
      <label className="grid gap-1">
        <span className="sr-only">Wettbewerb</span>
        <select
          value={comp.kind}
          onChange={(e) => setKind(e.target.value as EuroKind)}
          className="min-h-11 max-w-full rounded-xl border border-line bg-panel px-3 text-base font-semibold"
        >
          {game.euro.map((c) => (
            <option key={c.kind} value={c.kind}>
              {c.name}
              {c === own ? ' (dein Wettbewerb)' : ''}
            </option>
          ))}
        </select>
      </label>
      <CompView key={comp.kind} game={game} comp={comp} isOwn={comp === own} />
    </div>
  )
}

function stageOf(comp: EuroComp): number {
  if (comp.current < LEAGUE_DAYS) return 0
  const d = EURO_DATES[Math.min(comp.current, EURO_DATES.length - 1)]
  return d.ko + 1
}

function CompView({ game, comp, isOwn }: { game: GameState; comp: EuroComp; isOwn: boolean }) {
  const [stage, setStage] = useState(stageOf(comp))
  const winner = comp.winnerId ? teamById(game, comp.winnerId) : null
  const status = isOwn ? euroResultText(game) : undefined
  const stillIn =
    !!status &&
    (status.endsWith('Ligaphase') || comp.ko.some((r) => r.some((t) => (t.seedId === game.userTeamId || t.otherId === game.userTeamId) && !t.winnerId)))
  const described = status ? describeEuroResult(status) : ''
  const ownStatus = !status
    ? null
    : stillIn
      ? `Dein Verein ist im Wettbewerb (${status.slice(status.indexOf(': ') + 2)}).`
      : `${described}${described.endsWith('!') ? '' : '.'}`
  const germans = comp.teamIds.filter((id) => !teamById(game, id).country)
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    el?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [stage])
  return (
    <div className="grid gap-3">
      {winner && (
        <Card className="flex items-center gap-3">
          <Crest team={winner} size={44} />
          <div className="min-w-0">
            <div className="text-xs text-mut">
              Sieger {comp.name} {game.season.label}
            </div>
            <div className="truncate font-display text-2xl font-bold leading-tight">{winner.name}</div>
          </div>
        </Card>
      )}
      {(ownStatus || !winner) && (
        <p className="text-sm text-mut">
          {ownStatus ?? `36 Vereine, ${germans.length} aus Deutschland: ${germans.map((id) => teamById(game, id).shortName).join(', ')}.`}
          {!winner && ' Prämien gibt es für Siege, Remis und jede erreichte Runde.'}
        </p>
      )}
      <div ref={strip} className="flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Runde">
        {STAGES.map((name, i) => {
          const now = stageOf(comp)
          return (
            <button
              key={name}
              role="tab"
              aria-selected={stage === i}
              onClick={() => setStage(i)}
              className={`min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold num ${stage === i ? 'bg-club text-club-ink' : i < now ? 'bg-panel text-ink' : i === now && !comp.winnerId ? 'bg-panel2 text-ink ring-1 ring-club' : 'bg-panel text-mut'}`}
            >
              {name}
            </button>
          )
        })}
      </div>
      {stage === 0 ? <LeaguePhase game={game} comp={comp} /> : <KoRound game={game} comp={comp} r={stage - 1} />}
    </div>
  )
}

function LeaguePhase({ game, comp }: { game: GameState; comp: EuroComp }) {
  const [view, setView] = useState<'tabelle' | 'spiele'>('tabelle')
  const [md, setMd] = useState(Math.min(LEAGUE_DAYS - 1, comp.current))
  const rows = euroTable(game, comp)
  const matches = (comp.league[md] ?? []).slice().sort(byInterest(game))
  return (
    <div className="grid gap-3">
      <Tabs<'tabelle' | 'spiele'>
        value={view}
        onChange={setView}
        options={[
          { id: 'tabelle', label: 'Tabelle' },
          { id: 'spiele', label: 'Spieltage' },
        ]}
      />
      {view === 'tabelle' ? (
        <Card className="px-2">
          <LeagueTable game={game} rows={rows} zones={ZONES} />
          <p className="px-2 pt-2 text-xs text-mut">Länder: {countries(game, comp)}</p>
        </Card>
      ) : (
        <>
          <div className="flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Spieltag">
            {comp.league.map((_, i) => (
              <button
                key={i}
                role="tab"
                aria-selected={md === i}
                onClick={() => setMd(i)}
                className={`min-h-11 min-w-11 shrink-0 rounded-xl px-2 text-sm font-semibold num ${md === i ? 'bg-club text-club-ink' : i < comp.current ? 'bg-panel text-ink' : 'bg-panel text-mut'}`}
              >
                {i + 1}.
              </button>
            ))}
          </div>
          <Card>
            <div className="mb-2 text-sm text-mut">
              {EURO_DATES[md].name} · {when(comp, md)}
            </div>
            <div className="grid gap-1">
              {matches.map((m) => (
                <MatchLine key={m.id} game={game} match={m} />
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  )
}

/** Länder im Wettbewerb mit Anzahl, z. B. "England 6, Spanien 5, …" */
function countries(game: GameState, comp: EuroComp): string {
  const count = new Map<string, number>()
  for (const id of comp.teamIds) {
    const c = teamById(game, id).country ?? 'GER'
    count.set(c, (count.get(c) ?? 0) + 1)
  }
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([c, n]) => `${COUNTRY_NAMES[c] ?? c} ${n}`)
    .join(', ')
}

function KoRound({ game, comp, r }: { game: GameState; comp: EuroComp; r: number }) {
  const ties = (comp.ko[r] ?? []).slice().sort((a, b) => byInterest(game)(pairOf(a), pairOf(b)))
  const final = r === KO_NAMES.length - 1
  const first = final ? EURO_DATES.length - 1 : LEAGUE_DAYS + 2 * r
  return (
    <Card>
      <div className="mb-2 text-sm text-mut">
        {KO_NAMES[r]} ·{' '}
        {final ? `${when(comp, first)} · neutraler Ort` : `Hinspiel ${when(comp, first)}, Rückspiel ${when(comp, first + 1)}`}
      </div>
      {ties.length === 0 ? (
        <Empty>Noch nicht ausgelost.</Empty>
      ) : (
        <div className="grid gap-3">
          {ties.map((t) => (
            <TieView key={t.id} game={game} tie={t} />
          ))}
        </div>
      )}
    </Card>
  )
}

function pairOf(t: EuroTie): Pick<CupTie, 'homeId' | 'awayId'> {
  return { homeId: t.seedId, awayId: t.otherId }
}

function TieView({ game, tie }: { game: GameState; tie: EuroTie }) {
  const [a, b] = tie.legs
  const note = (() => {
    if (!b || !a.result || !b.result) return undefined
    // Gesamtstand aus Sicht der Heimmannschaft des Rückspiels
    const home = b.result.homeGoals + a.result.awayGoals
    const away = b.result.awayGoals + a.result.homeGoals
    const pens = b.result.penalties ? ` · i. E. ${b.result.penalties[0]}:${b.result.penalties[1]}` : b.result.extraTime ? ' · n. V.' : ''
    return `Gesamt ${home}:${away}${pens}`
  })()
  const winner = tie.winnerId ? teamById(game, tie.winnerId) : null
  const own = tie.seedId === game.userTeamId || tie.otherId === game.userTeamId
  return (
    <div className={`grid gap-1 rounded-xl ${own ? 'ring-1 ring-club' : ''}`}>
      <MatchLine game={game} match={a} />
      {b && <MatchLine game={game} match={b} note={note} />}
      {winner && tie.legs.length > 1 && (
        <div className="px-3 pb-1 text-xs text-mut">
          Weiter: <span className={winner.id === game.userTeamId ? 'font-semibold text-club' : 'font-semibold text-ink'}>{winner.name}</span>
        </div>
      )}
    </div>
  )
}

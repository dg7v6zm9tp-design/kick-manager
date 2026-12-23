// Platzierungswahrscheinlichkeiten der eigenen Liga: Berechnung in Häppchen und Anzeige.
import { useEffect, useReducer, useState } from 'react'
import { chanceOf, FORECAST_RUNS, forecastSim, forecastZones, likelyPlace, percentText, type ForecastZone, type LeagueForecast } from '../engine/forecast'
import { leagueTable } from '../engine/table'
import { userLeague } from '../engine/query'
import type { GameState, Team } from '../types'
import { Crest } from './Crest'
import { Sheet } from './PlayerBits'
import { Button } from './ui'

/** Rechenzeit je Häppchen in Millisekunden */
const SLICE_MS = 12

const cache = new WeakMap<GameState, LeagueForecast>()

/** Prognose der restlichen Saison; null, solange gerechnet wird oder nichts mehr offen ist */
export function useForecast(game: GameState): LeagueForecast | null {
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  const done = game.seasonEnded || game.gameOver
  useEffect(() => {
    if (done || cache.has(game)) return
    let cancelled = false
    let timer = 0
    const sim = forecastSim(game)
    const step = () => {
      if (cancelled) return
      const t0 = performance.now()
      while (sim.done < FORECAST_RUNS && performance.now() - t0 < SLICE_MS) sim.add(10)
      if (sim.done < FORECAST_RUNS) timer = window.setTimeout(step, 0)
      else {
        cache.set(game, sim.result())
        rerender()
      }
    }
    timer = window.setTimeout(step, 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [game, done])
  return done ? null : (cache.get(game) ?? null)
}

const ZONE_STYLE: Record<ForecastZone, string> = {
  meister: 'bg-line text-ink',
  europa: 'bg-sky-400/15 text-ink',
  auf: 'bg-win/15 text-ink',
  relegation: 'bg-draw/15 text-ink',
  ab: 'bg-loss/15 text-ink',
}
const ZONE_MARK: Record<ForecastZone, string> = { meister: '★', europa: '◆', auf: '▲', relegation: '⇅', ab: '▼' }

const decimal = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 })

/** Chancen des eigenen Vereins als Kacheln (Zeichen + Text, nicht nur Farbe) */
export function OwnForecast({ game, fc, compact = false }: { game: GameState; fc: LeagueForecast; compact?: boolean }) {
  const league = userLeague(game)
  const own = game.userTeamId
  const zones = forecastZones(league.level, league.teamIds.length)
  const likely = likelyPlace(fc, own)
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-1.5">
        {zones.map((z) => (
          <span key={z.zone} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm ${ZONE_STYLE[z.zone]}`}>
            <span aria-hidden>{ZONE_MARK[z.zone]}</span>
            {z.label} <b className="num">{percentText(chanceOf(fc, own, z.places))}</b>
          </span>
        ))}
      </div>
      {!compact && (
        <p className="text-sm text-mut num">
          Ø Endplatz <b className="text-ink">{decimal(fc.avgPlace[own])}</b> · am wahrscheinlichsten Platz <b className="text-ink">{likely}</b> (
          {percentText(fc.places[own][likely - 1])}) · Ø {Math.round(fc.avgPoints[own])} Punkte
        </p>
      )}
    </div>
  )
}

/** Abschnitt in der Saisonvorschau: eigene Chancen und Zugang zur ganzen Liga */
export function ForecastSection({ game, compact = false }: { game: GameState; compact?: boolean }) {
  const fc = useForecast(game)
  const [open, setOpen] = useState(false)
  if (game.seasonEnded || game.gameOver) return null
  return (
    <div className="grid gap-2 rounded-xl bg-panel2 p-3">
      <div className="text-sm font-semibold">Platzierungschancen</div>
      {fc ? (
        <>
          <OwnForecast game={game} fc={fc} compact={compact} />
          {!compact && (
            <Button variant="ghost" className="bg-panel" onClick={() => setOpen(true)}>
              Chancen aller Vereine
            </Button>
          )}
          {open && <ForecastSheet game={game} fc={fc} onClose={() => setOpen(false)} />}
        </>
      ) : (
        <p className="text-sm text-mut" role="status">
          Prognose wird berechnet …
        </p>
      )}
    </div>
  )
}

/** Kurzfassung unter der Tabelle der Übersicht */
export function ForecastLine({ game }: { game: GameState }) {
  const fc = useForecast(game)
  if (game.seasonEnded || game.gameOver) return null
  return (
    <div className="grid gap-1.5 border-t border-line px-2 pt-3">
      <span className="text-xs text-mut">Deine Chancen laut Prognose</span>
      {fc ? (
        <OwnForecast game={game} fc={fc} compact />
      ) : (
        <span className="text-sm text-mut" role="status">
          Prognose wird berechnet …
        </span>
      )}
    </div>
  )
}

function ForecastInfo({ fc }: { fc: LeagueForecast }) {
  return (
    <details className="text-sm text-mut">
      <summary className="min-h-11 cursor-pointer py-2">Wie entsteht die Prognose?</summary>
      <p>
        Die restliche Saison ({fc.open} offene Spiele) wird {fc.runs.toLocaleString('de-DE')}-mal durchgespielt – ausgehend von der aktuellen Tabelle, mit der
        Stärke jeder Mannschaft und etwas Schwankung für Form, Verletzungen und Transfers (je weniger Spiele offen sind, desto weniger). Die Prozente sagen, wie
        oft ein Verein auf einem Platz landete. Nach jedem Spieltag wird neu gerechnet.
      </p>
    </details>
  )
}

/** Alle Vereine: erwartete Tabelle mit Zonen-Chancen und Verteilung über die Plätze */
function ForecastSheet({ game, fc, onClose }: { game: GameState; fc: LeagueForecast; onClose: () => void }) {
  const league = userLeague(game)
  const size = league.teamIds.length
  const zones = forecastZones(league.level, size)
  // höchstens drei Spalten: Meister, Europapokal bzw. Aufstieg, Abstieg
  const columns = zones.filter((z) => z.zone !== 'relegation').slice(0, 3)
  const current = new Map(leagueTable(game, league).map((r, i) => [r.teamId, i + 1]))
  const order = [...fc.teamIds].sort((a, b) => fc.avgPlace[a] - fc.avgPlace[b])
  const team = (id: string) => game.teams.find((t) => t.id === id)!
  const [expanded, setExpanded] = useState<string | null>(game.userTeamId)
  return (
    <Sheet onClose={onClose} title={<h3 className="font-display text-2xl font-bold leading-tight">Platzierungschancen</h3>}>
      <p className="mb-2 text-sm text-mut">Sortiert nach dem erwarteten Endplatz (Ø aller Simulationen). Tippe auf einen Verein für alle Plätze.</p>
      <div className="grid grid-cols-[1.5rem_minmax(0,1fr)_repeat(var(--cols),2.9rem)] items-end gap-x-1 border-b border-line pb-1 text-[11px] text-mut" style={{ ['--cols' as string]: columns.length }}>
        <span>#</span>
        <span>Verein · Verteilung</span>
        {columns.map((z) => (
          <span key={z.zone} className="text-right leading-tight">
            <span aria-hidden>{ZONE_MARK[z.zone]} </span>
            {z.label}
          </span>
        ))}
      </div>
      <ul className="grid">
        {order.map((id, i) => (
          <li key={id} className={`border-b border-line ${id === game.userTeamId ? 'bg-club/10' : ''}`}>
            <button
              className="grid w-full grid-cols-[1.5rem_minmax(0,1fr)_repeat(var(--cols),2.9rem)] items-center gap-x-1 py-1.5 text-left text-sm"
              style={{ ['--cols' as string]: columns.length }}
              aria-expanded={expanded === id}
              onClick={() => setExpanded(expanded === id ? null : id)}
            >
              <span className="text-xs text-mut num">{i + 1}.</span>
              <span className="grid min-w-0 gap-1">
                <TeamName team={team(id)} own={id === game.userTeamId} now={current.get(id)} />
                <Strip dist={fc.places[id]} level={league.level} />
              </span>
              {columns.map((z) => (
                <span key={z.zone} className="text-right text-xs num">
                  {percentText(chanceOf(fc, id, z.places))}
                </span>
              ))}
            </button>
            {expanded === id && <Distribution game={game} fc={fc} teamId={id} />}
          </li>
        ))}
      </ul>
      <ForecastInfo fc={fc} />
    </Sheet>
  )
}

function TeamName({ team, own, now }: { team: Team; own: boolean; now?: number }) {
  return (
    <span className={`flex min-w-0 items-center gap-1.5 ${own ? 'font-bold' : ''}`}>
      <Crest team={team} size={18} />
      <span className="truncate">{team.shortName}</span>
      {now !== undefined && <span className="shrink-0 text-[11px] font-normal text-mut num">jetzt {now}.</span>}
    </span>
  )
}

/** Verteilung über alle Plätze als Streifen: je heller, desto wahrscheinlicher (Zahlen beim Aufklappen) */
function Strip({ dist, level }: { dist: number[]; level: number }) {
  const zones = forecastZones(level, dist.length)
  const zoneAt = (place: number) => zones.find((z) => z.zone !== 'meister' && z.zone !== 'europa' && z.places.includes(place))?.zone
  return (
    <span className="flex h-2.5 gap-px" aria-hidden>
      {dist.map((q, i) => {
        const z = zoneAt(i + 1)
        return (
          <span
            key={i}
            className="flex-1 rounded-[2px]"
            style={{
              background: q > 0 ? `rgb(56 189 248 / ${Math.min(1, 0.12 + Math.sqrt(q / 0.4) * 0.88)})` : 'var(--color-line)',
              boxShadow: z === 'auf' ? 'inset 0 -2px 0 var(--color-win)' : z === 'ab' ? 'inset 0 -2px 0 var(--color-loss)' : z === 'relegation' ? 'inset 0 -2px 0 var(--color-draw)' : undefined,
            }}
          />
        )
      })}
    </span>
  )
}

/** Aufgeklappt: jeder Platz mit Balken und Prozent */
function Distribution({ game, fc, teamId }: { game: GameState; fc: LeagueForecast; teamId: string }) {
  const league = userLeague(game)
  const zones = forecastZones(league.level, league.teamIds.length)
  const dist = fc.places[teamId]
  const max = Math.max(...dist)
  const zoneLabel = (place: number) => zones.find((z) => z.zone !== 'meister' && z.zone !== 'europa' && z.places.includes(place))
  return (
    <div className="grid gap-1 pb-3 pl-7 pr-1">
      <p className="text-xs text-mut num">
        Ø Endplatz {decimal(fc.avgPlace[teamId])} · Ø {Math.round(fc.avgPoints[teamId])} Punkte
        {zones
          .filter((z) => z.zone === 'relegation')
          .map((z) => ` · Relegation ${percentText(chanceOf(fc, teamId, z.places))}`)
          .join('')}
      </p>
      <table className="w-full text-xs num">
        <caption className="sr-only">Wahrscheinlichkeit je Endplatz</caption>
        <tbody>
          {dist.map((q, i) =>
            q >= 0.005 ? (
              <tr key={i}>
                <th scope="row" className="w-[4.5rem] whitespace-nowrap py-0.5 text-left font-normal text-mut">
                  Platz {i + 1}
                  {zoneLabel(i + 1) && <span aria-hidden> {ZONE_MARK[zoneLabel(i + 1)!.zone]}</span>}
                </th>
                <td className="py-0.5">
                  <span className="block h-2 rounded-r bg-sky-400" style={{ width: `${Math.max(2, (q / max) * 100)}%` }} />
                </td>
                <td className="w-12 py-0.5 text-right">{percentText(q)}</td>
              </tr>
            ) : null,
          )}
        </tbody>
      </table>
      <p className="text-[11px] text-mut">Plätze unter 0,5 % sind ausgeblendet.</p>
    </div>
  )
}

// Ligaprognose: Monte-Carlo-Simulation der restlichen Saison der eigenen Liga.
// Jeder Lauf startet bei der aktuellen Tabelle (mit Punktabzügen) und spielt alle
// offenen Spiele per Schnellsimulation (quickScore) aus der Mannschaftsstärke.
// Damit spätere Veränderungen (Form, Verletzungen, Transfers) nicht ausgeblendet
// werden, schwankt die Stärke jedes Vereins je Lauf etwas – umso mehr, je mehr
// Saison noch zu spielen ist. Ergebnis: Wahrscheinlichkeit jedes Endplatzes.
import type { GameState, League } from '../types'
import { GERMAN_SLOTS } from './euro'
import { quickScore } from './quicksim'
import { userLeague } from './query'
import { createRng } from './rng'
import { leagueTable } from './table'
import { teamRating, zoneOf } from './world'

/** Läufe für die Prognose (Standardfehler ≈ 1,6 Prozentpunkte bei 50 %) */
export const FORECAST_RUNS = 1000
/** Schwankung der Stärke je Lauf zu Saisonbeginn (Standardabweichung), am Ende 0 */
export const FORECAST_SPREAD = 2

export interface LeagueForecast {
  runs: number
  /** Vereine in der Reihenfolge der aktuellen Tabelle */
  teamIds: string[]
  /** Wahrscheinlichkeit je Endplatz (Index 0 = Platz 1), Summe 1 */
  places: Record<string, number[]>
  /** Erwarteter Endplatz */
  avgPlace: Record<string, number>
  /** Erwartete Punkte am Saisonende */
  avgPoints: Record<string, number>
  /** noch offene Spiele der Liga */
  open: number
}

/** Laufende Simulation: Läufe lassen sich in Häppchen hinzufügen (für die Oberfläche) */
export interface ForecastSim {
  /** bisher gerechnete Läufe */
  readonly done: number
  /** fügt `count` Läufe hinzu */
  add(count: number): void
  /** Ergebnis aus den bisherigen Läufen */
  result(): LeagueForecast
}

/** Bereitet die Simulation der restlichen Saison einer Liga vor (verändert nichts) */
export function forecastSim(state: GameState, league: League = userLeague(state)): ForecastSim {
  const table = leagueTable(state, league)
  const ids = table.map((r) => r.teamId)
  const n = ids.length
  const index = new Map(ids.map((id, i) => [id, i]))
  const basePts = table.map((r) => r.points)
  const baseGd = table.map((r) => r.goalDiff)
  const baseGf = table.map((r) => r.goalsFor)
  const rating = ids.map((id) => teamRating(state, id))
  const fixtures: [number, number][] = []
  let total = 0
  for (const md of league.matchdays) {
    for (const m of md) {
      total++
      if (m.result) continue
      const h = index.get(m.homeId)
      const a = index.get(m.awayId)
      if (h !== undefined && a !== undefined) fixtures.push([h, a])
    }
  }
  const counts = ids.map(() => new Array<number>(n).fill(0))
  const pointsSum = new Array<number>(n).fill(0)
  const open = fixtures.length
  const spread = total > 0 ? FORECAST_SPREAD * (open / total) : 0
  const rng = createRng(`forecast:${state.seed}:${state.season.number}:${league.id}:${league.played}:${open}`)
  const pts = new Int32Array(n)
  const gd = new Int32Array(n)
  const gf = new Int32Array(n)
  const form = new Float64Array(n)
  const order = ids.map((_, i) => i)
  // Gleichstand nach Punkten, Tordifferenz und Toren: Reihenfolge wie in der Tabelle (Name)
  const nameRank = new Int32Array(n)
  const names = new Map(state.teams.map((t) => [t.id, t.name]))
  ;[...ids.keys()].sort((a, b) => (names.get(ids[a]) ?? '').localeCompare(names.get(ids[b]) ?? '', 'de')).forEach((i, r) => (nameRank[i] = r))
  let done = 0

  const once = () => {
    for (let i = 0; i < n; i++) {
      pts[i] = basePts[i]
      gd[i] = baseGd[i]
      gf[i] = baseGf[i]
      form[i] = spread > 0 ? rng.normal(0, spread) : 0
    }
    for (const [h, a] of fixtures) {
      const [hg, ag] = quickScore(rng, rating[h] + form[h], rating[a] + form[a])
      gf[h] += hg
      gf[a] += ag
      gd[h] += hg - ag
      gd[a] += ag - hg
      if (hg > ag) pts[h] += 3
      else if (hg < ag) pts[a] += 3
      else {
        pts[h]++
        pts[a]++
      }
    }
    order.sort((x, y) => pts[y] - pts[x] || gd[y] - gd[x] || gf[y] - gf[x] || nameRank[x] - nameRank[y])
    for (let p = 0; p < n; p++) counts[order[p]][p]++
    for (let i = 0; i < n; i++) pointsSum[i] += pts[i]
    done++
  }

  return {
    get done() {
      return done
    },
    add(count: number) {
      for (let k = 0; k < count; k++) once()
    },
    result(): LeagueForecast {
      const runs = Math.max(1, done)
      const places: Record<string, number[]> = {}
      const avgPlace: Record<string, number> = {}
      const avgPoints: Record<string, number> = {}
      ids.forEach((id, i) => {
        places[id] = counts[i].map((c) => c / runs)
        avgPlace[id] = places[id].reduce((s, q, p) => s + q * (p + 1), 0)
        avgPoints[id] = pointsSum[i] / runs
      })
      return { runs: done, teamIds: ids, places, avgPlace, avgPoints, open }
    },
  }
}

/** Simuliert die restliche Saison einer Liga `runs`-mal (verändert nichts) */
export function forecastLeague(state: GameState, league: League = userLeague(state), runs = FORECAST_RUNS): LeagueForecast {
  const sim = forecastSim(state, league)
  sim.add(runs)
  return sim.result()
}

export type ForecastZone = 'meister' | 'europa' | 'auf' | 'relegation' | 'ab'

export interface ZoneChance {
  zone: ForecastZone
  label: string
  /** Plätze dieser Zone (1-basiert) */
  places: number[]
}

/** Zonen der Liga, für die sich Chancen lohnen: Meister, Europapokal (1. Liga), Aufstieg, Relegation, Abstieg */
export function forecastZones(level: number, size: number): ZoneChance[] {
  const all = Array.from({ length: size }, (_, i) => i + 1)
  const out: ZoneChance[] = [{ zone: 'meister', label: 'Meister', places: [1] }]
  if (level === 1) out.push({ zone: 'europa', label: 'Meisterpokal', places: all.filter((p) => p <= GERMAN_SLOTS.meister) })
  const up = all.filter((p) => zoneOf(level, size, p) === 'auf')
  if (up.length) out.push({ zone: 'auf', label: 'Aufstieg', places: up })
  const rel = all.filter((p) => zoneOf(level, size, p) === 'relegation')
  if (rel.length) out.push({ zone: 'relegation', label: 'Relegation', places: rel })
  const down = all.filter((p) => zoneOf(level, size, p) === 'ab')
  if (down.length) out.push({ zone: 'ab', label: 'Abstieg', places: down })
  return out
}

/** Wahrscheinlichkeit, dass ein Verein auf einem der Plätze landet */
export function chanceOf(fc: LeagueForecast, teamId: string, places: number[]): number {
  const dist = fc.places[teamId]
  if (!dist) return 0
  return places.reduce((s, p) => s + (dist[p - 1] ?? 0), 0)
}

/** Wahrscheinlichster Endplatz (bei Gleichstand der bessere) */
export function likelyPlace(fc: LeagueForecast, teamId: string): number {
  const dist = fc.places[teamId] ?? []
  let best = 0
  for (let p = 1; p < dist.length; p++) if (dist[p] > dist[best]) best = p
  return best + 1
}

/** Prozent für die Anzeige: „< 1 %“ statt 0 bei kleinen, aber möglichen Chancen */
export function percentText(q: number): string {
  if (q <= 0) return '0 %'
  if (q >= 1) return '100 %'
  if (q < 0.01) return '< 1 %'
  if (q > 0.99) return '> 99 %'
  return `${Math.round(q * 100)} %`
}

// Saisonvorschau: Zum Saisonstart tippen "die Experten" die Tabelle der eigenen Liga
// (nach Mannschaftsstärke mit etwas Zufall), nennen Favoriten, Abstiegskandidaten und
// einen Geheimtipp. Die Prognose wird gespeichert und während und nach der Saison mit
// der Tabelle verglichen.
import type { GameState, Player, SeasonPreview } from '../types'
import { squadOf, userLeague } from './query'
import { createRng } from './rng'
import { leagueTable } from './table'
import { teamRating, zoneOf } from './world'

/** Anzahl der Favoriten */
export const FAVOURITES = 3

/** Luft nach oben eines Kaders: Ø Potenzial der 14 größten Talente minus Ø Stärke der besten 14 */
export function upside(squad: Pick<Player, 'strength' | 'potential'>[]): number {
  if (squad.length < 11) return 0
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const pot = avg([...squad].sort((a, b) => b.potential - a.potential).slice(0, 14).map((p) => p.potential))
  const str = avg([...squad].sort((a, b) => b.strength - a.strength).slice(0, 14).map((p) => p.strength))
  return pot - str
}

/** Abstiegskandidaten: so viele wie feste Abstiegsplätze, mindestens 2, höchstens 4 */
export function dangerCount(level: number, size: number): number {
  let down = 0
  for (let place = 1; place <= size; place++) if (zoneOf(level, size, place) === 'ab') down++
  return Math.min(4, Math.max(2, down))
}

/** Kandidaten für den Geheimtipp: getippt hinter den Favoriten und mit Abstand zur Abstiegszone */
export function tipPool(order: string[], danger: number): string[] {
  return order.slice(FAVOURITES + 1, Math.max(FAVOURITES + 2, order.length - danger - 2))
}

/** Prognose für die eigene Liga der laufenden Saison (verändert nichts) */
export function makePreview(state: GameState): SeasonPreview {
  const league = userLeague(state)
  const rng = createRng(`preview:${state.seed}:${state.season.number}:${league.id}`)
  const score = new Map(league.teamIds.map((id) => [id, teamRating(state, id) + rng.normal(0, 1.5)]))
  const order = [...league.teamIds].sort((a, b) => score.get(b)! - score.get(a)! || a.localeCompare(b))
  const danger = dangerCount(league.level, order.length)
  // Geheimtipp: im Mittelfeld getippt, aber mit der meisten Luft nach oben
  const middle = tipPool(order, danger)
  let tip: string | null = null
  let best = 0
  for (const id of middle) {
    const u = upside(squadOf(state, id))
    if (u > best + 0.001) {
      best = u
      tip = id
    }
  }
  return { season: state.season.number, leagueId: league.id, order, danger, tip }
}

/** Gespeicherte Prognose der laufenden Saison; fehlt sie (ältere Spielstände), wird sie nachträglich erstellt */
export function previewOf(state: GameState): { preview: SeasonPreview; late: boolean } {
  const league = userLeague(state)
  const p = state.preview
  if (p && p.season === state.season.number && p.leagueId === league.id && p.order.every((id) => league.teamIds.includes(id))) return { preview: p, late: false }
  return { preview: makePreview(state), late: true }
}

export interface PreviewRow {
  teamId: string
  predicted: number
  actual: number
  /** positiv = besser als getippt */
  diff: number
}

export interface PreviewReview {
  rows: PreviewRow[]
  /** mittlere Abweichung in Plätzen */
  avgError: number
  /** genau getroffene Plätze */
  exact: number
  /** Meister bzw. Tabellenführer war unter den Favoriten */
  favouriteHit: boolean
  /** Abstiegskandidaten, die unten stehen */
  dangerHits: number
  /** Platz des Geheimtipps (getippt, aktuell) */
  tip: PreviewRow | null
  user: PreviewRow | null
  verdict: string
}

/** Vergleich der Prognose mit der Tabelle (null vor dem ersten Spieltag) */
export function reviewPreview(state: GameState, preview: SeasonPreview): PreviewReview | null {
  const league = userLeague(state)
  if (league.played === 0) return null
  const table = leagueTable(state, league)
  const actual = new Map(table.map((r, i) => [r.teamId, i + 1]))
  const rows: PreviewRow[] = preview.order
    .filter((id) => actual.has(id))
    .map((id, i) => ({ teamId: id, predicted: i + 1, actual: actual.get(id)!, diff: i + 1 - actual.get(id)! }))
  const size = table.length
  const avgError = rows.reduce((s, r) => s + Math.abs(r.diff), 0) / Math.max(1, rows.length)
  const favourites = new Set(preview.order.slice(0, FAVOURITES))
  const bottom = new Set(table.slice(size - preview.danger).map((r) => r.teamId))
  const byId = (id: string | null) => rows.find((r) => r.teamId === id) ?? null
  const verdict =
    avgError < 2 ? 'Die Experten lagen erstaunlich gut.' : avgError < 3 ? 'Die Experten lagen ordentlich.' : avgError < 4.5 ? 'Die Experten lagen eher daneben.' : 'Die Experten lagen kräftig daneben.'
  return {
    rows,
    avgError,
    exact: rows.filter((r) => r.diff === 0).length,
    favouriteHit: favourites.has(table[0].teamId),
    dangerHits: preview.order.slice(size - preview.danger).filter((id) => bottom.has(id)).length,
    tip: byId(preview.tip),
    user: byId(state.userTeamId),
    verdict,
  }
}

/** Meldung zum Saisonstart */
export function previewNews(state: GameState, preview: SeasonPreview): string {
  const name = (id: string) => state.teams.find((t) => t.id === id)?.name ?? id
  const place = preview.order.indexOf(state.userTeamId) + 1
  const tip = preview.tip ? ` Geheimtipp: ${name(preview.tip)}.` : ''
  return `Saisonvorschau: Die Experten sehen ${name(preview.order[0])} als Favoriten und ${name(state.userTeamId)} auf Platz ${place}.${tip}`
}

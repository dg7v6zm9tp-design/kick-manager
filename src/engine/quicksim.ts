// Schnellsimulation für Ligen ohne ausgespielte Kader: Tore aus der
// Stärkedifferenz (Poisson), abgestimmt auf die Match-Engine.
import type { GameState, League } from '../types'
import type { Rng } from './rng'
import { teamRating } from './world'

/** Erwartete Tore bei gleich starken Teams */
export const HOME_GOALS = 1.5
export const AWAY_GOALS = 1.2
/** Einfluss eines Stärkepunkts auf die erwarteten Tore */
export const RATING_K = 0.023

export function poisson(rng: Rng, lambda: number): number {
  const limit = Math.exp(-lambda)
  let k = 0
  let p = rng.random()
  while (p > limit && k < 15) {
    k++
    p *= rng.random()
  }
  return k
}

/** Ergebnis eines Spiels aus den Stärken (Heim, Gast); share < 1 für Verlängerungen */
export function quickScore(rng: Rng, home: number, away: number, neutral = false, share = 1): [number, number] {
  const d = home - away
  const h = (neutral ? (HOME_GOALS + AWAY_GOALS) / 2 : HOME_GOALS) * share
  const a = (neutral ? (HOME_GOALS + AWAY_GOALS) / 2 : AWAY_GOALS) * share
  return [poisson(rng, h * Math.exp(RATING_K * d)), poisson(rng, a * Math.exp(-RATING_K * d))]
}

/** Elfmeterschießen: fünf Schützen je Team, danach K.-o. Nie unentschieden. */
export function penaltyShootout(rng: Rng, a: number, b: number): [number, number] {
  const pa = 0.75 + (a - b) * 0.002
  const pb = 0.75 + (b - a) * 0.002
  let ga = 0
  let gb = 0
  for (let i = 0; i < 5; i++) {
    if (rng.chance(pa)) ga++
    // vorzeitig entschieden?
    if (ga > gb + (5 - i) || gb > ga + (4 - i)) return [ga, gb]
    if (rng.chance(pb)) gb++
    if (ga > gb + (4 - i) || gb > ga + (4 - i)) return [ga, gb]
  }
  while (ga === gb) {
    const sa = rng.chance(pa)
    const sb = rng.chance(pb)
    if (sa) ga++
    if (sb) gb++
  }
  return [ga, gb]
}

/** Stärken aller Vereine einer Liga (einmal berechnet) */
export function ratingsOf(state: Pick<GameState, 'players' | 'teams'>, teamIds: string[]): Map<string, number> {
  return new Map(teamIds.map((id) => [id, teamRating(state, id)]))
}

/**
 * Spielt eine Liga schnell bis zum Spieltag `target` (Anzahl gespielter Spieltage).
 * Verändert die Liga.
 */
export function advanceLeague(state: Pick<GameState, 'players' | 'teams'>, league: League, target: number, rng: Rng): void {
  const end = Math.min(target, league.matchdays.length)
  if (league.played >= end) return
  const ratings = ratingsOf(state, league.teamIds)
  while (league.played < end) {
    for (const m of league.matchdays[league.played]) {
      if (m.result) continue
      const [homeGoals, awayGoals] = quickScore(rng, ratings.get(m.homeId) ?? 40, ratings.get(m.awayId) ?? 40)
      m.result = { homeGoals, awayGoals }
    }
    league.played++
  }
}

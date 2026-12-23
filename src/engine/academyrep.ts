// Ruf der Akademie: steigt mit erfolgreichen Eigengewächsen und Jugendtiteln,
// sinkt ohne Erfolge langsam bis auf den Grundwert der Ausbaustufe (plus
// Abteilungen). Ein guter Ruf bringt beim Sichtungstag mehr und bessere
// Kandidaten, die seltener zu anderen Vereinen gehen.
import type { GameState } from '../types'
import { academyLevel, academyRep, activeDepts, baseRep } from './academy'
import { teamById } from './query'
import { leagueTable } from './table'
import { YOUTH_GROUPS, youthIdOf, youthLeague } from './youth'
import { cupReputation } from './youthcups'

/** Einsätze, ab denen ein Eigengewächs als Stammkraft zählt */
export const REP_REGULAR = 10
const TITLE_GAIN = { U19: 5, U17: 3, U15: 2 } as const

/** Grundwert ohne Erfolge: Ausbaustufe und Abteilungen */
export function repFloor(state: Pick<GameState, 'teams' | 'leagues' | 'userTeamId'>): number {
  return baseRep(academyLevel(state)) + 3 * activeDepts(state).length
}

export interface RepUpdate {
  delta: number
  reasons: string[]
}

/**
 * Zum Saisonwechsel (vor der Entwicklung, solange Statistik und Jugendtabellen
 * der alten Saison noch stehen): Ruf der eigenen Akademie neu bewerten.
 */
export function rateAcademy(state: GameState): RepUpdate {
  const club = teamById(state, state.userTeamId)
  const before = academyRep(state)
  const reasons: string[] = []
  let gain = 0
  const add = (n: number, why: string) => {
    if (n <= 0) return
    gain += n
    reasons.push(why)
  }
  const season = state.season.number
  const homegrown = Object.values(state.players).filter((p) => p.homegrown === club.id)
  // Eigengewächse, die bei den Profis regelmäßig spielen
  const regulars = homegrown.filter((p) => p.teamId === club.id && p.stats.apps >= REP_REGULAR)
  add(Math.min(10, regulars.length * 2), regulars.length === 1 ? 'ein Eigengewächs spielt regelmäßig' : `${regulars.length} Eigengewächse spielen regelmäßig`)
  // Nationalspieler aus der eigenen Jugend
  const intl = homegrown.filter((p) => p.intl?.last?.season === season && p.intl.last.level === 'A')
  add(Math.min(9, intl.length * 3), intl.length === 1 ? 'ein Eigengewächs ist Nationalspieler' : `${intl.length} Eigengewächse sind Nationalspieler`)
  // gute Verkäufe
  const sales = (state.graduates?.[club.id] ?? []).filter((g) => g.sold?.season === season && g.sold.fee >= 500_000)
  add(Math.min(6, sales.length * 3), sales.length === 1 ? 'ein Eigengewächs teuer verkauft' : `${sales.length} Eigengewächse teuer verkauft`)
  // Jugendtitel und Spitzenplätze
  for (const g of YOUTH_GROUPS) {
    const league = youthLeague(state, g)
    if (!league || league.played === 0) continue
    const table = leagueTable(state, league, league.played)
    const place = table.findIndex((r) => r.teamId === youthIdOf(club.id, g)) + 1
    if (place === 1) add(TITLE_GAIN[g], `${g} ist Meister`)
    else if (place > 0 && place <= 3) add(1, `${g} auf Platz ${place}`)
  }
  // Titel und weite Wege in Pokal, Endrunde und Junioren-Meisterpokal
  for (const r of cupReputation(state)) add(r.n, r.why)
  // ohne Erfolge sinkt der Ruf bis zum Grundwert, darunter steigt er zu ihm hin
  const floor = repFloor(state)
  let drift = 0
  if (before > floor) drift = -Math.min(4, before - floor)
  else if (before < floor) drift = Math.min(5, floor - before)
  const after = Math.max(0, Math.min(100, Math.round(before + gain + drift)))
  club.academyRep = after
  if (drift < 0 && gain === 0) reasons.push('keine Erfolge der Akademie')
  if (drift > 0) reasons.push('Ausbau und Abteilungen')
  return { delta: after - before, reasons }
}

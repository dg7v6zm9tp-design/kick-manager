// Jugendakademie: Die Ausbaustufe des Vereins bestimmt, wie viele Talente
// (13–18 Jahre, Jahrgänge U15, U17, U19) im Nachwuchs Platz haben, wie viele
// Kandidaten zum Sichtungstag kommen und wie schnell sie sich entwickeln. Ausbau kostet einmalig, jede Stufe hat
// einen jährlichen Unterhalt. Beides skaliert mit der Wirtschaftskraft.
import type { GameState, Team } from '../types'
import { book } from './finance'
import { leagueById, teamById } from './query'
import type { Rng } from './rng'
import { roundMoney } from './value'

export interface AcademyLevel {
  name: string
  /** grammatisches Geschlecht des Namens (für „die/das“, „zur/zum“) */
  feminine: boolean
  /** Plätze für Talente in allen drei Jahrgängen */
  capacity: number
  /** Kandidaten beim Sichtungstag (ohne Jugendscouting) */
  candidates: number
  /** einmalige Baukosten als Anteil der Wirtschaftskraft */
  build: number
  /** Unterhalt je Saison als Anteil der Wirtschaftskraft */
  upkeep: number
  /** zusätzliche Stärkepunkte je Saison für Talente (Bruchteil = Chance auf einen weiteren) */
  growth: number
}

export const ACADEMY_LEVELS: AcademyLevel[] = [
  { name: 'Jugendabteilung', feminine: true, capacity: 36, candidates: 6, build: 0, upkeep: 0, growth: 0 },
  { name: 'Nachwuchszentrum', feminine: false, capacity: 45, candidates: 9, build: 0.05, upkeep: 0.005, growth: 0.4 },
  { name: 'Leistungszentrum', feminine: false, capacity: 54, candidates: 12, build: 0.1, upkeep: 0.01, growth: 0.8 },
  { name: 'Nachwuchsleistungszentrum', feminine: false, capacity: 64, candidates: 16, build: 0.18, upkeep: 0.02, growth: 1.2 },
  { name: 'Jugendakademie', feminine: true, capacity: 75, candidates: 20, build: 0.3, upkeep: 0.03, growth: 1.6 },
]
export const MAX_ACADEMY = ACADEMY_LEVELS.length - 1

/** „die Jugendakademie“ / „das Leistungszentrum“ */
export function theAcademy(l: AcademyLevel): string {
  return `${l.feminine ? 'die' : 'das'} ${l.name}`
}

/** „zur Jugendakademie“ / „zum Leistungszentrum“ */
export function toAcademy(l: AcademyLevel): string {
  return `${l.feminine ? 'zur' : 'zum'} ${l.name}`
}

/** „der Jugendakademie“ / „des Leistungszentrums“ */
export function ofAcademy(l: AcademyLevel): string {
  return l.feminine ? `der ${l.name}` : `des ${l.name}s`
}

/** Mindestbetrag für einen Ausbau (kleine Vereine) */
export const MIN_BUILD_COST = 2_000

/** Ausbaustufe, die ein Verein der Spielklasse mitbringt */
export function defaultAcademy(level: number): number {
  if (level <= 2) return 3
  if (level === 3) return 2
  if (level === 4) return 1
  return 0
}

/** Ausbaustufe der Jugendakademie eines Vereins (Standard nach Spielklasse, solange nichts festgelegt ist) */
export function academyLevel(state: Pick<GameState, 'teams' | 'leagues' | 'userTeamId'>, teamId = state.userTeamId): number {
  const team = teamById(state, teamId)
  if (team.academy !== undefined) return Math.max(0, Math.min(MAX_ACADEMY, team.academy))
  return defaultAcademy(leagueById(state, team.leagueId)?.level ?? 10)
}

export function academyCapacity(level: number): number {
  return ACADEMY_LEVELS[Math.max(0, Math.min(MAX_ACADEMY, level))].capacity
}

/** Kosten für den Ausbau auf Stufe `to` */
export function academyBuildCost(team: Team, to: number): number {
  const def = ACADEMY_LEVELS[to]
  if (!def || def.build === 0) return 0
  return Math.max(MIN_BUILD_COST, roundMoney(team.economy * def.build))
}

/** Unterhalt je Saison auf Stufe `level` */
export function academyUpkeep(team: Team, level: number): number {
  const def = ACADEMY_LEVELS[level]
  if (!def || def.upkeep === 0) return 0
  return roundMoney(team.economy * def.upkeep)
}

/** Zusätzliche Entwicklung eines Talents in einer Saison (ganze Stärkepunkte) */
export function academyGrowth(level: number, rng: Rng): number {
  const g = ACADEMY_LEVELS[level]?.growth ?? 0
  const whole = Math.floor(g)
  const frac = g - whole
  return whole + (frac > 0 && rng.chance(frac) ? 1 : 0)
}

/** Zu Saisonbeginn: Unterhalt der Akademie buchen. Gibt eine Meldung zurück, wenn das Geld nicht reicht. */
export function payAcademyUpkeep(state: GameState): string | null {
  const team = teamById(state, state.userTeamId)
  const level = academyLevel(state)
  const cost = academyUpkeep(team, level)
  if (cost <= 0) return null
  const def = ACADEMY_LEVELS[level]
  const paid = -book(state, team.id, -cost, 'akademie', `Unterhalt ${ofAcademy(def)}`, 0)
  return paid < cost ? `Der Unterhalt ${ofAcademy(def)} ist nur teilweise bezahlt – das Konto ist leer.` : null
}

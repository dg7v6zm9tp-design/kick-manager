// Anlagen des Vereins neben Stadion und Jugendakademie: Trainingsgelände und
// Fanshop. Jede Anlage hat fünf Stufen (0–4); Ausbau kostet einmalig, jede
// Stufe hat einen Unterhalt je Saison. Beides skaliert mit der Wirtschaftskraft.
// Die Stufe gehört zum Verein (Team.facilities), Vereine bringen eine Stufe
// nach Spielklasse mit.
import type { FacilityKind, GameState, Team } from '../types'
import { MIN_BUILD_COST } from './academy'
import { fansOf, FAN_NEUTRAL } from './fans'
import { book, sideShopBonus } from './finance'
import { leagueById, newsItem, teamById, userLeague } from './query'
import type { TransferResult } from './transfers'
import { formatMoney, roundMoney } from './value'
import { addMilestone } from './milestones'

export interface FacilityStage {
  name: string
  /** einmalige Baukosten als Anteil der Wirtschaftskraft */
  build: number
  /** Unterhalt je Saison als Anteil der Wirtschaftskraft */
  upkeep: number
}

export interface TrainingStage extends FacilityStage {
  /** Faktor auf die Trainingswirkung (Form, Talentförderung) */
  training: number
  /** Faktor auf das Verletzungsrisiko */
  injury: number
  /** Chance je Ligaspieltag auf +1 Stärke für Spieler bis 21 mit Luft nach oben */
  growth: number
}

export interface ShopStage extends FacilityStage {
  /** Fanartikel-Umsatz je Saison als Anteil der Wirtschaftskraft (bei Stimmung 60) */
  sales: number
}

export const TRAINING_GROUND: TrainingStage[] = [
  { name: 'Ascheplatz', build: 0, upkeep: 0, training: 1, injury: 1, growth: 0 },
  { name: 'Rasenplatz mit Flutlicht', build: 0.04, upkeep: 0.004, training: 1.15, injury: 0.94, growth: 0.004 },
  { name: 'Trainingszentrum', build: 0.08, upkeep: 0.008, training: 1.3, injury: 0.88, growth: 0.008 },
  { name: 'Profi-Trainingszentrum', build: 0.15, upkeep: 0.015, training: 1.45, injury: 0.82, growth: 0.012 },
  { name: 'Hightech-Campus', build: 0.25, upkeep: 0.025, training: 1.6, injury: 0.76, growth: 0.016 },
]

export const FAN_SHOP: ShopStage[] = [
  { name: 'Verkaufsstand', build: 0, upkeep: 0, sales: 0.005 },
  { name: 'Fanshop', build: 0.04, upkeep: 0.005, sales: 0.03 },
  { name: 'Fanshop mit Onlineshop', build: 0.08, upkeep: 0.01, sales: 0.06 },
  { name: 'Fanwelt', build: 0.14, upkeep: 0.015, sales: 0.095 },
  { name: 'Megastore', build: 0.22, upkeep: 0.02, sales: 0.13 },
]

export const FACILITY_LABEL: Record<FacilityKind, string> = { training: 'Trainingsgelände', shop: 'Fanshop' }
export const MAX_FACILITY = 4

export function facilityStages(kind: FacilityKind): FacilityStage[] {
  return kind === 'training' ? TRAINING_GROUND : FAN_SHOP
}

/** Stufe, die ein Verein der Spielklasse mitbringt */
export function defaultFacility(kind: FacilityKind, level: number): number {
  if (kind === 'training') return level <= 2 ? 3 : level === 3 ? 2 : level <= 5 ? 1 : 0
  return level <= 2 ? 2 : level <= 4 ? 1 : 0
}

/** Stufe einer Anlage (Standard nach Spielklasse, solange nichts festgelegt ist) */
export function facilityLevel(state: Pick<GameState, 'teams' | 'leagues' | 'userTeamId'>, kind: FacilityKind, teamId = state.userTeamId): number {
  const team = teamById(state, teamId)
  const own = team.facilities?.[kind]
  if (own !== undefined) return Math.max(0, Math.min(MAX_FACILITY, own))
  return defaultFacility(kind, leagueById(state, team.leagueId)?.level ?? 10)
}

/** Kosten für den Ausbau auf Stufe `to` */
export function facilityBuildCost(team: Team, kind: FacilityKind, to: number): number {
  const def = facilityStages(kind)[to]
  if (!def || def.build === 0) return 0
  return Math.max(MIN_BUILD_COST, roundMoney(team.economy * def.build))
}

/** Unterhalt je Saison auf Stufe `level` */
export function facilityUpkeep(team: Team, kind: FacilityKind, level: number): number {
  const def = facilityStages(kind)[level]
  if (!def || def.upkeep === 0) return 0
  return roundMoney(team.economy * def.upkeep)
}

export function facilityBlocker(state: GameState, kind: FacilityKind): string | null {
  if (state.gameOver) return 'Ohne Verein lässt sich nichts ausbauen.'
  const level = facilityLevel(state, kind)
  if (level >= MAX_FACILITY) return `${FACILITY_LABEL[kind]}: schon voll ausgebaut.`
  const team = teamById(state, state.userTeamId)
  const cost = facilityBuildCost(team, kind, level + 1)
  if (cost > team.balance) return `Für den Ausbau fehlen ${formatMoney(cost - team.balance)}.`
  return null
}

/** Anlage um eine Stufe ausbauen (sofort fertig) */
export function upgradeFacility(prev: GameState, kind: FacilityKind): TransferResult {
  const blocker = facilityBlocker(prev, kind)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const team = teamById(state, state.userTeamId)
  const next = facilityLevel(state, kind) + 1
  const def = facilityStages(kind)[next]
  const cost = facilityBuildCost(team, kind, next)
  if (cost > 0) book(state, team.id, -cost, 'anlagen', `Ausbau ${FACILITY_LABEL[kind]}: ${def.name}`)
  team.facilities = { ...team.facilities, [kind]: next }
  const text = `${FACILITY_LABEL[kind]} ausgebaut: ${def.name}.`
  state.news.push(newsItem(state, text, 'info'))
  addMilestone(state, { kind: 'verein', title: `${FACILITY_LABEL[kind]}: ${def.name}`, weight: 1 })
  return { state, outcome: 'angenommen', message: `${text} Kosten ${formatMoney(cost)}.` }
}

/** Anlage um eine Stufe zurückbauen: spart Unterhalt ab der nächsten Saison, kein Geld zurück */
export function downgradeFacility(prev: GameState, kind: FacilityKind): TransferResult {
  if (prev.gameOver) return { state: prev, outcome: 'fehler', message: 'Ohne Verein lässt sich nichts zurückbauen.' }
  const level = facilityLevel(prev, kind)
  if (level <= 0) return { state: prev, outcome: 'fehler', message: 'Kleiner geht es nicht.' }
  const state = structuredClone(prev)
  const team = teamById(state, state.userTeamId)
  team.facilities = { ...team.facilities, [kind]: level - 1 }
  return { state, outcome: 'angenommen', message: `${FACILITY_LABEL[kind]} zurückgebaut: ${facilityStages(kind)[level - 1].name}.` }
}

/** Zu Saisonbeginn: Unterhalt beider Anlagen buchen. Meldung, wenn das Geld nicht reicht. */
export function payFacilityUpkeep(state: GameState): string | null {
  const team = teamById(state, state.userTeamId)
  let short = false
  for (const kind of ['training', 'shop'] as FacilityKind[]) {
    const level = facilityLevel(state, kind)
    const cost = facilityUpkeep(team, kind, level)
    if (cost <= 0) continue
    const paid = -book(state, team.id, -cost, 'anlagen', `Unterhalt ${FACILITY_LABEL[kind]}`, 0)
    if (paid < cost) short = true
  }
  return short ? 'Der Unterhalt der Anlagen ist nur teilweise bezahlt – das Konto ist leer.' : null
}

// ---------------------------------------------------------------- Wirkung

export function trainingStage(state: Pick<GameState, 'teams' | 'leagues' | 'userTeamId'>): TrainingStage {
  return TRAINING_GROUND[facilityLevel(state, 'training')]
}

/** Faktor der Fanstimmung auf den Fanartikel-Umsatz (Stimmung 60 = 1) */
export function shopMoodFactor(state: Pick<GameState, 'fans'>): number {
  const f = fansOf(state)
  return Math.max(0.5, Math.min(1.4, 1 + (f.mood - FAN_NEUTRAL) / 100)) * (f.protest ? 0.85 : 1)
}

/** Fanartikel-Umsatz je Heimspiel der Liga */
export function shopSalesPerGame(state: GameState): number {
  const team = teamById(state, state.userTeamId)
  const rounds = userLeague(state).matchdays.length
  const homeGames = Math.max(1, Math.ceil(rounds / 2))
  const rate = FAN_SHOP[facilityLevel(state, 'shop')].sales
  // Der Ausrüster bringt zusätzlichen Umsatz
  return roundMoney((team.economy * rate * shopMoodFactor(state) * (1 + sideShopBonus(state))) / homeGames)
}

/** Nach einem Heimspiel der Liga: Fanartikel verkaufen */
export function bookShopSales(state: GameState, opponent: string): void {
  if (state.gameOver) return
  const amount = shopSalesPerGame(state)
  if (amount > 0) book(state, state.userTeamId, amount, 'fanartikel', `Fanartikel gegen ${opponent}`)
}

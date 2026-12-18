// Potenzial und Scouting: Das Potenzial eigener Spieler (inkl. U19) ist bekannt,
// bei allen anderen nur eine Schätzspanne. Ein Scout-Bericht (kostet Geld,
// dauert zwei Spieltage) verrät den genauen Wert.
import type { GameState, Player } from '../types'
import { book } from './finance'
import { hashSeed } from './rng'
import { teamById } from './query'
import type { TransferResult } from './transfers'
import { estimateHalfWidth, scoutDuration, scoutSlots } from './staff'
import { roundMoney } from './value'
import { youthIdOf } from './youth'

/** Spieltage bis zum Bericht */
export const SCOUT_DURATION = 2
/** gleichzeitig laufende Aufträge */
export const MAX_SCOUTS = 3
/** halbe Breite der Schätzspanne */
export const ESTIMATE_HALF_WIDTH = 8

export interface PotentialView {
  /** genauer Wert bekannt */
  exact: boolean
  value: number
  /** Schätzspanne (bei exact: lo = hi = value) */
  lo: number
  hi: number
  /** laufender Auftrag: fertig nach so vielen gespielten Spieltagen */
  pendingAt?: number
}

/** Kennen wir das Potenzial? Eigene Spieler, U19, fertige Scout-Berichte, Spieler ab 29 */
export function knowsPotential(state: Pick<GameState, 'userTeamId' | 'scouting' | 'season'>, p: Player): boolean {
  if (p.teamId === state.userTeamId || p.teamId === youthIdOf(state.userTeamId)) return true
  if (p.age >= 29) return true
  const r = state.scouting[p.id]
  return !!r && reportReady(state, r)
}

export function reportReady(state: Pick<GameState, 'season'>, r: { readyAt: number; season: number }): boolean {
  return r.season < state.season.number || state.season.played >= r.readyAt
}

/**
 * Potenzial aus Sicht des eigenen Vereins. Die Schätzspanne ist je Spieler fest
 * (verschoben um bis zu 6 Punkte) und enthält immer den wahren Wert.
 */
export function potentialView(state: Pick<GameState, 'userTeamId' | 'scouting' | 'season'> & Partial<Pick<GameState, 'staff' | 'gameOver'>>, p: Player): PotentialView {
  if (knowsPotential(state, p)) return { exact: true, value: p.potential, lo: p.potential, hi: p.potential }
  const offset = (hashSeed(`pot:${p.id}`) % 13) - 6
  const half = estimateHalfWidth(ESTIMATE_HALF_WIDTH, scoutLevel(state))
  // Mit dem Chefscout wird die Spanne enger und ihr Zentrum rückt näher an den wahren Wert
  const shifted = p.potential + Math.round((offset * half) / ESTIMATE_HALF_WIDTH)
  const lo = Math.max(p.strength, shifted - half)
  const hi = Math.min(99, Math.max(lo, shifted + half))
  const r = state.scouting[p.id]
  return { exact: false, value: Math.round((lo + hi) / 2), lo, hi, ...(r ? { pendingAt: r.readyAt } : {}) }
}

/** Stufe des Chefscouts (ohne Spielstand mit Trainerstab 0) */
function scoutLevel(state: Partial<Pick<GameState, 'staff' | 'gameOver'>>): number {
  return state.gameOver ? 0 : (state.staff?.scout?.level ?? 0)
}

/** Anzeige, z. B. "78" oder "62–78" */
export function potentialText(v: PotentialView): string {
  return v.exact || v.lo === v.hi ? `${v.value}` : `${v.lo}–${v.hi}`
}

/** Kosten eines Scout-Auftrags */
export function scoutFee(state: GameState): number {
  const team = teamById(state, state.userTeamId)
  return Math.max(100, roundMoney(team.salaryBudget * 0.002))
}

/** Laufende (noch nicht fertige) Aufträge */
export function runningScouts(state: GameState): string[] {
  return Object.entries(state.scouting)
    .filter(([, r]) => !reportReady(state, r))
    .map(([id]) => id)
}

/** Warum gerade kein Scout geschickt werden kann (oder null) */
export function scoutBlocker(state: GameState, p: Player): string | null {
  if (state.gameOver) return 'Ohne Verein gibt es keine Scouts.'
  if (knowsPotential(state, p)) return 'Das Potenzial ist bereits bekannt.'
  if (state.scouting[p.id]) return 'Der Scout ist schon unterwegs.'
  const slots = scoutSlots(MAX_SCOUTS, scoutLevel(state))
  if (runningScouts(state).length >= slots) return `Höchstens ${slots} Scouts gleichzeitig unterwegs.`
  if (teamById(state, state.userTeamId).balance < scoutFee(state)) return 'Dafür fehlt das Geld.'
  return null
}

/** Scout losschicken: Bericht nach zwei Spieltagen (in der Sommerpause zur neuen Saison) */
export function startScouting(prev: GameState, playerId: string): TransferResult {
  const p = prev.players[playerId]
  if (!p) return { state: prev, outcome: 'fehler', message: 'Spieler nicht gefunden.' }
  const blocker = scoutBlocker(prev, p)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const fee = scoutFee(state)
  book(state, state.userTeamId, -fee, 'scouting', `Scout-Bericht: ${p.firstName} ${p.lastName}`)
  const days = scoutDuration(SCOUT_DURATION, scoutLevel(state))
  state.scouting[playerId] = { readyAt: state.season.played + days, season: state.season.number }
  return {
    state,
    outcome: 'angenommen',
    message: `Ein Scout beobachtet ${p.firstName} ${p.lastName}. Der Bericht kommt ${days === 1 ? 'nach dem nächsten Spieltag' : `in ${days} Spieltagen`}.`,
  }
}

/** Fertige Berichte als Meldung zustellen (nach jedem Spieltag) */
export function deliverScoutReports(state: GameState): void {
  for (const [id, r] of Object.entries(state.scouting)) {
    if (r.delivered || !reportReady(state, r)) continue
    r.delivered = true
    const p = state.players[id]
    if (!p) continue
    const gap = p.potential - p.strength
    const verdict = gap >= 15 ? 'großes Talent' : gap >= 8 ? 'noch Luft nach oben' : gap >= 3 ? 'kaum noch Steigerung' : 'am Limit'
    state.news.push({
      id: `n${state.nextId++}`,
      season: state.season.number,
      matchday: state.season.played,
      kind: 'transfer',
      text: `Scout-Bericht ${p.firstName} ${p.lastName}: Stärke ${p.strength}, Potenzial ${p.potential} – ${verdict}.`,
    })
  }
}

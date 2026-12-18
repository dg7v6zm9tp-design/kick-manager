// Gehaltsbudget umschichten: Geld vom Konto ins Gehaltsbudget oder ungenutztes
// Budget als Vorschuss aufs Konto. Beides gilt bis Saisonende und wird über die
// restlichen Ligaspieltage verrechnet, sodass unterm Strich kein Geld entsteht:
// - Konto → Budget: Die zusätzlichen Gehälter für den Rest der Saison werden jetzt
//   bezahlt (Gehaltstopf). Je Spieltag fließt der Anteil zurück aufs Konto, aus dem
//   die Gehälter abgebucht werden – ungenutztes Budget kommt so wieder zurück.
// - Budget → Konto: Der ungenutzte Teil des Budgets bis Saisonende kommt sofort aufs
//   Konto (Vorschuss), dafür sinkt der Gehaltsrahmen, und je Spieltag wird der
//   Anteil wieder abgebucht.
// Fernsehgeld, Prämien und Mitarbeiterkosten hängen weiter am Gehaltsbudget allein.
// Zur neuen Saison verfällt die Umschichtung.
import type { GameState } from '../types'
import { book, payroll, salaryCap } from './finance'
import { teamById, userLeague } from './query'
import type { TransferResult } from './transfers'
import { formatMoney } from './value'

/** Höchstens so viel darf zusätzlich ins Budget (Anteil des Gehaltsbudgets) */
export const MAX_SHIFT_UP = 0.5

export interface ShiftLimits {
  /** größte mögliche Aufstockung (Jahresbetrag) */
  up: number
  /** größter möglicher Vorschuss (Jahresbetrag) */
  down: number
  /** noch ausstehende Ligaspieltage */
  remaining: number
  rounds: number
  /** Grund, warum gerade nichts geht */
  blocked: string | null
}

/** Spielraum der Umschichtung in dieser Saison */
export function shiftLimits(state: GameState): ShiftLimits {
  const team = teamById(state, state.userTeamId)
  const rounds = Math.max(1, userLeague(state).matchdays.length)
  const remaining = Math.max(0, rounds - state.season.played)
  const none = (blocked: string): ShiftLimits => ({ up: 0, down: 0, remaining, rounds, blocked })
  if (state.gameOver) return none('Ohne Verein lässt sich nichts umschichten.')
  if (state.seasonEnded || remaining === 0) return none('Die Saison ist gespielt – zur neuen Saison geht es wieder.')
  const share = remaining / rounds
  const byBoard = Math.max(0, team.salaryBudget * MAX_SHIFT_UP - state.budgetShift)
  const byMoney = team.balance / share
  const up = Math.floor(Math.max(0, Math.min(byBoard, byMoney)))
  const down = Math.floor(Math.max(0, salaryCap(state, team) - payroll(state, team.id)))
  return { up, down, remaining, rounds, blocked: null }
}

/** Anteil einer Umschichtung je Ligaspieltag (ganze Euro) */
export function shiftPart(amount: number, rounds: number): number {
  return Math.round(Math.abs(amount) / Math.max(1, rounds))
}

/**
 * Was eine Umschichtung um `amount` (Jahresbetrag, + = ins Budget) jetzt kostet bzw.
 * bringt: genau der Anteil je Spieltag mal die restlichen Spieltage.
 */
export function shiftNow(limits: Pick<ShiftLimits, 'remaining' | 'rounds'>, amount: number): number {
  return shiftPart(amount, limits.rounds) * limits.remaining
}

/**
 * Gehaltsbudget umschichten: amount > 0 stockt das Budget vom Konto auf,
 * amount < 0 zahlt ungenutztes Budget als Vorschuss aus.
 */
export function shiftBudget(prev: GameState, amount: number): TransferResult {
  const limits = shiftLimits(prev)
  const fail = (message: string): TransferResult => ({ state: prev, outcome: 'fehler', message })
  if (limits.blocked) return fail(limits.blocked)
  const value = Math.round(Math.abs(amount))
  if (!Number.isFinite(amount) || value <= 0) return fail('Wähle einen Betrag.')
  const now = shiftNow(limits, value)
  if (amount > 0 && value > limits.up) {
    const team = teamById(prev, prev.userTeamId)
    return fail(now > team.balance ? 'Dafür reicht der Kontostand nicht.' : `Der Vorstand erlaubt höchstens ${Math.round(MAX_SHIFT_UP * 100)} % mehr Gehaltsbudget.`)
  }
  if (amount < 0 && value > limits.down) return fail('So viel Gehaltsbudget ist nicht frei – die laufenden Gehälter brauchen es.')
  const state = structuredClone(prev)
  const id = state.userTeamId
  if (amount > 0) {
    book(state, id, -now, 'umbuchung', `Ins Gehaltsbudget umgeschichtet (+${formatMoney(value)} pro Saison)`)
    state.budgetShift += value
  } else {
    book(state, id, now, 'umbuchung', `Vorschuss aus dem Gehaltsbudget (−${formatMoney(value)} pro Saison)`)
    state.budgetShift -= value
  }
  const cap = salaryCap(state, teamById(state, id))
  const message =
    amount > 0
      ? `Gehaltsbudget um ${formatMoney(value)} aufgestockt, vom Konto gehen jetzt ${formatMoney(now)} ab. Neues Budget: ${formatMoney(cap)}.`
      : `${formatMoney(now)} Vorschuss aufs Konto, das Gehaltsbudget sinkt um ${formatMoney(value)} auf ${formatMoney(cap)}.`
  return { state, outcome: 'angenommen', message }
}

/** Verrechnung nach jedem Ligaspieltag des eigenen Vereins (verändert state) */
export function settleBudgetShift(state: GameState): void {
  if (!state.budgetShift) return
  const part = shiftPart(state.budgetShift, userLeague(state).matchdays.length)
  if (part === 0) return
  if (state.budgetShift > 0) book(state, state.userTeamId, part, 'umbuchung', 'Gehaltstopf: Anteil der umgeschichteten Gehälter')
  else book(state, state.userTeamId, -part, 'umbuchung', 'Verrechnung des Vorschusses aus dem Gehaltsbudget')
}

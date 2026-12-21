// Gehaltsbudget über die Saisons: Spielraum beim Start, Wachstum durch Erfolg und
// Überschuss, dazu die Vorschau aufs Budget der neuen Saison, gegen die Verlängerungen
// nach dem letzten Spieltag geprüft werden (die Planungshilfe steht in wageplan.ts).
// Fernsehgeld, Prämien und Mitarbeiterkosten hängen am Gehaltsbudget – ein größeres
// Budget bedeutet also auch mehr Einnahmen. Deshalb wächst es nur mit Erfolg und
// Gewinn, nicht schon dadurch, dass es ausgegeben wird.
import type { GameState, SeasonSummary } from '../types'
import { leagueById, teamById, userLeague } from './query'
import { roundMoney } from './value'
import { budgetFor, levelDef } from './world'

/** Spielraum beim Karrierestart, Vereinswechsel und Aufstieg: Budget so weit über den Gehältern */
export const START_HEADROOM = 1.25
/** Zu jeder neuen Saison liegt das Budget mindestens so weit über den Gehältern */
export const MIN_HEADROOM = 1.05
/**
 * … und wächst höchstens bis so weit über die Gehälter: Ungenutztes Budget türmt
 * sich nicht auf (es brächte sonst über Fernsehgeld und Überschuss immer mehr Budget).
 */
export const MAX_HEADROOM = 1.5
/** Saisonziel erreicht bzw. verfehlt */
export const GOAL_MET_RAISE = 0.1
export const GOAL_MISSED_CUT = 0.02
/** Meisterschaft der eigenen Liga */
export const TITLE_RAISE = 0.05
/** Pokalsieg (DFB- oder Verbandspokal) */
export const CUP_RAISE = 0.05
/** Europapokal: Teilnahme, K.-o.-Runde erreicht, Titel */
export const EURO_RAISE = { start: 0.03, ko: 0.05, sieger: 0.1 } as const
/** Anteil des Saisonüberschusses, der dauerhaft ins Budget fließt */
export const PROFIT_SHARE = 0.3
/** … höchstens dieser Anteil des bisherigen Budgets */
export const PROFIT_CAP = 0.15

export interface BudgetRaise {
  label: string
  /** Anteil des bisherigen Budgets (+0,1 = +10 %) */
  share: number
}

/**
 * Erfolgsboni zur neuen Saison aus der Saisonbilanz. Nach einem Aufstieg zählt
 * das Saisonziel nicht extra – der Aufstieg hebt das Budget ohnehin kräftig.
 */
export function successRaises(summary: Pick<SeasonSummary, 'objectiveMet' | 'place' | 'cup' | 'euro'>, promoted = false): BudgetRaise[] {
  const out: BudgetRaise[] = []
  if (!promoted) out.push(summary.objectiveMet ? { label: 'Saisonziel erreicht', share: GOAL_MET_RAISE } : { label: 'Saisonziel verfehlt', share: -GOAL_MISSED_CUT })
  if (summary.place === 1) out.push({ label: 'Meisterschaft', share: TITLE_RAISE })
  if (summary.cup?.endsWith(': Sieger')) out.push({ label: 'Pokalsieg', share: CUP_RAISE })
  if (summary.euro) {
    const stage = summary.euro.slice(summary.euro.lastIndexOf(': ') + 2)
    if (stage === 'Sieger') out.push({ label: 'Europapokalsieg', share: EURO_RAISE.sieger })
    else if (stage.startsWith('Ligaphase')) out.push({ label: 'Europapokal', share: EURO_RAISE.start })
    else out.push({ label: 'Europapokal: K.-o.-Runde', share: EURO_RAISE.ko })
  }
  return out
}

/** Überschuss einer Saison: alle Einnahmen minus alle Ausgaben, ohne Umschichtungen */
export function seasonSurplus(state: Pick<GameState, 'ledger' | 'season'>, season = state.season.number): number {
  let sum = 0
  for (const e of state.ledger) if (e.season === season && e.kind !== 'umbuchung') sum += e.amount
  return sum
}

/** Was vom Überschuss ins Budget fließt: 30 %, höchstens 15 % des Budgets, nichts bei Schulden */
export function profitRaise(state: Pick<GameState, 'ledger' | 'season' | 'debt'>, budget: number, season = state.season.number): number {
  if ((state.debt ?? 0) > 0) return 0
  const surplus = seasonSurplus(state, season)
  if (surplus <= 0) return 0
  return roundMoney(Math.min(surplus * PROFIT_SHARE, budget * PROFIT_CAP))
}

export interface BudgetStep {
  budget: number
  /** Bausteine für die Meldung (Betrag in Euro) */
  parts: { label: string; amount: number }[]
}

const sum = (parts: BudgetStep['parts']) => parts.reduce((s, p) => s + p.amount, 0)
/** Runden wie roundMoney, aber mit Vorzeichen (roundMoney schneidet Negatives ab) */
const roundSigned = (x: number) => Math.sign(x) * roundMoney(Math.abs(x))

/** Erfolgsboni (auf das bisherige Budget) und Überschussanteil als Bausteine */
function raiseParts(budget: number, raises: BudgetRaise[], profit: number): BudgetStep['parts'] {
  const parts = raises.map((r) => ({ label: r.label, amount: roundSigned(budget * r.share) }))
  if (profit > 0) parts.push({ label: 'Anteil am Überschuss', amount: profit })
  return parts
}

/**
 * Budget der neuen Saison, wenn der Verein in seiner Liga bleibt: Erfolgsboni plus
 * Anteil am Überschuss, mindestens 5 % und höchstens 50 % über den Gehältern
 * (ein schon höheres Budget wächst nicht weiter, sinkt aber auch nicht deswegen).
 */
export function budgetAfterSeason(budget: number, pay: number, raises: BudgetRaise[], profit: number): BudgetStep {
  const parts = raiseParts(budget, raises, profit)
  const next = budget + sum(parts)
  const ceiling = Math.max(budget, pay * MAX_HEADROOM)
  if (next > ceiling) parts.push({ label: `gedeckelt (höchstens ${Math.round((MAX_HEADROOM - 1) * 100)} % über den Gehältern)`, amount: roundSigned(ceiling - next) })
  return { budget: roundMoney(Math.max(pay * MIN_HEADROOM, Math.min(next, ceiling))), parts }
}

/**
 * Budget nach einem Aufstieg: Sprung auf `jump` (mindestens 25 % mehr), dazu
 * Erfolgsboni ohne Saisonziel und Überschussanteil – ohne Deckel.
 */
export function budgetAfterPromotion(budget: number, jump: number, raises: BudgetRaise[], profit: number): BudgetStep {
  const parts = [{ label: 'Aufstieg', amount: roundSigned(jump - budget) }, ...raiseParts(budget, raises, profit)]
  return { budget: roundMoney(budget + sum(parts)), parts }
}

/** Meldung zum neuen Budget, z. B. "Saisonziel erreicht +1,2 Mio. €, Pokalsieg +…" */
export function describeRaises(parts: BudgetStep['parts'], fmt: (n: number) => string): string {
  return parts
    .filter((p) => p.amount !== 0)
    .map((p) => `${p.label} ${p.amount > 0 ? '+' : '−'}${fmt(Math.abs(p.amount))}`)
    .join(', ')
}

// ---------------------------------------------------------------- neue Saison

/** Auf- oder Abstieg des eigenen Vereins (null = bleibt in seiner Klasse) */
export type SeasonMove = 'auf' | 'ab' | null

export interface NextBudgetInput {
  /** bisheriges Gehaltsbudget */
  before: number
  /** Gehälter, an denen sich das neue Budget ausrichtet */
  pay: number
  move: SeasonMove
  summary: Pick<SeasonSummary, 'objectiveMet' | 'place' | 'cup' | 'euro'>
  /** Anteil am Überschuss (profitRaise) */
  profit: number
  /** Klasse der neuen Saison (nach Auf- oder Abstieg) */
  level: number
}

/**
 * Budget der neuen Saison für den eigenen Verein, der Verein bleibt derselbe:
 * nach dem Abstieg 70 % (mindestens das Budget eines Spitzenteams der neuen
 * Klasse), nach dem Aufstieg der Sprung in die neue Klasse, sonst Erfolg und
 * Überschuss mit Boden und Deckel (budgetAfterSeason).
 */
export function nextSeasonBudget({ before, pay, move, summary, profit, level }: NextBudgetInput): BudgetStep {
  const [low, high] = levelDef(level).strength
  if (move === 'ab') return { budget: roundMoney(Math.max(budgetFor(high), before * 0.7)), parts: [] }
  if (move === 'auf') {
    const jump = Math.max(pay * START_HEADROOM, before * 1.25, budgetFor(low + 2))
    return budgetAfterPromotion(before, jump, successRaises(summary, true), profit)
  }
  return budgetAfterSeason(before, pay, successRaises(summary, false), profit)
}

/**
 * Gehälter der kommenden Saison: eigene Spieler mit weiterlaufendem Vertrag und
 * verliehene, die zurückkehren. Wer ausläuft und Leihspieler anderer Vereine
 * zählen nicht mehr; `without` lässt einen Spieler weg (den, der gerade verlängert).
 */
export function nextSeasonPayroll(state: Pick<GameState, 'players' | 'userTeamId'>, without?: string): number {
  const userId = state.userTeamId
  let sum = 0
  for (const p of Object.values(state.players)) {
    if (p.id === without || p.contractYears <= 0) continue
    const own = p.teamId === userId && !p.loan
    const back = p.loan?.fromId === userId
    if (own || back) sum += p.salary
  }
  return sum
}

export interface NextSeasonView {
  /** bisheriges Gehaltsbudget */
  before: number
  /** Gehälter der kommenden Saison (ohne `without`) */
  payroll: number
  /** voraussichtliches Budget – die Platzierungsprämie ist noch nicht eingerechnet */
  budget: number
  parts: BudgetStep['parts']
  move: SeasonMove
  level: number
}

/**
 * Vorschau auf die neue Saison, solange der Saisonabschluss vorliegt: Damit prüft
 * der Verein Verlängerungen nach dem letzten Spieltag gegen den Kader und das
 * Budget, mit denen er in die neue Saison geht. Die Gehälter zählen dabei höchstens
 * bis zum bisherigen Budget – Verlängerungen heben die Vorschau also nicht immer
 * weiter an. null während der Saison, nach einem Vereinswechsel oder Rauswurf.
 */
export function nextSeasonView(state: GameState, without?: string): NextSeasonView | null {
  if (!state.seasonEnded || state.gameOver) return null
  const summary = state.history[state.history.length - 1]
  if (!summary || summary.teamId !== state.userTeamId) return null
  const team = teamById(state, state.userTeamId)
  const before = team.salaryBudget
  const next = nextSeasonPayroll(state, without)
  const target = state.transition?.moves[team.id]
  const level = (target ? leagueById(state, target) : undefined)?.level ?? userLeague(state).level
  const move = state.transition?.userMove ?? null
  const profit = move === 'ab' ? 0 : profitRaise(state, before)
  const step = nextSeasonBudget({ before, pay: Math.min(next, before), move, summary, profit, level })
  return { before, payroll: next, budget: step.budget, parts: step.parts, move, level }
}

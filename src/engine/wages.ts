// Wirtschaftskraft des eigenen Vereins über die Saisons (team.economy): Maßstab für
// Fernsehgeld, Prämien, Fanartikel und Kosten – und damit für den Kaderetat (etat.ts).
// Sie wächst mit Erfolg und mit der Klasse, nicht dadurch, dass Geld ausgegeben wird;
// Gewinne bleiben auf dem Konto und vergrößern dort den Spielraum im Finanzplan.
// Dazu die Vorschau auf die neue Saison nach dem letzten Spieltag (Verlängerungen
// und Finanzplan rechnen damit; die Gehaltsplanung steht in wageplan.ts).
import type { GameState, SeasonSummary } from '../types'
import { leagueById, teamById, userLeague } from './query'
import { roundMoney } from './value'
import { budgetFor, levelDef } from './world'

/** Wirtschaftskraft beim Karrierestart und Vereinswechsel: so weit über den Gehältern */
export const START_HEADROOM = 1.25
/** Saisonziel erreicht bzw. verfehlt */
export const GOAL_MET_RAISE = 0.1
export const GOAL_MISSED_CUT = 0.02
/** Meisterschaft der eigenen Liga */
export const TITLE_RAISE = 0.05
/** Pokalsieg (DFB- oder Verbandspokal) */
export const CUP_RAISE = 0.05
/** Europapokal: Teilnahme, K.-o.-Runde erreicht, Titel */
export const EURO_RAISE = { start: 0.03, ko: 0.05, sieger: 0.1 } as const
/** Aufstieg: mindestens so viel mehr Wirtschaftskraft */
export const PROMOTION_RAISE = 0.25
/** Abstieg: so viel bleibt (mindestens das Niveau eines Spitzenteams der neuen Klasse) */
export const RELEGATION_KEEP = 0.7
/** Obergrenze je Klasse: Wirtschaftskraft eines Vereins, der so viel stärker ist als die Spitze der Klasse */
export const CAP_ABOVE_TOP = 4

export interface BudgetRaise {
  label: string
  /** Anteil der bisherigen Wirtschaftskraft (+0,1 = +10 %) */
  share: number
}

/**
 * Erfolgsboni zur neuen Saison aus der Saisonbilanz. Nach einem Aufstieg zählt
 * das Saisonziel nicht extra – der Aufstieg hebt die Wirtschaftskraft ohnehin kräftig.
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

/** Überschuss einer Saison: alle Einnahmen minus alle Ausgaben (ohne alte Umschichtungen) */
export function seasonSurplus(state: Pick<GameState, 'ledger' | 'season'>, season = state.season.number): number {
  let sum = 0
  for (const e of state.ledger) if (e.season === season && e.kind !== 'umbuchung') sum += e.amount
  return sum
}

/** Höchste Wirtschaftskraft in einer Klasse (wie ein Verein klar über der Spitze der Klasse) */
export function economyCap(level: number): number {
  return budgetFor(levelDef(level).strength[1] + CAP_ABOVE_TOP)
}

export interface EconomyStep {
  economy: number
  /** Bausteine für die Meldung (Betrag in Euro) */
  parts: { label: string; amount: number }[]
}

const sum = (parts: EconomyStep['parts']) => parts.reduce((s, p) => s + p.amount, 0)
/** Runden wie roundMoney, aber mit Vorzeichen (roundMoney schneidet Negatives ab) */
const roundSigned = (x: number) => Math.sign(x) * roundMoney(Math.abs(x))

/** Erfolgsboni (auf die bisherige Wirtschaftskraft) als Bausteine */
function raiseParts(economy: number, raises: BudgetRaise[]): EconomyStep['parts'] {
  return raises.map((r) => ({ label: r.label, amount: roundSigned(economy * r.share) }))
}

/**
 * Wirtschaftskraft der neuen Saison, wenn der Verein in seiner Klasse bleibt: Erfolgsboni,
 * höchstens bis zur Obergrenze der Klasse (wer schon darüber liegt, wächst nicht weiter).
 */
export function economyAfterSeason(economy: number, raises: BudgetRaise[], level: number): EconomyStep {
  const parts = raiseParts(economy, raises)
  const next = economy + sum(parts)
  const ceiling = Math.max(economy, economyCap(level))
  if (next > ceiling) parts.push({ label: 'gedeckelt (Spitze der Klasse erreicht)', amount: roundSigned(ceiling - next) })
  return { economy: roundMoney(Math.min(next, ceiling)), parts }
}

/** Nach einem Aufstieg: Sprung auf `jump`, dazu Erfolgsboni ohne Saisonziel */
export function economyAfterPromotion(economy: number, jump: number, raises: BudgetRaise[]): EconomyStep {
  const parts = [{ label: 'Aufstieg', amount: roundSigned(jump - economy) }, ...raiseParts(economy, raises)]
  return { economy: roundMoney(economy + sum(parts)), parts }
}

/** Meldung zur neuen Wirtschaftskraft, z. B. "Saisonziel erreicht +1,2 Mio. €, Pokalsieg +…" */
export function describeRaises(parts: EconomyStep['parts'], fmt: (n: number) => string): string {
  return parts
    .filter((p) => p.amount !== 0)
    .map((p) => `${p.label} ${p.amount > 0 ? '+' : '−'}${fmt(Math.abs(p.amount))}`)
    .join(', ')
}

// ---------------------------------------------------------------- neue Saison

/** Auf- oder Abstieg des eigenen Vereins (null = bleibt in seiner Klasse) */
export type SeasonMove = 'auf' | 'ab' | null

export interface NextEconomyInput {
  /** bisherige Wirtschaftskraft */
  before: number
  move: SeasonMove
  summary: Pick<SeasonSummary, 'objectiveMet' | 'place' | 'cup' | 'euro'>
  /** Klasse der neuen Saison (nach Auf- oder Abstieg) */
  level: number
}

/**
 * Wirtschaftskraft der neuen Saison, der Verein bleibt derselbe: nach dem Abstieg
 * 70 % (mindestens wie ein Spitzenteam der neuen Klasse), nach dem Aufstieg mindestens
 * +25 % (bzw. das Niveau der neuen Klasse) plus Boni, sonst Erfolgsboni mit Deckel.
 */
export function nextSeasonEconomy({ before, move, summary, level }: NextEconomyInput): EconomyStep {
  const [low, high] = levelDef(level).strength
  if (move === 'ab') return { economy: roundMoney(Math.max(budgetFor(high), before * RELEGATION_KEEP)), parts: [] }
  if (move === 'auf') {
    const jump = Math.max(before * (1 + PROMOTION_RAISE), budgetFor(low + 2))
    return economyAfterPromotion(before, jump, successRaises(summary, true))
  }
  return economyAfterSeason(before, successRaises(summary, false), level)
}

/**
 * Gehälter der kommenden Saison: eigene Spieler mit weiterlaufendem Vertrag und
 * verliehene, die zurückkehren. Wer ausläuft und Leihspieler anderer Vereine
 * zählen nicht mehr; `without` lässt einen Spieler weg (den, der gerade verlängert).
 */
export function nextSeasonPayroll(state: Pick<GameState, 'players' | 'userTeamId' | 'preContracts'>, without?: string): number {
  const userId = state.userTeamId
  // Zugänge per Vorabvertrag stehen schon fest
  let sum = (state.preContracts ?? []).filter((c) => c.toId === userId).reduce((a, c) => a + c.salary, 0)
  for (const p of Object.values(state.players)) {
    if (p.id === without || p.contractYears <= 0) continue
    const own = p.teamId === userId && !p.loan
    const back = p.loan?.fromId === userId
    if (own || back) sum += p.salary
  }
  return sum
}

export interface NextSeasonView {
  /** bisherige Wirtschaftskraft */
  before: number
  /** Wirtschaftskraft der neuen Saison */
  economy: number
  /** Gehälter der kommenden Saison (ohne `without`) */
  payroll: number
  parts: EconomyStep['parts']
  move: SeasonMove
  level: number
}

/**
 * Vorschau auf die neue Saison, solange der Saisonabschluss vorliegt: Damit rechnen
 * Verlängerungen nach dem letzten Spieltag und der Finanzplan. null während der
 * Saison, nach einem Vereinswechsel oder Rauswurf.
 */
export function nextSeasonView(state: GameState, without?: string): NextSeasonView | null {
  if (!state.seasonEnded || state.gameOver) return null
  const summary = state.history[state.history.length - 1]
  if (!summary || summary.teamId !== state.userTeamId) return null
  const team = teamById(state, state.userTeamId)
  const before = team.economy
  const target = state.transition?.moves[team.id]
  const level = (target ? leagueById(state, target) : undefined)?.level ?? userLeague(state).level
  const move = state.transition?.userMove ?? null
  const step = nextSeasonEconomy({ before, move, summary, level })
  return { before, economy: step.economy, payroll: nextSeasonPayroll(state, without), parts: step.parts, move, level }
}

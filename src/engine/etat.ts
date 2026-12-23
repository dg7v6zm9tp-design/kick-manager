// Kaderetat und Finanzplan des eigenen Vereins.
// - Kaderetat: Der Vorstand gibt pro Saison 95 % der erwarteten regelmäßigen
//   Einnahmen (Zuschauer, Fernsehgeld bzw. Sponsoring, Prämien, Fanartikel,
//   Platzierung) abzüglich der laufenden Kosten (Trainerstab, Anlagen, Akademie,
//   Jugendscouting) für den Kader frei. Er wächst so mit Stadion, Fans und Sponsor.
// - Regler: Du teilst den Etat in Gehaltsrahmen (pro Saison) und Transferrahmen
//   (Ablösen, Handgelder und Leihgebühren dieser Saison, abzüglich Verkäufe).
// - Beide Rahmen sind weich: Wer sie um mehr als 10 % überzieht, verliert nach
//   jedem Ligaspieltag Vertrauen beim Vorstand – gesperrt wird nichts.
// - Harte Grenze ist der Finanzplan: Neue Verträge und Ablösen gehen nur, solange
//   der Kontostand (abzüglich Verbindlichkeiten) bis zum Ende der nächsten Saison
//   nicht ins Minus rutscht.
import type { GameState, LedgerKind, Player } from '../types'
import { academyLevel, academyUpkeep } from './academy'
import { expectedHomeCrowd, expectedWinRate } from './club'
import { facilityLevel, facilityUpkeep, shopSalesPerGame } from './facilities'
import { activeSideDeals, gatePrice, mediaMoney, payroll, placementBonus, sideCut, sidePayment, sponsorBase, winBonus } from './finance'
import { teamById, userLeague } from './query'
import { staffPayroll } from './staff'
import type { TransferResult } from './transfers'
import { formatMoney, roundMoney } from './value'
import { nextSeasonPayroll, nextSeasonView } from './wages'
import { youthScoutFee } from './youth'

/** Anteil der erwarteten Einnahmen (nach laufenden Kosten), den der Vorstand für den Kader freigibt */
export const ETAT_SHARE = 0.95
/** Voreinstellung des Reglers: so viel vom Kaderetat für Gehälter */
export const DEFAULT_WAGE_SHARE = 0.9
export const MIN_WAGE_SHARE = 0.5
export const MAX_WAGE_SHARE = 1
export const WAGE_SHARE_STEP = 0.05
/** So weit darf ein Rahmen überzogen werden, bevor der Vorstand unruhig wird */
export const ETAT_TOLERANCE = 0.1

/** Erwartete regelmäßige Einnahmen (Euro) nach Art */
export interface IncomeForecast {
  zuschauer: number
  /** Fernsehgeld bzw. Sponsoring der Liga (ohne Hauptsponsor) */
  medien: number
  /** Haupt- und Nebensponsoren: Festbeträge, Banden, VIP und Zielprämie */
  sponsor: number
  /** Siegprämien bei der erwarteten Siegquote */
  siege: number
  fanartikel: number
  platzierung: number
  total: number
}

const sumForecast = (f: Omit<IncomeForecast, 'total'>): IncomeForecast => ({
  ...f,
  total: f.zuschauer + f.medien + f.sponsor + f.siege + f.fanartikel + f.platzierung,
})

/** Heimspiele der Liga ab Spieltag `from` (Index) */
function homeGames(state: GameState, from: number): number {
  const league = userLeague(state)
  let n = 0
  for (const day of league.matchdays.slice(from)) if (day.some((m) => m.homeId === state.userTeamId)) n++
  return n
}

/**
 * Erwartete Einnahmen der Ligaspieltage ab `from` (Index): Zuschauer und Fanartikel
 * je Heimspiel, Fernsehgeld und Siegprämien je Spieltag. Platzierungsprämie und
 * Zielprämie kommen mit `withSeasonEnd` dazu (der Vorstand plant mit seinem Saisonziel).
 */
function forecastFrom(state: GameState, from: number, withSeasonEnd: boolean): IncomeForecast {
  const team = teamById(state, state.userTeamId)
  const league = userLeague(state)
  const rounds = Math.max(1, league.matchdays.length)
  const size = league.teamIds.length
  const days = Math.max(0, rounds - from)
  const home = homeGames(state, from)
  const deal = state.sponsor
  const side = activeSideDeals(state)
  const full = mediaMoney(team, league.level, rounds)
  const media = full - (deal ? sponsorBase(team, league.level, rounds) : 0) - sideCut(side, full)
  const winRate = expectedWinRate(state.season.objective, size)
  const crowd = expectedHomeCrowd(state)
  // Nebensponsoren: fester Anteil je Spieltag, Banden und VIP je Heimspiel bei der erwarteten Kulisse
  const away = days - home
  const sideMoney = side.reduce(
    (s, d) => s + sidePayment(d, rounds, true, crowd.attendance, crowd.capacity) * home + sidePayment(d, rounds, false, 0, 1) * away,
    0,
  )
  return sumForecast({
    zuschauer: Math.round(crowd.attendance * gatePrice(state, team.id, league.level) * home),
    medien: media * days,
    sponsor: (deal ? deal.perMatch * days : 0) + (withSeasonEnd ? (deal?.goalBonus ?? 0) : 0) + sideMoney,
    siege: Math.round((deal ? deal.winBonus : winBonus(team)) * winRate * days),
    fanartikel: shopSalesPerGame(state) * home,
    platzierung: withSeasonEnd ? placementBonus(team, Math.min(size, Math.max(1, state.season.objective.targetPlace)), size) : 0,
  })
}

/** Erwartete regelmäßige Einnahmen einer ganzen Saison (Grundlage des Kaderetats) */
export function seasonForecast(state: GameState): IncomeForecast {
  return forecastFrom(state, 0, true)
}

/** Laufende Kosten einer Saison: Trainerstab, Anlagen, Akademie, Jugendscouting */
export function runningCosts(state: GameState): number {
  const team = teamById(state, state.userTeamId)
  return (
    staffPayroll(state) +
    academyUpkeep(team, academyLevel(state)) +
    facilityUpkeep(team, 'training', facilityLevel(state, 'training')) +
    facilityUpkeep(team, 'shop', facilityLevel(state, 'shop')) +
    youthScoutFee(team, state.youthScout ?? 0)
  )
}

const TRANSFER_OUT: LedgerKind[] = ['ablöse-aus', 'handgeld']

/** Netto für Ablösen, Handgelder und Leihgebühren ausgegeben (diese Saison; Verkäufe abgezogen) */
export function transferSpent(state: Pick<GameState, 'ledger' | 'season'>): number {
  let sum = 0
  for (const e of state.ledger) {
    if (e.season !== state.season.number) continue
    if (TRANSFER_OUT.includes(e.kind) || e.kind === 'ablöse-ein') sum -= e.amount
  }
  return sum
}

export interface Etat {
  income: IncomeForecast
  costs: number
  /** Kaderetat pro Saison */
  etat: number
  wageShare: number
  /** Gehaltsrahmen pro Saison */
  wageFrame: number
  /** Transferrahmen dieser Saison */
  transferFrame: number
  payroll: number
  transferSpent: number
  /** Schonfrist: so viel Gehalt akzeptiert der Vorstand in dieser Saison mindestens (0 = keine) */
  grace: number
  /** Maßstab des Vorstands für die Gehälter: Gehaltsrahmen, in der Schonfrist mindestens die übernommenen Verträge */
  wageLimit: number
}

/** Regler auf gültige Stufe bringen */
export function clampWageShare(share: number | undefined): number {
  const s = Number.isFinite(share) ? (share as number) : DEFAULT_WAGE_SHARE
  const stepped = Math.round(s / WAGE_SHARE_STEP) * WAGE_SHARE_STEP
  return Math.round(Math.min(MAX_WAGE_SHARE, Math.max(MIN_WAGE_SHARE, stepped)) * 100) / 100
}

/** Kaderetat und Rahmen des eigenen Vereins, bei Bedarf für einen anderen Reglerstand */
export function etatOf(state: GameState, share = state.wageShare): Etat {
  const income = seasonForecast(state)
  const costs = runningCosts(state)
  const etat = roundMoney(ETAT_SHARE * Math.max(0, income.total - costs))
  const wageShare = clampWageShare(share)
  const wageFrame = roundMoney(etat * wageShare)
  const grace = state.etatGrace ?? 0
  return {
    income,
    costs,
    etat,
    wageShare,
    wageFrame,
    transferFrame: Math.max(0, etat - wageFrame),
    payroll: payroll(state, state.userTeamId),
    transferSpent: transferSpent(state),
    grace,
    wageLimit: Math.max(wageFrame, grace),
  }
}

/**
 * Zum Saisonstart nach Abstieg oder Vereinswechsel: Liegen die übernommenen
 * Gehälter über dem neuen Rahmen, akzeptiert der Vorstand sie eine Saison lang.
 * Neue Verträge müssen trotzdem in den Rahmen passen. Meldung oder null (verändert state).
 */
export function grantEtatGrace(state: GameState): string | null {
  delete state.etatGrace
  const e = etatOf(state)
  if (e.payroll <= e.wageFrame * (1 + ETAT_TOLERANCE)) return null
  state.etatGrace = e.payroll
  return `Schonfrist: In dieser Saison akzeptiert der Vorstand die übernommenen Verträge (Gehälter ${formatMoney(e.payroll)}, Rahmen ${formatMoney(e.wageFrame)}). Wer jetzt Gehälter draufpackt, bekommt Ärger.`
}

/**
 * Rahmen der kommenden Saison nach dem letzten Spieltag: Einnahmen und Kosten
 * wachsen bzw. schrumpfen mit der Wirtschaftskraft. null während der Saison.
 */
export function nextEtat(state: GameState, without?: string): { wageFrame: number; payroll: number; economy: number } | null {
  const view = nextSeasonView(state, without)
  if (!view) return null
  const now = etatOf(state)
  const ratio = view.before > 0 ? view.economy / view.before : 1
  return { wageFrame: roundMoney(now.wageFrame * ratio), payroll: view.payroll, economy: view.economy }
}

// ---------------------------------------------------------------- Finanzplan

export interface FinancePlan {
  /** Kontostand minus Verbindlichkeiten */
  cash: number
  /** noch ausstehende Ligaspieltage dieser Saison */
  remaining: number
  rounds: number
  /** bis Saisonende: erwartete Einnahmen, Gehälter, Trainerstab */
  restIncome: number
  restWages: number
  restCosts: number
  /** erwarteter Kontostand zum Saisonende */
  seasonEnd: number
  /** nächste Saison: erwartete Einnahmen, Gehälter laufender Verträge, laufende Kosten */
  nextIncome: number
  nextWages: number
  nextCosts: number
  /** erwarteter Kontostand am Ende der nächsten Saison */
  end: number
}

/** Was ein Geschäft am Finanzplan ändert */
export interface PlanChange {
  /** sofort fällige Zahlung (Ablöse, Handgeld, Leihgebühr) */
  pay?: number
  /** Gehaltsänderung ab sofort (pro Saison) */
  salaryNow?: number
  /** Gehaltsänderung in der nächsten Saison */
  salaryNext?: number
}

/** Finanzplan bis zum Ende der nächsten Saison (ohne Pokal-, Europapokal- und Transfergeld) */
export function financePlan(state: GameState): FinancePlan {
  const team = teamById(state, state.userTeamId)
  const league = userLeague(state)
  const rounds = Math.max(1, league.matchdays.length)
  const ended = state.seasonEnded || league.played >= rounds
  const remaining = ended ? 0 : rounds - league.played
  const cash = team.balance - (state.debt ?? 0)
  const pay = payroll(state, team.id)
  // Nach dem letzten Spieltag steht nur noch die Platzierungsprämie aus (sie kommt zum Saisonstart)
  let restIncome: number
  if (ended) {
    const place = state.history.at(-1)?.teamId === team.id ? (state.history.at(-1)?.place ?? 0) : 0
    restIncome = place > 0 && !state.gameOver ? placementBonus(team, place, league.teamIds.length) : 0
  } else restIncome = forecastFrom(state, league.played, true).total
  const restWages = Math.round((pay * remaining) / rounds)
  const restCosts = Math.round((staffPayroll(state) * remaining) / rounds)
  const seasonEnd = cash + restIncome - restWages - restCosts
  const next = ended ? nextSeasonView(state) : null
  const ratio = next && next.before > 0 ? next.economy / next.before : 1
  const nextIncome = Math.round(seasonForecast(state).total * ratio)
  const nextWages = nextSeasonPayroll(state)
  const nextCosts = Math.round(runningCosts(state) * ratio)
  return {
    cash,
    remaining,
    rounds,
    restIncome,
    restWages,
    restCosts,
    seasonEnd,
    nextIncome,
    nextWages,
    nextCosts,
    end: seasonEnd + nextIncome - nextWages - nextCosts,
  }
}

/** Kontostand am Ende der nächsten Saison nach einem Geschäft */
export function planEnd(plan: FinancePlan, change: PlanChange): number {
  return plan.end - (change.pay ?? 0) - Math.round(((change.salaryNow ?? 0) * plan.remaining) / plan.rounds) - (change.salaryNext ?? 0)
}

/**
 * Harte Grenze: Das Geschäft geht nur, wenn das Konto bis zum Ende der nächsten
 * Saison im Plus bleibt (bzw. es nicht weiter ins Minus drückt). Meldung oder null.
 */
export function planBlocker(state: GameState, change: PlanChange): string | null {
  const plan = financePlan(state)
  const after = planEnd(plan, change)
  if (after >= 0) return null
  // Wer Gehälter spart, darf das immer
  if ((change.pay ?? 0) <= 0 && (change.salaryNow ?? 0) <= 0 && (change.salaryNext ?? 0) <= 0) return null
  return plan.end < 0
    ? `Der Finanzplan ist schon im Minus (Ende nächster Saison ${formatMoney(plan.end)}) – erst Gehälter senken oder Spieler verkaufen.`
    : `Das gibt der Finanzplan nicht her: Ende nächster Saison stündest du bei −${formatMoney(-after)}.`
}

/**
 * Wie viel Gehalt pro Saison der Finanzplan für einen neuen Spieler noch hergibt
 * (ohne Ablöse; mit Vertrag über die nächste Saison hinaus).
 */
export function planRoom(state: GameState): number {
  const plan = financePlan(state)
  if (plan.end <= 0) return 0
  return Math.floor(plan.end / (1 + plan.remaining / plan.rounds))
}

// ---------------------------------------------------------------- weiche Rahmen

export interface FrameCheck {
  /** Gehälter über dem Gehaltsrahmen (Anteil; 0 = im Rahmen) */
  wageOver: number
  /** Ablösen über dem Transferrahmen (Euro) */
  transferOver: number
  /** Vertrauensverlust je Ligaspieltag */
  penalty: number
}

/** Vertrauensverlust je Ligaspieltag für Gehälter über dem Rahmen */
export function wagePenalty(over: number): number {
  if (over <= ETAT_TOLERANCE) return 0
  if (over <= 0.25) return 1
  if (over <= 0.5) return 2
  return 3
}

/** Liegt der Verein über seinen Rahmen? */
export function frameCheck(state: GameState, e: Etat = etatOf(state)): FrameCheck {
  const wageOver = e.wageLimit > 0 ? Math.max(0, e.payroll / e.wageLimit - 1) : e.payroll > 0 ? 1 : 0
  const transferOver = Math.max(0, e.transferSpent - e.transferFrame)
  const transferLimit = ETAT_TOLERANCE * Math.max(e.transferFrame, e.etat * 0.05)
  return { wageOver, transferOver, penalty: wagePenalty(wageOver) + (transferOver > transferLimit ? 1 : 0) }
}

/** Nach jedem Ligaspieltag des eigenen Vereins: Der Vorstand prüft die Rahmen (verändert state) */
export function boardEtatCheck(state: GameState): string | null {
  if (state.gameOver) return null
  const e = etatOf(state)
  const check = frameCheck(state, e)
  const before = state.etatWarning ?? 0
  state.etatWarning = check.penalty
  if (check.penalty === 0) return null
  state.boardConfidence = Math.max(0, state.boardConfidence - check.penalty)
  if (check.penalty <= before) return null
  const parts: string[] = []
  if (check.wageOver > ETAT_TOLERANCE) parts.push(`die Gehälter liegen ${Math.round(check.wageOver * 100)} % über dem Rahmen (${formatMoney(e.wageLimit)})`)
  if (check.transferOver > 0 && wagePenalty(check.wageOver) < check.penalty) parts.push(`die Ablösen ${formatMoney(check.transferOver)} über dem Transferrahmen`)
  return `Der Vorstand ist unzufrieden: ${parts.join(' und ')}. Bis das behoben ist, sinkt sein Vertrauen nach jedem Spieltag.`
}

/**
 * Was eine Verlängerung am Finanzplan ändert: Das neue Gehalt gilt sofort; in der
 * nächsten Saison zählt es ganz, wenn der Vertrag sonst ausgelaufen wäre.
 */
export function extensionChange(p: Player, salary: number): Required<Pick<PlanChange, 'salaryNow' | 'salaryNext'>> {
  return { salaryNow: salary - p.salary, salaryNext: p.contractYears === 0 ? salary : salary - p.salary }
}

/** Hinweis vor einer Verlängerung; nach dem letzten Spieltag gegen den Rahmen der neuen Saison */
export function extensionWarning(state: GameState, p: Player, salary: number): string | null {
  const next = nextEtat(state, p.id)
  if (!next) return frameWarning(state, extensionChange(p, salary))
  const wages = next.payroll + salary
  if (wages <= next.wageFrame * (1 + ETAT_TOLERANCE)) return null
  return `Über dem Kaderetat der neuen Saison: Gehälter danach ${formatMoney(wages)} – Rahmen voraussichtlich ${formatMoney(next.wageFrame)}. Der Vorstand wird unzufrieden.`
}

/** Hinweis vor einem Geschäft, wenn es einen Rahmen sprengt (weich, kein Verbot) */
export function frameWarning(state: GameState, change: PlanChange): string | null {
  const e = etatOf(state)
  const wages = e.payroll + (change.salaryNow ?? 0)
  const spent = e.transferSpent + Math.max(0, change.pay ?? 0)
  const notes: string[] = []
  if (wages > e.wageLimit * (1 + ETAT_TOLERANCE) && (change.salaryNow ?? 0) > 0) notes.push(`Gehälter danach ${formatMoney(wages)} – Rahmen ${formatMoney(e.wageLimit)}`)
  if (spent > e.transferFrame + ETAT_TOLERANCE * Math.max(e.transferFrame, e.etat * 0.05) && (change.pay ?? 0) > 0) {
    notes.push(`Ablösen danach ${formatMoney(spent)} – Transferrahmen ${formatMoney(e.transferFrame)}`)
  }
  return notes.length > 0 ? `Über dem Kaderetat: ${notes.join('; ')}. Der Vorstand wird unzufrieden.` : null
}

/** Regler zwischen Gehältern und Ablösen stellen */
export function setWageShare(prev: GameState, share: number): TransferResult {
  if (prev.gameOver) return { state: prev, outcome: 'fehler', message: 'Ohne Verein gibt es keinen Kaderetat.' }
  if (!Number.isFinite(share)) return { state: prev, outcome: 'fehler', message: 'Ungültiger Wert.' }
  const value = clampWageShare(share)
  const state = structuredClone(prev)
  state.wageShare = value
  const e = etatOf(state)
  return {
    state,
    outcome: 'angenommen',
    message: `Kaderetat aufgeteilt: ${formatMoney(e.wageFrame)} für Gehälter, ${formatMoney(e.transferFrame)} für Ablösen.`,
  }
}

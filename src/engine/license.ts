// Lizenzierung ab der 3. Liga. Kann der eigene Verein Rechnungen nicht
// bezahlen, entstehen Verbindlichkeiten, die mit den nächsten Einnahmen
// getilgt werden. Zum Saisonende prüft der Verband die Liquidität für die
// neue Saison (nur 1. bis 3. Liga): Lizenz erteilt, mit Auflagen (bis zur
// Winterpause zu erfüllen, sonst Punktabzug) oder verweigert (eine Klasse
// tiefer). Wer in den Profiligen hoch verschuldet ist, muss Insolvenz
// anmelden: Punktabzug, die Gläubiger verzichten auf einen Teil.
import type { GameState, LicenseStatus, Transition } from '../types'
import { payroll, salaryCap } from './finance'
import { leagueById, newsItem, teamById, userLeague } from './query'
import { formatMoney, roundMoney } from './value'
import { homeLeagues, leagueIdOf, POOL_EXTERN, regionalligaOf } from './world'

/** Höchste Spielklasse ohne Lizenzpflicht ist die Regionalliga (4) */
export const LICENSE_MAX_LEVEL = 3
/** Liquiditätsreserve: Anteil der jährlichen Gehälter */
export const RESERVE_SHARE = 0.15
/** Verweigerung: Verbindlichkeiten übersteigen den Kontostand um mehr als die Reserve */
export const DENY_SHARE = 0.15
/** Gehälter über dem Gehaltsbudget (mit Umschichtung) um mehr als diesen Anteil: Auflage */
export const PAYROLL_TOLERANCE = 0.1
export const CONDITION_PENALTY = 3
export const INSOLVENCY_PENALTY = 9
/** Insolvenz, wenn die Verbindlichkeiten diesen Anteil der Gehälter übersteigen */
export const INSOLVENCY_SHARE = 0.2
/** Verzicht der Gläubiger im Insolvenzverfahren */
export const HAIRCUT = 0.6

export const LICENSE_LABEL: Record<LicenseStatus, string> = {
  erteilt: 'Lizenz erteilt',
  auflagen: 'Lizenz mit Auflagen',
  verweigert: 'Lizenz verweigert',
}

export function debtOf(state: Pick<GameState, 'debt'>): number {
  return state.debt ?? 0
}

/** Liquidität: Kontostand minus Verbindlichkeiten */
export function liquidity(state: GameState): number {
  return teamById(state, state.userTeamId).balance - debtOf(state)
}

/** Geforderte Liquiditätsreserve */
export function licenseReserve(state: GameState): number {
  return roundMoney(payroll(state, state.userTeamId) * RESERVE_SHARE)
}

export interface LicenseView {
  status: LicenseStatus
  liquidity: number
  reserve: number
  debt: number
  /** Gehälter deutlich über dem Budget */
  overPayroll: boolean
}

/** Bewertung der aktuellen Zahlen */
export function licenseVerdict(state: GameState): LicenseView {
  const liq = liquidity(state)
  const reserve = licenseReserve(state)
  const debt = debtOf(state)
  const user = teamById(state, state.userTeamId)
  const overPayroll = payroll(state, user.id) > salaryCap(state, user) * (1 + PAYROLL_TOLERANCE)
  const limit = roundMoney(payroll(state, user.id) * DENY_SHARE)
  const status: LicenseStatus = liq < -limit ? 'verweigert' : liq >= reserve && debt === 0 && !overPayroll ? 'erteilt' : 'auflagen'
  return { status, liquidity: liq, reserve, debt, overPayroll }
}

/** Braucht der eigene Verein (voraussichtlich) eine Lizenz? Ab Regionalliga aufwärts relevant. */
export function licenseRelevant(state: GameState): boolean {
  return userLeague(state).level <= LICENSE_MAX_LEVEL + 1
}

function levelOfTarget(state: GameState, target: string | undefined): number {
  const current = userLeague(state).level
  if (!target) return current
  if (target === POOL_EXTERN) return 4
  return leagueById(state, target)?.level ?? current
}

/**
 * Saisonende: Lizenzprüfung für die neue Saison (verändert state und bei
 * Verweigerung die Auf- und Abstiege). Gibt den Status zurück oder null,
 * wenn keine Lizenz nötig ist.
 */
export function checkLicense(state: GameState, transition: Transition): LicenseStatus | null {
  delete state.license
  if (state.gameOver) return null
  const userId = state.userTeamId
  const current = userLeague(state).level
  const target = levelOfTarget(state, transition.moves[userId])
  if (target > LICENSE_MAX_LEVEL) return null
  const view = licenseVerdict(state)
  const next = state.season.number + 1
  state.license = { season: next, status: view.status, reserve: view.reserve }
  const label = `Saison ${next}`
  if (view.status === 'erteilt') {
    state.news.push(newsItem(state, `Lizenz für die neue Saison ohne Auflagen erteilt (Liquidität ${formatMoney(view.liquidity)}).`, 'vorstand'))
    return 'erteilt'
  }
  if (view.status === 'auflagen') {
    const reasons: string[] = []
    if (view.liquidity < view.reserve) reasons.push(`Die Liquidität (${formatMoney(view.liquidity)}) liegt unter der geforderten Reserve.`)
    if (view.debt > 0) reasons.push(`Es bestehen Verbindlichkeiten über ${formatMoney(view.debt)}.`)
    if (view.overPayroll) reasons.push('Die Gehälter liegen deutlich über dem Budget.')
    const why = reasons.join(' ')
    state.news.push(
      newsItem(
        state,
        `Lizenz unter Auflagen erteilt. ${why} Bis zur Winterpause müssen mindestens ${formatMoney(view.reserve)} Liquidität (Kontostand minus Verbindlichkeiten) vorliegen, sonst gibt es ${CONDITION_PENALTY} Punkte Abzug.`,
        'vorstand',
      ),
    )
    return 'auflagen'
  }
  // verweigert: eine Klasse tiefer als sportlich erreicht; aus der 3. Liga in die eigene Regionalliga
  const forced = target + 1
  const team = teamById(state, userId)
  if (forced === current) delete transition.moves[userId]
  else if (forced === 4 && regionalligaOf(team) !== homeLeagues(state.bezirk).rl) transition.moves[userId] = POOL_EXTERN
  else transition.moves[userId] = leagueIdOf(forced)
  transition.userMove = forced < current ? 'auf' : forced > current ? 'ab' : null
  state.news.push(
    newsItem(
      state,
      `Lizenz verweigert (${label}): Die Verbindlichkeiten übersteigen den Kontostand um ${formatMoney(-view.liquidity)}. Der Verein muss eine Klasse tiefer antreten.`,
      'vorstand',
    ),
  )
  return 'verweigert'
}

/** Punktabzug in der eigenen Liga (verändert state) */
export function deductPoints(state: GameState, points: number): void {
  const league = userLeague(state)
  const d = (league.deductions ??= {})
  d[state.userTeamId] = (d[state.userTeamId] ?? 0) + points
}

/** Winterpause: Ist die Auflage erfüllt? Sonst Punktabzug (verändert state) */
export function licenseDeadline(state: GameState): void {
  const lic = state.license
  if (!lic || lic.status !== 'auflagen' || lic.season !== state.season.number || lic.checked || state.gameOver) return
  lic.checked = true
  const liq = liquidity(state)
  if (liq >= lic.reserve) {
    lic.met = true
    state.news.push(newsItem(state, `Lizenzauflage erfüllt: Die Liquidität liegt bei ${formatMoney(liq)}.`, 'vorstand'))
    return
  }
  lic.met = false
  deductPoints(state, CONDITION_PENALTY)
  state.news.push(
    newsItem(state, `Lizenzauflage verfehlt (Liquidität ${formatMoney(liq)} statt ${formatMoney(lic.reserve)}): ${CONDITION_PENALTY} Punkte Abzug.`, 'vorstand'),
  )
}

/**
 * Nach jedem Spieltag: Verbindlichkeiten aus dem Kontostand tilgen, in den
 * Profiligen bei hoher Verschuldung Insolvenz (einmal je Saison). Verändert state.
 */
export function settleDebt(state: GameState): void {
  const debt = debtOf(state)
  if (debt <= 0) return
  const user = teamById(state, state.userTeamId)
  const pay = Math.min(user.balance, debt)
  if (pay > 0) {
    user.balance -= pay
    state.debt = debt - pay
    state.ledger.push({ season: state.season.number, matchday: state.season.played, kind: 'schulden', amount: -pay, text: 'Tilgung von Verbindlichkeiten' })
  }
  if (!state.debt) {
    delete state.debt
    return
  }
  const pro = userLeague(state).level <= LICENSE_MAX_LEVEL
  if (!pro || state.gameOver || state.insolvency === state.season.number) return
  if (state.debt <= payroll(state, user.id) * INSOLVENCY_SHARE) return
  state.insolvency = state.season.number
  const waived = roundMoney(state.debt * HAIRCUT)
  state.debt = Math.max(0, state.debt - waived)
  if (!state.debt) delete state.debt
  deductPoints(state, INSOLVENCY_PENALTY)
  state.boardConfidence = Math.max(0, state.boardConfidence - 20)
  state.news.push(
    newsItem(
      state,
      `Insolvenz: ${user.name} kann seine Rechnungen nicht mehr bezahlen. ${INSOLVENCY_PENALTY} Punkte Abzug, die Gläubiger verzichten auf ${formatMoney(waived)}.`,
      'vorstand',
    ),
  )
}

/** Punktabzug eines Vereins in seiner Liga (0 = keiner) */
export function deductionOf(league: { deductions?: Record<string, number> }, teamId: string): number {
  return league.deductions?.[teamId] ?? 0
}

/** Lizenzlage für Übersicht und Finanzen */
export interface LicenseSummary {
  relevant: boolean
  /** gültige Lizenz der laufenden Saison (oder null) */
  current: GameState['license'] | null
  /** Prognose für die nächste Prüfung */
  outlook: LicenseView
}

export function licenseSummary(state: GameState): LicenseSummary {
  const current = state.license && state.license.season === state.season.number ? state.license : null
  return { relevant: licenseRelevant(state), current, outlook: licenseVerdict(state) }
}

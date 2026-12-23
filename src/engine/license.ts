// Lizenzierung ab der 3. Liga. Kann der eigene Verein Rechnungen nicht
// bezahlen, entstehen Verbindlichkeiten, die mit den nächsten Einnahmen
// getilgt werden. Zum Saisonende prüft der Verband die Liquidität für die
// neue Saison (nur 1. bis 3. Liga): Lizenz erteilt, mit Auflagen (bis zur
// Winterpause zu erfüllen, sonst Punktabzug) oder verweigert (eine Klasse
// tiefer). Wer in den Profiligen hoch verschuldet ist, muss Insolvenz
// anmelden: Punktabzug, die Gläubiger verzichten auf einen Teil.
import type { GameState, LicenseStatus, Transition } from '../types'
import { payroll } from './finance'
import { ACADEMY_LEVELS, academyLevel, theAcademy } from './academy'
import { etatOf } from './etat'
import { leagueById, newsItem, teamById, userLeague } from './query'
import { formatMoney, roundMoney } from './value'
import { leagueIdOf, POOL_EXTERN } from './world'

/** Höchste Spielklasse ohne Lizenzpflicht ist die Regionalliga (4) */
export const LICENSE_MAX_LEVEL = 3
/** Liquiditätsreserve: Anteil der jährlichen Gehälter */
export const RESERVE_SHARE = 0.15
/** Verweigerung: Verbindlichkeiten übersteigen den Kontostand um mehr als die Reserve */
export const DENY_SHARE = 0.15
/** Gehälter über dem Gehaltsrahmen des Kaderetats um mehr als diesen Anteil: Auflage */
export const PAYROLL_TOLERANCE = 0.1
export const CONDITION_PENALTY = 3
export const INSOLVENCY_PENALTY = 9
/** In der 1. und 2. Liga ist ein Nachwuchsleistungszentrum (Stufe 4 der Akademie) Pflicht */
export const NLZ_MAX_LEVEL = 2
export const NLZ_ACADEMY = 3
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
  /** Gehälter deutlich über dem Gehaltsrahmen */
  overPayroll: boolean
}

/** Bewertung der aktuellen Zahlen */
export function licenseVerdict(state: GameState): LicenseView {
  const liq = liquidity(state)
  const reserve = licenseReserve(state)
  const debt = debtOf(state)
  const user = teamById(state, state.userTeamId)
  const overPayroll = payroll(state, user.id) > etatOf(state).wageFrame * (1 + PAYROLL_TOLERANCE)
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
  // Nachwuchsleistungszentrum: Pflicht in der 1. und 2. Liga, sonst Auflage bis zur Winterpause
  const nlz = target <= NLZ_MAX_LEVEL && academyLevel(state) < NLZ_ACADEMY
  if (nlz && view.status !== 'verweigert') {
    const money = view.status === 'auflagen'
    state.license = { season: next, status: 'auflagen', reserve: money ? view.reserve : 0, academy: NLZ_ACADEMY }
    const nlzText = `Ohne ${ACADEMY_LEVELS[NLZ_ACADEMY].name} gibt es in der ${target === 1 ? '1.' : '2.'} Liga keine Lizenz: Bis zur Winterpause muss die Akademie ausgebaut sein, sonst gibt es ${CONDITION_PENALTY} Punkte Abzug.`
    state.news.push(newsItem(state, money ? `Lizenz unter Auflagen erteilt. ${nlzText} ${moneyConditions(view)}` : `Lizenz unter Auflagen erteilt. ${nlzText}`, 'vorstand'))
    return 'auflagen'
  }
  state.license = { season: next, status: view.status, reserve: view.reserve }
  const label = `Saison ${next}`
  if (view.status === 'erteilt') {
    state.news.push(newsItem(state, `Lizenz für die neue Saison ohne Auflagen erteilt (Liquidität ${formatMoney(view.liquidity)}).`, 'vorstand'))
    return 'erteilt'
  }
  if (view.status === 'auflagen') {
    state.news.push(newsItem(state, `Lizenz unter Auflagen erteilt. ${moneyConditions(view)}`, 'vorstand'))
    return 'auflagen'
  }
  // verweigert: eine Klasse tiefer als sportlich erreicht; aus der 3. Liga in die Regionalliga
  // der gewählten Region – auch Vereine aus anderen Regionen, denn nur diese wird gespielt
  const forced = target + 1
  if (forced === current) delete transition.moves[userId]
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

/** Begründung und Auflage bei zu wenig Liquidität */
function moneyConditions(view: LicenseView): string {
  const reasons: string[] = []
  if (view.liquidity < view.reserve) reasons.push(`Die Liquidität (${formatMoney(view.liquidity)}) liegt unter der geforderten Reserve.`)
  if (view.debt > 0) reasons.push(`Es bestehen Verbindlichkeiten über ${formatMoney(view.debt)}.`)
  if (view.overPayroll) reasons.push('Die Gehälter liegen deutlich über dem Gehaltsrahmen.')
  return `${reasons.join(' ')} Bis zur Winterpause müssen mindestens ${formatMoney(view.reserve)} Liquidität (Kontostand minus Verbindlichkeiten) vorliegen, sonst gibt es ${CONDITION_PENALTY} Punkte Abzug.`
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
  const money = lic.reserve > 0 ? liq >= lic.reserve : true
  const academy = lic.academy === undefined || academyLevel(state) >= lic.academy
  lic.met = money && academy
  const parts: string[] = []
  if (lic.reserve > 0) {
    parts.push(money ? `Die Liquidität liegt bei ${formatMoney(liq)}` : `Liquidität ${formatMoney(liq)} statt ${formatMoney(lic.reserve)}`)
  }
  if (lic.academy !== undefined) parts.push(academy ? `${theAcademy(ACADEMY_LEVELS[lic.academy])} steht` : `kein ${ACADEMY_LEVELS[lic.academy].name}`)
  const failed = (money ? 0 : 1) + (academy ? 0 : 1)
  if (failed === 0) {
    state.news.push(newsItem(state, `Lizenzauflage erfüllt: ${parts.join(', ')}.`, 'vorstand'))
    return
  }
  deductPoints(state, CONDITION_PENALTY * failed)
  state.news.push(newsItem(state, `Lizenzauflage verfehlt (${parts.join(', ')}): ${CONDITION_PENALTY * failed} Punkte Abzug.`, 'vorstand'))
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
  /** Nachwuchsleistungszentrum für die 1. und 2. Liga (ab der 3. Liga angezeigt) */
  academy: { level: number; required: number } | null
}

export function licenseSummary(state: GameState): LicenseSummary {
  const current = state.license && state.license.season === state.season.number ? state.license : null
  const academy = userLeague(state).level <= NLZ_MAX_LEVEL + 1 ? { level: academyLevel(state), required: NLZ_ACADEMY } : null
  return { relevant: licenseRelevant(state), current, outlook: licenseVerdict(state), academy }
}

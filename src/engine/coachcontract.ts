// Trainervertrag: Gehalt, Laufzeit, Prämien (Aufstieg, Titel, Saisonziel) und
// Abfindung bei Entlassung. Der Vorstand bietet marktübliche Bedingungen nach
// Spielklasse und Ruf; wer mehr will, braucht Verhandlungsmacht (Vertrauen des
// Vorstands, Ruf über dem Üblichen der Klasse, Erfolge der letzten Saison).
// Das Gehalt fließt aufs private Konto (src/engine/privatelife.ts).
import type { CoachBonuses, CoachContract, CoachTerms, GameState, SeasonSummary } from '../types'
import { addPrivate } from './privatelife'
import { leagueById, newsItem, teamById, userLeague } from './query'
import { REP_BASE, reputation, seasonTitles } from './reputation'
import type { TransferResult } from './transfers'
import { formatMoney, roundMoney } from './value'

/** Marktübliches Grundgehalt je Saison nach Spielklasse (1. Liga zuerst) */
export const COACH_SALARY = [2_400_000, 650_000, 220_000, 70_000, 28_000, 12_000, 6_000, 4_200, 3_600, 3_000, 2_400]
export const MAX_TALKS = 3
export const MIN_YEARS = 1
export const MAX_YEARS = 4
/** Prämien des Standardangebots (Anteil des Gehalts) */
export const BONUS_SHARE: CoachBonuses = { promotion: 0.5, title: 0.4, objective: 0.2 }
export const DEFAULT_SEVERANCE = 0.5

/** kleine Beträge auf 100 €, größere wie üblich gerundet */
export function roundPay(x: number): number {
  const a = Math.max(0, x)
  return a < 20_000 ? Math.round(a / 100) * 100 : roundMoney(a)
}

/** Abrunden auf die Stufen von roundPay */
export function floorPay(x: number): number {
  const a = Math.max(0, x)
  const step = a < 20_000 ? 100 : a < 100_000 ? 1_000 : a < 1_000_000 ? 10_000 : a < 10_000_000 ? 50_000 : 100_000
  return Math.floor(a / step) * step
}

/** Spielklasse des Vereins in der kommenden bzw. laufenden Saison */
function levelOfClub(state: GameState, teamId: string): number {
  const next = state.seasonEnded ? state.transition?.moves[teamId] : undefined
  const l = next ? leagueById(state, next) : undefined
  if (l && l.kind === 'liga') return l.level
  const team = teamById(state, teamId)
  return leagueById(state, team.leagueId)?.level ?? userLeague(state).level
}

/** Marktübliches Gehalt nach Klasse und Ruf */
export function marketSalary(level: number, rep: number): number {
  const base = COACH_SALARY[Math.max(0, Math.min(COACH_SALARY.length - 1, level - 1))]
  return roundPay(base * (0.6 + (Math.max(0, Math.min(100, rep)) / 100) * 0.9))
}

export function clubMarketSalary(state: GameState, teamId = state.userTeamId): number {
  return marketSalary(levelOfClub(state, teamId), reputation(state).value)
}

/** Standardangebot des Vorstands */
export function boardOffer(state: GameState, teamId = state.userTeamId): CoachTerms {
  const salary = clubMarketSalary(state, teamId)
  return {
    salary,
    years: preferredYears(state),
    bonuses: {
      promotion: roundPay(salary * BONUS_SHARE.promotion),
      title: roundPay(salary * BONUS_SHARE.title),
      objective: roundPay(salary * BONUS_SHARE.objective),
    },
    severance: DEFAULT_SEVERANCE,
  }
}

/** Laufzeit, die der Vorstand bevorzugt: bei großem Vertrauen länger */
export function preferredYears(state: GameState): number {
  return state.boardConfidence >= 65 ? 3 : 2
}

/** Erste Saison eines neuen Vertrags */
function firstSeason(state: Pick<GameState, 'season' | 'seasonEnded'>): number {
  return state.season.number + (state.seasonEnded ? 1 : 0)
}

/** Vertrag mit dem aktuellen Verein (ältere Spielstände: Standardangebot bis nächste Saison) */
export function contractOf(state: GameState): CoachContract {
  const c = state.coachContract
  if (c && c.teamId === state.userTeamId) return c
  const offer = boardOffer(state)
  return { teamId: state.userTeamId, salary: offer.salary, until: firstSeason(state) + 1, bonuses: offer.bonuses, severance: offer.severance }
}

/** Vertrag festschreiben (verändert state) */
export function ensureContract(state: GameState): CoachContract {
  const c = contractOf(state)
  state.coachContract = c
  return c
}

/** Neuer Verein: Vertrag zum Standardangebot (verändert state) */
export function startContract(state: GameState, teamId = state.userTeamId): string {
  const offer = boardOffer(state, teamId)
  const until = firstSeason(state) + offer.years - 1
  state.coachContract = { teamId, salary: offer.salary, until, bonuses: offer.bonuses, severance: offer.severance }
  return `Dein Vertrag: ${formatMoney(offer.salary)} je Saison bis ${seasonText(state, until)}, dazu Prämien für Aufstieg, Titel und Saisonziel.`
}

function seasonText(state: Pick<GameState, 'season'>, n: number): string {
  const startYear = Number(state.season.label.slice(0, 4)) - (state.season.number - 1)
  return `${startYear + n - 1}/${String((startYear + n) % 100).padStart(2, '0')}`
}

export function contractEndLabel(state: GameState): string {
  return seasonText(state, contractOf(state).until)
}

/** Verhandlungsmacht: Vertrauen, Ruf über dem Üblichen der Klasse, Erfolge der letzten Saison (0–0,45) */
export function leverage(state: GameState): number {
  const rep = reputation(state).value
  const level = levelOfClub(state, state.userTeamId)
  const typical = REP_BASE[Math.max(0, Math.min(REP_BASE.length - 1, level))] ?? 0
  const last = state.history[state.history.length - 1]
  const success = last && last.teamId === state.userTeamId ? (last.move === 'auf' || seasonTitles(last) > 0 ? 0.1 : last.objectiveMet ? 0.05 : 0) : 0
  const raw = 0.05 + (state.boardConfidence - 50) / 250 + (rep - typical) / 200 + success
  return Math.round(Math.max(0, Math.min(0.45, raw)) * 1000) / 1000
}

/** Wie teuer sind die Bedingungen im Vergleich zum Markt? 1 = Standardangebot */
export function demandIndex(state: GameState, t: CoachTerms): number {
  const offer = boardOffer(state)
  const market = Math.max(1, offer.salary)
  const sum = (b: CoachBonuses) => b.promotion + b.title + b.objective
  const bonus = (sum(t.bonuses) - sum(offer.bonuses)) / market
  const years = Math.abs(t.years - offer.years) * 0.04
  return t.salary / market + 0.2 * bonus + 0.3 * (t.severance - DEFAULT_SEVERANCE) * (t.years / 2) + years
}

export function talksLeft(state: GameState): number {
  const t = contractOf(state).talks
  return MAX_TALKS - (t && t.season === state.season.number ? t.attempts : 0)
}

export function negotiationBlocker(state: GameState): string | null {
  if (state.gameOver) return 'Ohne Verein gibt es nichts zu verhandeln.'
  if (talksLeft(state) <= 0) return 'Der Vorstand verhandelt erst in der nächsten Saison wieder.'
  return null
}

/**
 * Bedingungen vorschlagen. Angenommen, wenn sie die Verhandlungsmacht nicht
 * übersteigen; sonst Gegenangebot (Gehalt, das passen würde) oder Abbruch.
 */
export function negotiateContract(prev: GameState, terms: CoachTerms): TransferResult {
  const blocker = negotiationBlocker(prev)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const years = Math.max(MIN_YEARS, Math.min(MAX_YEARS, Math.round(terms.years)))
  const t: CoachTerms = {
    salary: roundPay(terms.salary),
    years,
    bonuses: { promotion: roundPay(terms.bonuses.promotion), title: roundPay(terms.bonuses.title), objective: roundPay(terms.bonuses.objective) },
    severance: Math.max(0, Math.min(1, terms.severance)),
  }
  const state = structuredClone(prev)
  const c = ensureContract(state)
  const limit = 1 + leverage(state)
  const d = demandIndex(state, t)
  const market = clubMarketSalary(state)
  if (d <= limit + 1e-9) {
    const until = firstSeason(state) + years - 1
    state.coachContract = { teamId: state.userTeamId, salary: t.salary, until, bonuses: t.bonuses, severance: t.severance, talks: c.talks }
    const greedy = t.salary > market * 1.15
    if (greedy) state.boardConfidence = Math.max(0, state.boardConfidence - 3)
    if (t.salary >= market) state.stats.coachDeals = (state.stats.coachDeals ?? 0) + 1
    const text = `Neuer Vertrag: ${formatMoney(t.salary)} je Saison bis ${seasonText(state, until)}.${greedy ? ' Der Vorstand findet das teuer.' : ''}`
    state.news.push(newsItem(state, text, 'vorstand'))
    return { state, outcome: 'angenommen', message: text }
  }
  const talks = c.talks && c.talks.season === state.season.number ? c.talks : { season: state.season.number, attempts: 0 }
  talks.attempts++
  c.talks = talks
  // Gehalt, bei dem die übrigen Bedingungen gerade noch passen
  const rest = d - t.salary / Math.max(1, market)
  const counter = floorPay(market * (limit - rest))
  if (talks.attempts >= MAX_TALKS || counter < market * 0.5) {
    return { state, outcome: 'abgelehnt', message: 'Der Vorstand lehnt ab und beendet die Gespräche für diese Saison.' }
  }
  return {
    state,
    outcome: 'gegenangebot',
    message: `Zu teuer. Mit diesen Prämien und dieser Laufzeit bietet der Vorstand ${formatMoney(counter)} je Saison.`,
    counter,
  }
}

/** Saisonende: Prämien aufs private Konto (verändert state) */
export function payCoachBonuses(state: GameState, summary: Pick<SeasonSummary, 'objectiveMet' | 'place' | 'cup' | 'euro' | 'dismissed'>, promoted: boolean): string[] {
  if (state.gameOver) return []
  const c = ensureContract(state)
  const news: string[] = []
  const pay = (amount: number, text: string) => {
    if (amount <= 0) return
    addPrivate(state, amount, text, 'praemie')
    news.push(`${text}: ${formatMoney(amount)} aufs Privatkonto.`)
  }
  if (promoted) pay(c.bonuses.promotion, 'Aufstiegsprämie')
  if (seasonTitles(summary) > 0) pay(c.bonuses.title, 'Titelprämie')
  if (summary.objectiveMet) pay(c.bonuses.objective, 'Prämie für das Saisonziel')
  return news
}

/** Saisonende: Läuft der Vertrag aus, verlängert der Vorstand zu seinen Bedingungen (verändert state) */
export function extendIfExpiring(state: GameState): string | null {
  if (state.gameOver) return null
  const c = ensureContract(state)
  if (c.until > state.season.number) return null
  const offer = boardOffer(state)
  c.until = state.season.number + offer.years
  c.salary = Math.max(c.salary, offer.salary)
  c.bonuses = { ...offer.bonuses }
  return `Dein Vertrag wird um ${offer.years} Saisons verlängert (${formatMoney(c.salary)} je Saison). Nachverhandeln kannst du im Trainerprofil.`
}

/** Entlassung: Abfindung für die Restlaufzeit (verändert state) */
export function paySeverance(state: GameState): string | null {
  const c = state.coachContract
  if (!c || c.teamId !== state.userTeamId) return null
  const rounds = userLeague(state).matchdays.length
  const restSeason = state.seasonEnded ? 0 : Math.max(0, rounds - state.season.played) / Math.max(1, rounds)
  const remaining = Math.max(0, c.until - state.season.number) + restSeason
  const amount = roundPay(c.salary * remaining * c.severance)
  delete state.coachContract
  if (amount <= 0) return null
  addPrivate(state, amount, 'Abfindung', 'abfindung')
  return `Abfindung für die Restlaufzeit deines Vertrags: ${formatMoney(amount)} aufs Privatkonto.`
}

// Finanzen: Einnahmen, Ausgaben, Kontostand. Der Kontostand fällt nie unter 0.
// Alle Beträge skalieren mit dem Gehaltsbudget, damit das Spiel von der
// A-Klasse bis zur Bundesliga funktioniert.
import type { GameState, LedgerKind, Team } from '../types'
import { leagueOf } from './query'
import { roundMoney } from './value'
import { levelDef } from './world'

export const LEDGER_LABEL: Record<LedgerKind, string> = {
  zuschauer: 'Zuschauereinnahmen',
  tv: 'Fernsehgeld',
  praemie: 'Siegprämien',
  sponsor: 'Sponsoring',
  gehalt: 'Gehälter',
  'ablöse-ein': 'Transfererlöse',
  'ablöse-aus': 'Ablösesummen',
  handgeld: 'Handgelder',
  pokal: 'Pokalprämien',
  jugend: 'Jugendscouting',
  scouting: 'Scout-Berichte',
}

export function payroll(state: Pick<GameState, 'players'>, teamId: string): number {
  let sum = 0
  for (const p of Object.values(state.players)) if (p.teamId === teamId) sum += p.salary
  return sum
}

/** Anteil des Gehaltsbudgets, den Zuschauer, Fernsehgeld und Sponsoren zusammen decken */
export const MEDIA_SHARE = 0.8

/** Spielklasse und Spieltage der Liga eines Vereins */
function leagueInfo(state: Pick<GameState, 'leagues' | 'teams'>, teamId: string): { level: number; rounds: number } {
  const l = leagueOf(state, teamId)
  return { level: l?.level ?? 4, rounds: Math.max(1, l?.matchdays.length ?? 34) }
}

/** Eintrittspreis pro Zuschauer (je nach Spielklasse) */
export function ticketPrice(level: number): number {
  return levelDef(level).ticket
}

/** Profiligen bekommen Fernsehgeld, Amateure leben von Sponsoren */
export function mediaKind(level: number): LedgerKind {
  return levelDef(level).pro ? 'tv' : 'sponsor'
}

/** Erwartete Zuschauer eines Heimspiels (ohne Zufall) */
export function expectedAttendance(team: Team, level: number, opts: { place?: number; size?: number; awayRep?: number } = {}): number {
  const def = levelDef(level)
  const [lo, hi] = def.strength
  const rel = (x: number) => Math.max(0, Math.min(3, (x - lo) / (hi - lo)))
  const size = opts.size ?? def.size
  const place = opts.place ?? size / 2
  const table = 1 + ((size / 2 - place) / size) * 0.4
  const opponent = 1 + (opts.awayRep === undefined ? 0.05 : rel(opts.awayRep) * 0.1)
  return Math.min(team.stadium.capacity, def.fans * (0.6 + rel(team.reputation)) * table * opponent)
}

/** Erwartete Zuschauereinnahmen einer ganzen Saison */
export function expectedGate(team: Team, level: number, rounds: number): number {
  return (expectedAttendance(team, level) * ticketPrice(level) * rounds) / 2
}

/** Fernsehgeld bzw. Sponsoring pro Spieltag: deckt mit den Zuschauern das Gehaltsbudget */
export function mediaMoney(team: Team, level: number, rounds: number): number {
  const season = Math.max(team.salaryBudget * 0.1, team.salaryBudget * MEDIA_SHARE - expectedGate(team, level, rounds))
  return roundMoney(season / rounds)
}

/** Siegprämie des Sponsors */
export function winBonus(team: Team): number {
  return roundMoney(team.salaryBudget * 0.012)
}

/** Prämie für den Tabellenplatz am Saisonende */
export function placementBonus(team: Team, place: number, size: number): number {
  return roundMoney(team.salaryBudget * (0.04 + (0.12 * (size - place)) / Math.max(1, size - 1)))
}

/**
 * Bucht Geld auf ein Vereinskonto. Ausgaben werden gekappt, sodass der
 * Kontostand nie negativ wird. Gibt den tatsächlich gebuchten Betrag zurück.
 */
export function book(
  state: GameState,
  teamId: string,
  amount: number,
  kind: LedgerKind,
  text: string,
  matchday = state.season.played + 1,
): number {
  const team = state.teams.find((t) => t.id === teamId)
  if (!team) return 0
  const applied = amount < 0 ? -Math.min(team.balance, -amount) : amount
  team.balance += applied
  if (teamId === state.userTeamId && applied !== 0) {
    state.ledger.push({ season: state.season.number, matchday, kind, amount: applied, text })
  }
  return applied
}

/** Finanzen eines Spiels: Zuschauer für das Heimteam, Fernsehgeld, Prämien, Gehälter */
export function applyMatchFinances(state: GameState, homeId: string, awayId: string, homeGoals: number, awayGoals: number, attendance: number): void {
  const home = state.teams.find((t) => t.id === homeId)!
  const away = state.teams.find((t) => t.id === awayId)!
  const { level, rounds } = leagueInfo(state, home.id)
  book(state, home.id, attendance * ticketPrice(level), 'zuschauer', `${attendance.toLocaleString('de-DE')} Zuschauer gegen ${away.shortName}`)
  const kind = mediaKind(level)
  for (const team of [home, away]) {
    book(state, team.id, mediaMoney(team, level, rounds), kind, kind === 'tv' ? 'Fernsehgeld' : 'Sponsoring')
    const won = team.id === home.id ? homeGoals > awayGoals : awayGoals > homeGoals
    if (won) book(state, team.id, winBonus(team), 'praemie', 'Siegprämie')
    book(state, team.id, -Math.round(payroll(state, team.id) / rounds), 'gehalt', 'Gehälter')
  }
}

export interface FinanceSummary {
  income: { kind: LedgerKind; amount: number }[]
  expenses: { kind: LedgerKind; amount: number }[]
  totalIncome: number
  totalExpenses: number
}

/** Summen der aktuellen Saison nach Art */
export function seasonFinances(state: GameState, season = state.season.number): FinanceSummary {
  const sums = new Map<LedgerKind, number>()
  for (const e of state.ledger) if (e.season === season) sums.set(e.kind, (sums.get(e.kind) ?? 0) + e.amount)
  const entries = [...sums.entries()].map(([kind, amount]) => ({ kind, amount }))
  const income = entries.filter((e) => e.amount > 0).sort((a, b) => b.amount - a.amount)
  const expenses = entries.filter((e) => e.amount < 0).sort((a, b) => a.amount - b.amount)
  return {
    income,
    expenses,
    totalIncome: income.reduce((s, e) => s + e.amount, 0),
    totalExpenses: expenses.reduce((s, e) => s + e.amount, 0),
  }
}

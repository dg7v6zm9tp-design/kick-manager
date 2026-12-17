// Finanzen: Einnahmen, Ausgaben, Kontostand. Der Kontostand fällt nie unter 0.
import type { GameState, LedgerKind, Team } from '../types'

export const LEDGER_LABEL: Record<LedgerKind, string> = {
  zuschauer: 'Zuschauereinnahmen',
  tv: 'Fernsehgeld',
  praemie: 'Siegprämien',
  sponsor: 'Sponsoring',
  gehalt: 'Gehälter',
  'ablöse-ein': 'Transfererlöse',
  'ablöse-aus': 'Ablösesummen',
  handgeld: 'Handgelder',
}

export function payroll(state: Pick<GameState, 'players'>, teamId: string): number {
  let sum = 0
  for (const p of Object.values(state.players)) if (p.teamId === teamId) sum += p.salary
  return sum
}

/** Eintrittspreis pro Zuschauer */
export function ticketPrice(team: Team): number {
  return Math.round(8 + team.reputation * 0.2)
}

/** Fernsehgeld pro Spieltag – deckt das Gehaltsbudget */
export function tvMoney(team: Team): number {
  return Math.round((team.salaryBudget * 0.8) / 18 / 1000) * 1000
}

/** Siegprämie des Sponsors */
export function winBonus(team: Team): number {
  return Math.round((40_000 + team.reputation * 1_200) / 10_000) * 10_000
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
  book(state, home.id, attendance * ticketPrice(home), 'zuschauer', `${attendance.toLocaleString('de-DE')} Zuschauer gegen ${away.shortName}`)
  for (const team of [home, away]) {
    book(state, team.id, tvMoney(team), 'tv', 'Fernsehgeld')
    const won = team.id === home.id ? homeGoals > awayGoals : awayGoals > homeGoals
    if (won) book(state, team.id, winBonus(team), 'praemie', 'Siegprämie')
    book(state, team.id, -Math.round(payroll(state, team.id) / 18), 'gehalt', 'Gehälter')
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

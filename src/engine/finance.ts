// Finanzen: Einnahmen, Ausgaben, Kontostand. Der Kontostand fällt nie unter 0;
// was der eigene Verein nicht bezahlen kann, wird zur Verbindlichkeit (license.ts).
// Alle Beträge skalieren mit der Wirtschaftskraft (team.economy), damit das Spiel
// von der untersten Kreisklasse bis zur Bundesliga funktioniert.
import type { GameState, LedgerKind, SideDeal, SideSlot, Team } from '../types'
import { leagueOf } from './query'
import { roundMoney } from './value'
import { levelDef, LEVELS } from './world'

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
  stadion: 'Stadionausbau',
  strafe: 'Strafen',
  personal: 'Mitarbeiter',
  europa: 'Europapokal',
  akademie: 'Jugendakademie',
  umbuchung: 'Umschichtung (alt)',
  fans: 'Fanarbeit',
  fanartikel: 'Fanartikel',
  anlagen: 'Trainingsgelände und Fanshop',
  schulden: 'Schuldentilgung',
  u23: 'Zweite Mannschaft',
}

export function payroll(state: Pick<GameState, 'players'>, teamId: string): number {
  let sum = 0
  for (const p of Object.values(state.players)) if (p.teamId === teamId) sum += p.salary
  return sum
}

/** Anteil der Wirtschaftskraft, den Zuschauer, Fernsehgeld und Sponsoren zusammen decken */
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

/** Preisstufen der Eintrittskarten des eigenen Vereins (Faktor auf den Normalpreis der Klasse) */
export const TICKET_LEVELS = [
  { label: 'Fanpreis', factor: 0.6 },
  { label: 'Günstig', factor: 0.8 },
  { label: 'Normal', factor: 1 },
  { label: 'Gehoben', factor: 1.25 },
  { label: 'Teuer', factor: 1.5 },
] as const
export const NORMAL_TICKET = 2
/** Wie stark die Nachfrage auf den Preis reagiert (unter 1: teurer bringt etwas mehr Geld, aber leerere Ränge) */
export const PRICE_ELASTICITY = 0.8

/** Nachfrage bei einem Preisfaktor im Verhältnis zum Normalpreis */
export function demandFactor(priceFactor: number): number {
  return priceFactor ** -PRICE_ELASTICITY
}

/** Preisfaktor eines Vereins: Nur der eigene Verein weicht vom Normalpreis ab */
export function ticketFactor(state: Pick<GameState, 'userTeamId' | 'gameOver' | 'ticket'>, teamId: string): number {
  if (teamId !== state.userTeamId || state.gameOver) return 1
  return TICKET_LEVELS[state.ticket]?.factor ?? 1
}

/** Eintrittspreis eines Heimspiels in Euro, auf 50 Cent gerundet */
export function gatePrice(state: Pick<GameState, 'userTeamId' | 'gameOver' | 'ticket'>, teamId: string, level: number, factor = ticketFactor(state, teamId)): number {
  return Math.max(0.5, Math.round(ticketPrice(level) * factor * 2) / 2)
}

/** Plätze ohne eigenen Ausbau */
export function baseCapacity(team: Team): number {
  return team.stadium.capacity - (team.stadium.built ?? 0)
}

/** Während eines Ausbaus ist dieser Anteil der Plätze gesperrt */
export const CONSTRUCTION_LOSS = 0.15

/** Nutzbare Plätze (während des eigenen Ausbaus weniger, beim Neubau nicht) */
export function usableCapacity(state: Pick<GameState, 'stadiumBuild'>, team: Team): number {
  const b = state.stadiumBuild
  return b && b.teamId === team.id && !b.newStadium ? Math.round(team.stadium.capacity * (1 - CONSTRUCTION_LOSS)) : team.stadium.capacity
}

/** Ab dieser Auslastung trägt das volle Haus die Mannschaft */
export const FULL_HOUSE = 0.9
/** Ab dieser Auslastung gilt ein Spiel als ausverkauft */
export const SOLD_OUT = 0.98
/** Mannschaftsstärke vor vollem Haus */
export const FULL_HOUSE_BONUS = 1.02

/** Profiligen bekommen Fernsehgeld, Amateure leben von Sponsoren */
export function mediaKind(level: number): LedgerKind {
  return levelDef(level).pro ? 'tv' : 'sponsor'
}

/** Stützpunkte des Vereinspotenzials: mittleres Ansehen einer Klasse → Fans dieser Klasse */
let pullPoints: [number, number][] | null = null
function pullTable(): [number, number][] {
  return (pullPoints ??= LEVELS.map((d) => [(d.strength[0] + d.strength[1]) / 2, d.fans] as [number, number]).sort((a, b) => a[0] - b[0]))
}

/**
 * Zuschauerpotenzial eines Vereins aus seinem Ansehen, unabhängig von der Spielklasse:
 * Ein Verein mit dem mittleren Ansehen einer Klasse zieht so viele Fans wie diese Klasse.
 * Dazwischen wird logarithmisch gemittelt, darüber und darunter fortgeschrieben.
 */
export function clubPull(reputation: number): number {
  const pts = pullTable()
  let i = pts.findIndex(([x]) => x >= reputation)
  if (i <= 0) i = i === 0 ? 1 : pts.length - 1
  const [x0, y0] = pts[i - 1]
  const [x1, y1] = pts[i]
  const t = (Math.min(99, reputation) - x0) / (x1 - x0)
  return y0 * (y1 / y0) ** t
}

/** Gewicht des Vereins gegenüber der Spielklasse bei der Zuschauernachfrage */
export const PULL_WEIGHT = 0.5
/** Nachfrage eines Vereins mit mittlerem Ansehen im Verhältnis zu den Fans der Klasse */
export const CROWD_SCALE = 1.1

/**
 * Erwartete Zuschauer eines Heimspiels (ohne Zufall). Ohne Angaben zum Normalpreis
 * und mit allen Plätzen des Stadions; capacity = Infinity liefert die reine Nachfrage.
 * Die Nachfrage mischt die Spielklasse (Gegner, Medien) mit der Größe des Vereins
 * (Ansehen): Ein Aufstieg bringt so immer mehr Zuschauer, auch wenn das Ansehen
 * erst nach und nach zur neuen Klasse aufschließt.
 */
export function expectedAttendance(
  team: Team,
  level: number,
  opts: { place?: number; size?: number; awayRep?: number; price?: number; capacity?: number } = {},
): number {
  const def = levelDef(level)
  const [lo, hi] = def.strength
  const rel = (x: number) => Math.max(0, Math.min(3, (x - lo) / (hi - lo)))
  const size = opts.size ?? def.size
  const place = opts.place ?? size / 2
  const table = 1 + ((size / 2 - place) / size) * 0.4
  const opponent = 1 + (opts.awayRep === undefined ? 0.05 : rel(opts.awayRep) * 0.1)
  const base = def.fans ** (1 - PULL_WEIGHT) * clubPull(team.reputation) ** PULL_WEIGHT * CROWD_SCALE
  const demand = base * table * opponent * demandFactor(opts.price ?? 1)
  return Math.min(opts.capacity ?? team.stadium.capacity, demand)
}

/** Erwartete Zuschauereinnahmen einer Saison zum Normalpreis, ohne eigenen Stadionausbau */
export function expectedGate(team: Team, level: number, rounds: number): number {
  return (expectedAttendance(team, level, { capacity: baseCapacity(team) }) * ticketPrice(level) * rounds) / 2
}

/** Fernsehgeld bzw. Sponsoring pro Spieltag: deckt mit den Zuschauern 80 % der Wirtschaftskraft */
export function mediaMoney(team: Team, level: number, rounds: number): number {
  const season = Math.max(team.economy * 0.1, team.economy * MEDIA_SHARE - expectedGate(team, level, rounds))
  return roundMoney(season / rounds)
}

/** Siegprämie des Sponsors */
export function winBonus(team: Team): number {
  return roundMoney(team.economy * 0.012)
}

/** Anteil von Fernsehgeld bzw. Sponsoring, den der Hauptsponsor des eigenen Vereins stellt */
export const SPONSOR_SHARE = 0.4

/** Grundbetrag des Hauptsponsors je Ligaspiel (Maßstab für die Angebote) */
export function sponsorBase(team: Team, level: number, rounds: number): number {
  return Math.round(mediaMoney(team, level, rounds) * SPONSOR_SHARE)
}

/** Anteile am Fernsehgeld bzw. Sponsoring, die die Nebensponsoren übernehmen (ohne Vertrag zahlt sie die Liga) */
export const SIDE_SHARE: Record<SideSlot, number> = { stadion: 0.1, banden: 0.06, aermel: 0.05, ausruester: 0.05, training: 0.02, vip: 0.04 }

/** Nebensponsoren mit laufendem Vertrag */
export function activeSideDeals(state: Pick<GameState, 'sideDeals' | 'season' | 'gameOver'>): SideDeal[] {
  if (state.gameOver) return []
  return (state.sideDeals ?? []).filter((d) => (d.until ?? 0) >= state.season.number)
}

/** Was die Nebensponsoren vom Sponsoring je Spieltag ersetzen */
export function sideCut(deals: SideDeal[], media: number): number {
  return deals.reduce((s, d) => s + Math.round(media * SIDE_SHARE[d.slot]), 0)
}

/** Zahlung eines Nebensponsors an einem Ligaspieltag */
export function sidePayment(d: SideDeal, rounds: number, home: boolean, attendance: number, capacity: number): number {
  let sum = d.perSeason / Math.max(1, rounds)
  if (home) {
    sum += (d.perFan ?? 0) * attendance
    sum += (d.perHome ?? 0) * (0.5 + 0.5 * Math.min(1, attendance / Math.max(1, capacity)))
  }
  return Math.round(sum)
}

/** Aufschlag des Ausrüsters auf den Fanartikel-Umsatz */
export function sideShopBonus(state: Pick<GameState, 'sideDeals' | 'season' | 'gameOver'>): number {
  return activeSideDeals(state).reduce((s, d) => s + (d.shopBonus ?? 0), 0)
}

/** Prämie für den Tabellenplatz am Saisonende */
export function placementBonus(team: Team, place: number, size: number): number {
  return roundMoney(team.economy * (0.04 + (0.12 * (size - place)) / Math.max(1, size - 1)))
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
  // Was der eigene Verein nicht bezahlen kann, wird zur Verbindlichkeit
  if (teamId === state.userTeamId && applied > amount) state.debt = (state.debt ?? 0) + (applied - amount)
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
  book(state, home.id, Math.round(attendance * gatePrice(state, home.id, level)), 'zuschauer', `${attendance.toLocaleString('de-DE')} Zuschauer gegen ${away.shortName}`)
  const kind = mediaKind(level)
  for (const team of [home, away]) {
    // Haupt- und Nebensponsoren des eigenen Vereins ersetzen einen Teil des Sponsorings (der Hauptsponsor auch die Siegprämie)
    const own = team.id === state.userTeamId && !state.gameOver
    const deal = own ? state.sponsor : null
    const side = own ? activeSideDeals(state) : []
    const media = mediaMoney(team, level, rounds)
    book(state, team.id, media - (deal ? sponsorBase(team, level, rounds) : 0) - sideCut(side, media), kind, kind === 'tv' ? 'Fernsehgeld' : 'Sponsoring')
    if (deal) book(state, team.id, deal.perMatch, 'sponsor', `Hauptsponsor ${deal.name}`)
    if (side.length > 0) {
      const isHome = team.id === home.id
      const paid = side.reduce((s, d) => s + sidePayment(d, rounds, isHome, attendance, team.stadium.capacity), 0)
      book(state, team.id, paid, 'sponsor', side.length === 1 ? `Nebensponsor ${side[0].name}` : `${side.length} Nebensponsoren`)
    }
    const won = team.id === home.id ? homeGoals > awayGoals : awayGoals > homeGoals
    if (won) book(state, team.id, deal ? deal.winBonus : winBonus(team), 'praemie', deal ? `Siegprämie ${deal.name}` : 'Siegprämie')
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

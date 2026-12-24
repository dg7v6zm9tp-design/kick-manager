// Verein: Stadionausbau, Eintrittspreise und Hauptsponsor des eigenen Vereins.
// Der Ausbau kostet Geld und dauert einige Ligaspieltage, in denen ein Teil der
// Plätze gesperrt ist. Billige Karten füllen das Stadion (volles Haus stärkt die
// Mannschaft), teure bringen mehr Geld. Der Hauptsponsor wird vor jeder Saison
// gewählt: Festbetrag, hohe Siegprämie oder Prämie für das Saisonziel.
import type { GameState, NewsItem, Objective, SponsorDeal, SponsorKind, Team } from '../types'
import {
  book,
  expectedAttendance,
  FULL_HOUSE,
  SOLD_OUT,
  sponsorBase,
  ticketFactor,
  ticketPrice,
  TICKET_LEVELS,
  usableCapacity,
  winBonus,
} from './finance'
import { fanCrowdFactor } from './fans'
import { leagueOf, teamById, userLeague } from './query'
import type { Rng } from './rng'
import { expectedPoints, tablePlace } from './table'
import type { TransferResult } from './transfers'
import { roundMoney } from './value'
import { levelDef } from './world'
import { derbyCrowd } from './rivals'
import { addMilestone } from './milestones'

// ---------------------------------------------------------------- Stadion

export interface BuildOption {
  label: string
  /** Ausbau mindestens in diesem Verhältnis zur aktuellen Kapazität … */
  share: number
  /** … und mindestens in diesem Verhältnis zur Ausbaugrenze der Spielklasse */
  limitShare: number
  /** Dauer in Ligaspieltagen */
  total: number
  /** Faktor auf die Kosten je Platz */
  costFactor: number
  /** Neubau bis zur Ausbaugrenze: Das alte Stadion bleibt bis zum Umzug ganz nutzbar */
  newStadium?: boolean
}

export const BUILD_OPTIONS: readonly BuildOption[] = [
  { label: 'Zusatztribüne', share: 0.1, limitShare: 0.04, total: 3, costFactor: 1 },
  { label: 'Neue Tribüne', share: 0.25, limitShare: 0.1, total: 6, costFactor: 1 },
  { label: 'Großer Umbau', share: 0.5, limitShare: 0.25, total: 12, costFactor: 1 },
  { label: 'Stadionneubau', share: 0, limitShare: 1, total: 24, costFactor: 0.85, newStadium: true },
]
/** Größtes Stadion überhaupt (Ausbaugrenze der Bundesliga) */
export const MAX_CAPACITY = 80_000
export const MIN_SEATS = 100
/** Ein Neubau lohnt sich nur, wenn noch mindestens dieser Anteil bis zur Ausbaugrenze fehlt */
export const NEW_STADIUM_GAP = 0.4
/** Ein neuer Platz kostet so viele Eintrittskarten zum Normalpreis */
export const SEAT_COST_FACTOR = 60
/** Die Sommerpause zählt für den Bau so viele Spieltage */
export const SUMMER_BUILD = 6

/** Bis zu dieser Größe darf der eigene Verein in einer Spielklasse ausbauen */
export function capacityLimit(level: number): number {
  return levelDef(level).maxCapacity
}

/** Zusätzliche Plätze einer Ausbaustufe, höchstens bis zur Ausbaugrenze */
export function buildSeats(capacity: number, share: number, limit = MAX_CAPACITY, limitShare = 0): number {
  const raw = Math.max(MIN_SEATS, capacity * share, limit * limitShare)
  const step = raw >= 5000 ? 500 : raw >= 1000 ? 100 : 50
  return Math.max(0, Math.min(limit - capacity, Math.round(raw / step) * step))
}

/** Kosten eines neuen Platzes in dieser Spielklasse */
export function seatCost(level: number): number {
  return ticketPrice(level) * SEAT_COST_FACTOR
}

export interface BuildOffer extends BuildOption {
  index: number
  seats: number
  cost: number
}

/**
 * Ausbaustufen für das Stadion des eigenen Vereins. Die Stufen wachsen mit der
 * Ausbaugrenze der Spielklasse, damit auch ein kleines Stadion nach Aufstiegen
 * schnell mitwachsen kann; gleich große Stufen erscheinen nur einmal (die schnellste).
 */
export function buildOffers(state: GameState): BuildOffer[] {
  const team = teamById(state, state.userTeamId)
  const level = userLeague(state).level
  const capacity = team.stadium.capacity
  const limit = capacityLimit(level)
  const seen = new Set<number>()
  const out: BuildOffer[] = []
  BUILD_OPTIONS.forEach((o, index) => {
    if (o.newStadium && limit - capacity < limit * NEW_STADIUM_GAP) return
    const seats = buildSeats(capacity, o.share, limit, o.limitShare)
    if (seats <= 0 || seen.has(seats)) return
    seen.add(seats)
    out.push({ ...o, index, seats, cost: roundMoney(seats * seatCost(level) * o.costFactor) })
  })
  return out
}

/** Warum gerade nicht gebaut werden kann (oder null) */
export function buildBlocker(state: GameState, offer?: BuildOffer): string | null {
  if (state.gameOver) return 'Du bist ohne Verein.'
  if (state.stadiumBuild) return 'Es wird schon gebaut.'
  if (offer && offer.cost > teamById(state, state.userTeamId).balance) return 'Dafür reicht der Kontostand nicht.'
  return null
}

/** Stadionausbau beauftragen: Kosten sofort, Plätze nach der Bauzeit */
export function startBuild(prev: GameState, index: number): TransferResult {
  const offer = buildOffers(prev).find((o) => o.index === index)
  if (!offer) return { state: prev, outcome: 'fehler', message: 'Das Stadion hat die Ausbaugrenze dieser Spielklasse erreicht.' }
  const blocker = buildBlocker(prev, offer)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const team = teamById(state, state.userTeamId)
  book(state, team.id, -offer.cost, 'stadion', `${offer.label}: ${offer.seats.toLocaleString('de-DE')} Plätze`)
  state.stadiumBuild = { teamId: team.id, label: offer.label, seats: offer.seats, cost: offer.cost, total: offer.total, left: offer.total }
  if (offer.newStadium) state.stadiumBuild.newStadium = true
  const meanwhile = offer.newStadium ? 'Bis zum Umzug bleibt das alte Stadion ganz nutzbar.' : 'Bis dahin ist ein Teil des Stadions gesperrt.'
  return {
    state,
    outcome: 'angenommen',
    message: `${offer.label} beauftragt: ${offer.seats.toLocaleString('de-DE')} Plätze in ${offer.total} Spieltagen. ${meanwhile}`,
  }
}

/** Plätze des fertigen Ausbaus freigeben */
function completeBuild(state: GameState): string {
  const b = state.stadiumBuild!
  const team = teamById(state, b.teamId)
  team.stadium.capacity += b.seats
  team.stadium.built = (team.stadium.built ?? 0) + b.seats
  state.stadiumBuild = null
  const what = b.newStadium ? 'Das neue Stadion ist fertig' : 'Der Stadionausbau ist fertig'
  addMilestone(state, {
    teamId: team.id,
    kind: 'verein',
    title: b.newStadium ? `Neues Stadion: ${team.stadium.name}` : `Stadionausbau: ${b.label}`,
    text: `${team.stadium.capacity.toLocaleString('de-DE')} Plätze`,
    weight: 2,
  })
  return `${what}: ${team.stadium.name} fasst jetzt ${team.stadium.capacity.toLocaleString('de-DE')} Zuschauer.`
}

/** Bau schreitet voran (nach jedem Ligaspieltag bzw. in der Sommerpause); gibt die Meldung zur Fertigstellung zurück */
export function progressBuild(state: GameState, matchdays = 1): string | null {
  const b = state.stadiumBuild
  if (!b) return null
  b.left = Math.max(0, b.left - matchdays)
  return b.left === 0 ? completeBuild(state) : null
}

/** Beim Vereinswechsel: Der bezahlte Ausbau wird für den alten Verein fertig */
export function settleBuildOnLeave(state: GameState): void {
  if (state.stadiumBuild) completeBuild(state)
}

// ---------------------------------------------------------------- Zuschauer

/** Erwartete Zuschauer eines Heimspiels des eigenen Vereins zu einer Preisstufe */
export function expectedHomeCrowd(state: GameState, ticket = state.ticket): { attendance: number; capacity: number; demand: number } {
  const team = teamById(state, state.userTeamId)
  const league = userLeague(state)
  const size = league.teamIds.length
  const place = league.played > 0 ? tablePlace(state, team.id) : size / 2
  const price = TICKET_LEVELS[ticket]?.factor ?? 1
  const demand = expectedAttendance(team, league.level, { place, size, price, capacity: Infinity }) * fanCrowdFactor(state, team.id)
  const capacity = usableCapacity(state, team)
  return { attendance: Math.min(capacity, demand), capacity, demand }
}

/** Volles Haus beim Heimspiel? Dann spielt die Mannschaft etwas stärker. */
export function fullHouse(state: GameState, teamId: string, opponentId: string): boolean {
  if (teamId !== state.userTeamId || state.gameOver) return false
  const team = teamById(state, teamId)
  const league = leagueOf(state, teamId)
  if (!league) return false
  const size = league.teamIds.length
  const place = league.played > 0 ? tablePlace(state, teamId) : size / 2
  const awayRep = state.teams.find((t) => t.id === opponentId)?.reputation
  const demand =
    expectedAttendance(team, league.level, { place, size, awayRep, price: ticketFactor(state, teamId), capacity: Infinity }) *
    fanCrowdFactor(state, teamId) *
    derbyCrowd(state, teamId, opponentId)
  return demand >= usableCapacity(state, team) * FULL_HOUSE
}

/** Heimspiele des eigenen Vereins in der laufenden Ligasaison: Zuschauer und Auslastung */
export function homeCrowdStats(state: GameState): { games: number; average: number; occupancy: number; soldOut: number } {
  const team = teamById(state, state.userTeamId)
  const league = userLeague(state)
  const games = league.matchdays.flat().filter((m) => m.homeId === team.id && m.result?.attendance !== undefined)
  if (games.length === 0) return { games: 0, average: 0, occupancy: 0, soldOut: 0 }
  const total = games.reduce((s, m) => s + (m.result!.attendance ?? 0), 0)
  const average = total / games.length
  const soldOut = games.filter((m) => (m.result!.attendance ?? 0) >= team.stadium.capacity * SOLD_OUT).length
  return { games: games.length, average, occupancy: Math.min(1, average / team.stadium.capacity), soldOut }
}

/** Preisstufe setzen */
export function setTicket(prev: GameState, ticket: number): GameState {
  if (ticket < 0 || ticket >= TICKET_LEVELS.length || ticket === prev.ticket) return prev
  return { ...prev, ticket }
}

// ---------------------------------------------------------------- Hauptsponsor

/** Ausgedachte Sponsoren: Profis bekommen Konzerne, Amateure den Betrieb aus dem Ort */
const PRO_SPONSORS = [
  'Alpenbank',
  'Isarwerk Energie',
  'Südstern Versicherung',
  'Bergquell Mineralwasser',
  'Donau Logistik',
  'Brennerwerk Motoren',
  'Weißblau Telekom',
  'Kronfeld Brauerei',
  'Hochland Baustoffe',
  'Lechtal Solar',
]
const AMATEUR_TRADES = ['Autohaus', 'Bäckerei', 'Getränke', 'Elektro', 'Zimmerei', 'Metzgerei', 'Sanitär', 'Malerbetrieb', 'Gasthof', 'Steuerkanzlei']
const AMATEUR_NAMES = ['Brandl', 'Huber', 'Wimmer', 'Maier', 'Seidl', 'Gruber', 'Lechner', 'Hofer', 'Kerscher', 'Reiter', 'Stadler', 'Pichler']

export const SPONSOR_KINDS: Record<SponsorKind, { label: string; text: string }> = {
  fest: { label: 'Festbetrag', text: 'Viel Geld pro Spiel, egal wie es läuft – aber nur eine kleine Siegprämie.' },
  sieg: { label: 'Siegprämie', text: 'Wenig Grundbetrag, dafür eine hohe Prämie für jeden Ligasieg.' },
  ziel: { label: 'Zielprämie', text: 'Mittlerer Grundbetrag und eine große Prämie, wenn das Saisonziel erreicht wird.' },
}

/** Rundung für Beträge je Spiel (auch kleine Summen bleiben fein abgestuft) */
export function roundPerMatch(x: number): number {
  const a = Math.max(0, x)
  if (a < 1_000) return Math.round(a / 10) * 10
  if (a < 10_000) return Math.round(a / 50) * 50
  if (a < 100_000) return Math.round(a / 500) * 500
  return roundMoney(a)
}

/** Siegquote, mit der ein Sponsor bei diesem Saisonziel rechnet */
export function expectedWinRate(objective: Objective, size: number): number {
  return Math.max(0.15, Math.min(0.8, expectedPoints(objective, size) / 3 - 0.05))
}

/**
 * Was der Hauptsponsor bei erwartetem Verlauf über die Saison zahlt: sein Anteil
 * am Sponsoring plus die übliche Siegprämie bei der erwarteten Siegquote.
 */
export function sponsorPot(team: Team, level: number, rounds: number, winRate: number): number {
  return sponsorBase(team, level, rounds) * rounds + winBonus(team) * winRate * rounds
}

/** Aufteilung des Topfs: fester Anteil, Anteil über Siege (bei erwarteter Quote), Zielprämie */
export const SPONSOR_SPLIT: Record<SponsorKind, { fixed: number; wins: number; goal: number }> = {
  fest: { fixed: 0.85, wins: 0.15, goal: 0 },
  sieg: { fixed: 0.3, wins: 0.77, goal: 0 },
  ziel: { fixed: 0.5, wins: 0.25, goal: 0.3 },
}

/**
 * Ein Angebot einer bestimmten Art. Bei der erwarteten Siegquote sind alle
 * Angebote etwa gleich viel wert; die Siegprämie lohnt sich, wenn die Mannschaft
 * öfter gewinnt als erwartet, die Zielprämie, wenn das Saisonziel erreicht wird.
 */
export function sponsorDeal(team: Team, level: number, rounds: number, kind: SponsorKind, name: string, winRate = 0.4): SponsorDeal {
  const pot = sponsorPot(team, level, rounds, winRate)
  const split = SPONSOR_SPLIT[kind]
  return {
    name,
    kind,
    perMatch: roundPerMatch((pot * split.fixed) / rounds),
    winBonus: roundPerMatch((pot * split.wins) / (winRate * rounds)),
    goalBonus: split.goal > 0 ? roundMoney(pot * split.goal) : 0,
  }
}

/** Drei Angebote (je eine Art) zu Saisonbeginn */
export function createSponsorOffers(state: GameState, rng: Rng): SponsorDeal[] {
  const team = teamById(state, state.userTeamId)
  const league = userLeague(state)
  const names = new Set<string>()
  const name = (): string => {
    for (;;) {
      const n = league.level <= 3 ? rng.pick(PRO_SPONSORS) : `${rng.pick(AMATEUR_TRADES)} ${rng.pick(AMATEUR_NAMES)}`
      if (!names.has(n)) {
        names.add(n)
        return n
      }
    }
  }
  const winRate = expectedWinRate(state.season.objective, league.teamIds.length)
  return (['fest', 'sieg', 'ziel'] as const).map((kind) => sponsorDeal(team, league.level, league.matchdays.length, kind, name(), winRate))
}

/** Neue Saison bzw. neuer Verein: Angebote statt Vertrag */
export function openSponsorTalks(state: GameState, rng: Rng): void {
  state.sponsor = null
  state.sponsorOffers = state.gameOver ? [] : createSponsorOffers(state, rng)
}

/** Hauptsponsor wählen (bis zum ersten Ligaspieltag) */
export function chooseSponsor(prev: GameState, index: number): TransferResult {
  if (prev.gameOver) return { state: prev, outcome: 'fehler', message: 'Du bist ohne Verein.' }
  if (prev.sponsor) return { state: prev, outcome: 'fehler', message: `Der Vertrag mit ${prev.sponsor.name} ist schon unterschrieben.` }
  const deal = prev.sponsorOffers[index]
  if (!deal) return { state: prev, outcome: 'fehler', message: 'Dieses Angebot gibt es nicht.' }
  const state = structuredClone(prev)
  state.sponsor = deal
  state.sponsorOffers = []
  return { state, outcome: 'angenommen', message: `${deal.name} ist neuer Hauptsponsor (${SPONSOR_KINDS[deal.kind].label}).` }
}

/** Vor dem ersten Ligaspieltag: Wer nicht gewählt hat, bekommt den Festbetrag */
export function ensureSponsor(state: GameState): NewsItem['text'] | null {
  if (state.sponsor || state.sponsorOffers.length === 0 || state.gameOver) return null
  const deal = state.sponsorOffers.find((o) => o.kind === 'fest') ?? state.sponsorOffers[0]
  state.sponsor = deal
  state.sponsorOffers = []
  return `Du hast keinen Hauptsponsor gewählt – der Vorstand unterschreibt bei ${deal.name} (${SPONSOR_KINDS[deal.kind].label}).`
}

/** Zum Saisonende: Zielprämie des Hauptsponsors */
export function payGoalBonus(state: GameState, objectiveMet: boolean): string | null {
  const deal = state.sponsor
  if (!deal || deal.goalBonus <= 0 || state.gameOver || !objectiveMet) return null
  book(state, state.userTeamId, deal.goalBonus, 'sponsor', `Zielprämie ${deal.name}`, userLeague(state).matchdays.length)
  return `Saisonziel erreicht: ${deal.name} zahlt die Zielprämie von ${deal.goalBonus.toLocaleString('de-DE')} €.`
}

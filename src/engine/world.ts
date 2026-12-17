// Ligensystem: Spielklassen von der Bundesliga bis zur A-Klasse, Vereine,
// Detailgrad (nur die eigene Liga hat ausgespielte Kader).
import {
  AMATEUR_COLORS,
  BAYERNLIGA_NORD,
  BAYERNLIGA_SUED,
  BEZIRKE,
  BUNDESLIGA,
  CLUB_FORMS,
  DRITTE_LIGA,
  REGIONALLIGA_ANDERE,
  REGIONALLIGA_BAYERN,
  ZWEITE_BUNDESLIGA,
  type Bezirk,
  type BezirkId,
  type ClubSeed,
} from '../data/germany'
import type { GameState, League, Player, Team } from '../types'
import { squadStrength } from './ai'
import {
  clamp,
  defaultTactics,
  estimatedPayroll,
  generateCrest,
  generateFreeAgents,
  generateSchedule,
  generateSquad,
  setupTeam,
  type IdSource,
} from './generator'
import { repairLineup } from './lineup'
import { leagueById, userLeague } from './query'
import type { Rng } from './rng'
import { roundMoney } from './value'

export interface LevelDef {
  level: number
  size: number
  /** direkte Aufsteiger in die nächsthöhere Klasse */
  up: number
  /** Dritter spielt Relegation gegen den Drittletzten der höheren Klasse */
  playoff: boolean
  /** Stärkebereich der Vereine */
  strength: [number, number]
  /** Eintritt in Euro */
  ticket: number
  /** typische Stadiongröße erzeugter Vereine */
  capacity: number
  /** Zuschauernachfrage eines durchschnittlichen Vereins der Klasse */
  fans: number
  /** Profiliga mit Fernsehgeld */
  pro: boolean
}

export const LEVELS: LevelDef[] = [
  { level: 1, size: 18, up: 0, playoff: false, strength: [70, 86], ticket: 32, capacity: 30000, fans: 45000, pro: true },
  { level: 2, size: 18, up: 2, playoff: true, strength: [63, 71], ticket: 24, capacity: 20000, fans: 25000, pro: true },
  { level: 3, size: 20, up: 2, playoff: true, strength: [56, 64], ticket: 16, capacity: 10000, fans: 9000, pro: true },
  { level: 4, size: 18, up: 1, playoff: false, strength: [49, 57], ticket: 11, capacity: 4000, fans: 1800, pro: false },
  { level: 5, size: 18, up: 2, playoff: false, strength: [43, 50], ticket: 8, capacity: 2500, fans: 700, pro: false },
  { level: 6, size: 18, up: 2, playoff: false, strength: [37, 44], ticket: 6, capacity: 1500, fans: 350, pro: false },
  { level: 7, size: 16, up: 2, playoff: false, strength: [31, 38], ticket: 5, capacity: 800, fans: 200, pro: false },
  { level: 8, size: 14, up: 2, playoff: false, strength: [25, 32], ticket: 4, capacity: 500, fans: 120, pro: false },
  { level: 9, size: 14, up: 2, playoff: false, strength: [19, 26], ticket: 3, capacity: 300, fans: 80, pro: false },
  { level: 10, size: 14, up: 2, playoff: false, strength: [13, 21], ticket: 3, capacity: 200, fans: 60, pro: false },
]

export const LOWEST_LEVEL = LEVELS.length
/** Absteiger aus der 3. Liga (fest) */
export const DRITTE_LIGA_DOWN = 4
/** Vereinslose Spieler im Pool */
export const FREE_AGENTS = 24

export function levelDef(level: number): LevelDef {
  return LEVELS[clamp(level, 1, LOWEST_LEVEL) - 1]
}

export function bezirkById(id: string): Bezirk {
  return BEZIRKE.find((b) => b.id === id) ?? BEZIRKE[0]
}

export const leagueIdOf = (level: number) => `l${level}`
/** Vereine anderer Regionalligen (Auf- und Absteiger der 3. Liga) */
export const POOL_EXTERN = 'extern'
/** Vereine der anderen Bayernliga-Staffel */
export const POOL_BAYERN = 'extern-by'
/** Verein verlässt das Ligensystem (Abstieg in die B-Klasse) */
export const OUT = 'raus'

/** Feste Zahl an Absteigern je Spielklasse (Bundesliga und 2. Liga: 2 direkt + Relegation) */
export const FIXED_DOWN: Record<number, number> = { 1: 2, 2: 2, 3: 4, 4: 3, 5: 3, 6: 3, 7: 2, 8: 2, 9: 2, 10: 2 }

export function leagueNames(level: number, bezirk: Bezirk): { name: string; short: string } {
  switch (level) {
    case 1:
      return { name: 'Bundesliga', short: 'Bundesliga' }
    case 2:
      return { name: '2. Bundesliga', short: '2. Liga' }
    case 3:
      return { name: '3. Liga', short: '3. Liga' }
    case 4:
      return { name: 'Regionalliga Bayern', short: 'Regionalliga' }
    case 5:
      return { name: `Bayernliga ${bezirk.bayernliga}`, short: 'Bayernliga' }
    case 6:
      return { name: `Landesliga ${bezirk.landesliga}`, short: 'Landesliga' }
    case 7:
      return { name: `Bezirksliga ${bezirk.name}`, short: 'Bezirksliga' }
    case 8:
      return { name: `Kreisliga ${bezirk.kreis}`, short: 'Kreisliga' }
    case 9:
      return { name: `Kreisklasse ${bezirk.kreis}`, short: 'Kreisklasse' }
    default:
      return { name: `A-Klasse ${bezirk.kreis}`, short: 'A-Klasse' }
  }
}

/** Haushalt eines Vereins aus seiner Stärke */
export function budgetFor(rating: number): number {
  return roundMoney(estimatedPayroll(rating) * 1.12)
}

export function teamFromSeed(seed: ClubSeed, level: number, leagueId: string, rng: Rng, ids: IdSource): Team {
  const def = levelDef(level)
  const salaryBudget = budgetFor(seed.rating)
  return {
    id: ids.next('t'),
    name: seed.name,
    shortName: seed.short,
    abbr: seed.abbr,
    colors: { primary: seed.colors[0], secondary: seed.colors[1] },
    crest: generateCrest(rng),
    reputation: seed.rating,
    tactics: { formation: '4-4-2', style: 'ausgewogen', pressing: 'mittel' },
    lineup: [],
    balance: roundMoney(salaryBudget * (0.35 + rng.random() * 0.4)),
    salaryBudget,
    stadium: {
      name: seed.stadium ?? `Sportpark ${seed.short}`,
      capacity: seed.capacity ?? Math.round((def.capacity * (0.8 + rng.random() * 0.8)) / 50) * 50,
    },
    leagueId,
    rating: seed.rating,
    bavarian: seed.bavarian,
    reserve: seed.reserve,
    half: seed.half,
  }
}

/** Erzeugt Amateurvereine aus echten Ortsnamen eines Bezirks */
export function amateurSeeds(bezirk: Bezirk, level: number, count: number, used: Set<string>, rng: Rng): ClubSeed[] {
  const [lo, hi] = levelDef(level).strength
  const free = rng.shuffle(bezirk.places.filter((p) => !used.has(p)))
  const out: ClubSeed[] = []
  for (let i = 0; i < count; i++) {
    let place = free[i]
    let suffix = ''
    if (!place) {
      // Alle Orte vergeben: zweite Mannschaft eines Ortsvereins
      place = rng.pick(bezirk.places)
      suffix = ' II'
    }
    used.add(place)
    const form = rng.weighted(CLUB_FORMS, ([, w]) => w)[0]
    const colors = rng.pick(AMATEUR_COLORS)
    const rating = Math.round(lo + rng.random() * (hi - lo))
    out.push({
      name: `${form} ${place}${suffix}`,
      short: `${place}${suffix}`,
      abbr: place.replace(/[^A-Za-zÄÖÜäöü]/g, '').slice(0, 3).toUpperCase(),
      colors,
      rating,
      bavarian: true,
      reserve: false,
      half: bezirk.bayernliga,
    })
  }
  return out
}

export interface World {
  teams: Team[]
  leagues: League[]
}

/** Alle Ligen von der Bundesliga bis zur A-Klasse des gewählten Bezirks */
export function createWorld(rng: Rng, ids: IdSource, bezirkId: BezirkId): World {
  const bezirk = bezirkById(bezirkId)
  const used = new Set<string>()
  const real: Record<number, ClubSeed[]> = {
    1: BUNDESLIGA,
    2: ZWEITE_BUNDESLIGA,
    3: DRITTE_LIGA,
    4: REGIONALLIGA_BAYERN,
    5: bezirk.bayernliga === 'Nord' ? BAYERNLIGA_NORD : BAYERNLIGA_SUED,
  }
  // Orte, die schon durch echte Vereine vertreten sind, nicht doppelt vergeben
  for (const list of Object.values(real)) for (const c of list) used.add(c.short)
  const teams: Team[] = []
  const leagues: League[] = []
  for (const def of LEVELS) {
    const id = leagueIdOf(def.level)
    const seeds = real[def.level] ?? amateurSeeds(bezirk, def.level, def.size, used, rng)
    const leagueTeams = seeds.map((s) => teamFromSeed(s, def.level, id, rng, ids))
    teams.push(...leagueTeams)
    leagues.push({ id, level: def.level, ...leagueNames(def.level, bezirk), kind: 'liga', teamIds: leagueTeams.map((t) => t.id), matchdays: [], played: 0 })
  }
  for (const s of REGIONALLIGA_ANDERE) teams.push(teamFromSeed(s, 4, POOL_EXTERN, rng, ids))
  for (const s of bezirk.bayernliga === 'Nord' ? BAYERNLIGA_SUED : BAYERNLIGA_NORD) teams.push(teamFromSeed(s, 5, POOL_BAYERN, rng, ids))
  return { teams, leagues }
}

/** Neuer Spielplan für jede Liga */
export function scheduleLeagues(leagues: League[], rng: Rng, ids: IdSource): void {
  for (const l of leagues) {
    l.matchdays = generateSchedule(l.teamIds, rng, ids)
    l.played = 0
  }
}

/** Neuer Amateurverein für eine Spielklasse (Aufsteiger aus Parallelstaffeln) */
export function newAmateurTeam(state: GameState, level: number, rng: Rng, ids: IdSource): Team {
  const own = bezirkById(state.bezirk)
  // Bayernliga: Aufsteiger aus allen Landesligen der eigenen Hälfte
  const bezirk = level === 5 ? rng.pick(BEZIRKE.filter((b) => b.bayernliga === own.bayernliga)) : level === 4 ? rng.pick(BEZIRKE.filter((b) => b.bayernliga !== own.bayernliga)) : own
  const used = new Set(state.teams.map((t) => t.shortName))
  const [seed] = amateurSeeds(bezirk, level, 1, used, rng)
  return teamFromSeed(seed, level, leagueIdOf(level), rng, ids)
}

// ---------------------------------------------------------------- Abfragen

export { leagueById, userLeague }

export function levelOfTeam(state: Pick<GameState, 'leagues'>, team: Team): number {
  return leagueById(state, team.leagueId)?.level ?? 4
}

/** Ligen des Ligensystems (ohne Jugend) von oben nach unten */
export function senior(state: Pick<GameState, 'leagues'>): League[] {
  return state.leagues.filter((l) => l.kind === 'liga').sort((a, b) => a.level - b.level)
}

/** Stärke eines Vereins: aus dem Kader, sonst der gespeicherte Wert */
export function teamRating(state: Pick<GameState, 'players' | 'teams'>, teamId: string): number {
  const team = state.teams.find((t) => t.id === teamId)
  const squad = Object.values(state.players).filter((p) => p.teamId === teamId)
  if (squad.length >= 11) return squadStrength(squad)
  return team?.rating ?? 40
}

/** Mittlere Stärke einer Spielklasse */
export function levelMean(level: number): number {
  const [lo, hi] = levelDef(level).strength
  return (lo + hi) / 2
}

/**
 * Detailgrad abgleichen: Vereine der eigenen Liga bekommen ausgespielte Kader,
 * alle anderen verlieren ihre Kader (ihre Stärke bleibt als Wert erhalten).
 * Vereinslose passen zur Spielklasse. Verändert state.
 */
export function syncDetail(state: GameState, rng: Rng, ids: IdSource): void {
  const league = userLeague(state)
  const detailed = new Set(league.teamIds)
  const byTeam = new Map<string, Player[]>()
  for (const p of Object.values(state.players)) {
    if (!p.teamId) continue
    const list = byTeam.get(p.teamId) ?? []
    list.push(p)
    byTeam.set(p.teamId, list)
  }
  for (const team of state.teams) {
    if (team.youthOf) continue
    const squad = byTeam.get(team.id) ?? []
    if (!detailed.has(team.id) && squad.length > 0) {
      team.rating = Math.round(squadStrength(squad))
      team.lineup = []
      for (const p of squad) {
        delete state.players[p.id]
        delete state.scouting[p.id]
      }
    } else if (detailed.has(team.id) && squad.length === 0) {
      const players = generateSquad(rng, ids, team.id, team.rating)
      for (const p of players) state.players[p.id] = p
      const { tactics, lineup } = setupTeam(players)
      team.tactics = team.id === state.userTeamId ? { ...team.tactics, formation: tactics.formation } : tactics
      team.lineup = lineup
      team.salaryBudget = roundMoney(players.reduce((s, p) => s + p.salary, 0) * 1.12)
    } else if (detailed.has(team.id)) {
      team.lineup = repairLineup(team.lineup.length === 11 ? team.lineup : [], team.tactics.formation, squad)
    }
  }
  // Vereinslose passend zur Spielklasse
  const mean = levelMean(league.level) - 4
  for (const p of Object.values(state.players)) {
    if (p.teamId === null && (p.strength > mean + 16 || p.strength < mean - 14)) {
      delete state.players[p.id]
      delete state.scouting[p.id]
    }
  }
  const free = Object.values(state.players).filter((p) => p.teamId === null).length
  if (free < FREE_AGENTS) for (const p of generateFreeAgents(rng, ids, FREE_AGENTS - free, mean)) state.players[p.id] = p
}

export { defaultTactics }

export type Zone = 'auf' | 'relegation' | 'ab' | null

/** Tabellenzone eines Platzes (Aufstieg, Relegation, Abstieg) für die Anzeige */
export function zoneOf(level: number, size: number, place: number): Zone {
  const def = levelDef(level)
  const up = level === 1 ? 0 : def.up
  const down = FIXED_DOWN[level] ?? 0
  if (place <= up) return 'auf'
  if (def.playoff && place === up + 1) return 'relegation'
  if (level <= 2 && place === size - down) return 'relegation'
  if (place > size - down) return 'ab'
  return null
}

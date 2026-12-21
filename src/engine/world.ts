// Ligensystem: Spielklassen von der Bundesliga bis zur untersten Kreisklasse, Vereine,
// Detailgrad (nur die eigene Liga hat ausgespielte Kader).
import {
  ALL_REAL_CLUBS,
  AMATEUR_COLORS,
  BUNDESLIGA,
  CLUB_FORMS,
  CLUB_FORMS_NORTH_EAST,
  DRITTE_LIGA,
  OBERLIGA_CLUBS,
  REGIONALLIGEN,
  ZWEITE_BUNDESLIGA,
  type ClubSeed,
} from '../data/germany'
import { regionById, REGIONS, type Region } from '../data/regions'
import { OBERLIGEN, oberligaById, REGIONALLIGA_NAMES, verbandById, type RegionalligaId } from '../data/verbaende'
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
  /** So weit darf der eigene Verein in dieser Klasse sein Stadion ausbauen */
  maxCapacity: number
  /** Profiliga mit Fernsehgeld */
  pro: boolean
}

export const LEVELS: LevelDef[] = [
  { level: 1, size: 18, up: 0, playoff: false, strength: [70, 86], ticket: 32, capacity: 30000, fans: 45000, maxCapacity: 80000, pro: true },
  { level: 2, size: 18, up: 2, playoff: true, strength: [63, 71], ticket: 24, capacity: 20000, fans: 25000, maxCapacity: 60000, pro: true },
  { level: 3, size: 20, up: 2, playoff: true, strength: [56, 64], ticket: 16, capacity: 10000, fans: 9000, maxCapacity: 35000, pro: true },
  { level: 4, size: 18, up: 1, playoff: false, strength: [49, 57], ticket: 11, capacity: 4000, fans: 1800, maxCapacity: 12000, pro: false },
  { level: 5, size: 18, up: 2, playoff: false, strength: [43, 50], ticket: 8, capacity: 2500, fans: 700, maxCapacity: 5000, pro: false },
  { level: 6, size: 18, up: 2, playoff: false, strength: [37, 44], ticket: 6, capacity: 1500, fans: 350, maxCapacity: 2500, pro: false },
  { level: 7, size: 16, up: 2, playoff: false, strength: [31, 38], ticket: 5, capacity: 800, fans: 200, maxCapacity: 1500, pro: false },
  { level: 8, size: 14, up: 2, playoff: false, strength: [25, 32], ticket: 4, capacity: 500, fans: 120, maxCapacity: 1000, pro: false },
  { level: 9, size: 14, up: 2, playoff: false, strength: [19, 26], ticket: 3, capacity: 300, fans: 80, maxCapacity: 700, pro: false },
  { level: 10, size: 14, up: 2, playoff: false, strength: [13, 21], ticket: 3, capacity: 200, fans: 60, maxCapacity: 500, pro: false },
]

export const LOWEST_LEVEL = LEVELS.length
/** Absteiger aus der 3. Liga (fest) */
export const DRITTE_LIGA_DOWN = 4
/** Vereinslose Spieler im Pool */
export const FREE_AGENTS = 24

export function levelDef(level: number): LevelDef {
  return LEVELS[clamp(level, 1, LOWEST_LEVEL) - 1]
}

export { regionById }

export const leagueIdOf = (level: number) => `l${level}`
/** Vereine anderer Regionalligen (Auf- und Absteiger der 3. Liga) */
export const POOL_EXTERN = 'extern'
/** Vereine der anderen Oberligen derselben Regionalliga */
export const POOL_OBERLIGA = 'extern-ol'
/** Verein verlässt das Ligensystem (Abstieg unter die unterste Klasse) */
export const OUT = 'raus'

/** Feste Zahl an Absteigern je Spielklasse (Bundesliga und 2. Liga: 2 direkt + Relegation) */
export const FIXED_DOWN: Record<number, number> = { 1: 2, 2: 2, 3: 4, 4: 3, 5: 3, 6: 3, 7: 2, 8: 2, 9: 2, 10: 2 }

/** Regionalliga eines Vereins (aus seiner Oberliga) */
export function regionalligaOf(team: Pick<Team, 'oberliga'>): RegionalligaId | undefined {
  return team.oberliga ? oberligaById(team.oberliga).rl : undefined
}

/** Regionalliga und Oberliga der gewählten Region */
export function homeLeagues(regionId: string): { region: Region; oberliga: string; rl: RegionalligaId } {
  const region = regionById(regionId)
  return { region, oberliga: region.oberliga, rl: oberligaById(region.oberliga).rl }
}

function fill(template: string, region: Region): string {
  return template.replace('{s}', region.staffel).replace('{r}', region.name).replace('{k}', region.kreis)
}

export function leagueNames(level: number, region: Region): { name: string; short: string } {
  switch (level) {
    case 1:
      return { name: 'Bundesliga', short: 'Bundesliga' }
    case 2:
      return { name: '2. Bundesliga', short: '2. Liga' }
    case 3:
      return { name: '3. Liga', short: '3. Liga' }
    case 4:
      return { name: REGIONALLIGA_NAMES[oberligaById(region.oberliga).rl], short: 'Regionalliga' }
    case 5: {
      const ol = oberligaById(region.oberliga)
      return { name: ol.name, short: ol.short }
    }
    default: {
      const [name, short] = verbandById(region.verband).levels[Math.min(level, 10) - 6]
      return { name: fill(name, region), short }
    }
  }
}

/** Name des Landespokals und des Kreis- bzw. Bezirkspokals der Region */
export function regionCupNames(regionId: string): { land: string; local: string } {
  const region = regionById(regionId)
  const verband = verbandById(region.verband)
  return { land: verband.cup, local: fill(verband.localCup, region) }
}

/** Liga eines Vereins außerhalb des modellierten Ligensystems (Pools) */
export function poolLeagueName(team: Pick<Team, 'leagueId' | 'oberliga'>): string | null {
  if (team.leagueId === POOL_EXTERN) {
    const rl = regionalligaOf(team)
    return rl ? REGIONALLIGA_NAMES[rl] : 'Regionalliga (anderer Verband)'
  }
  if (team.leagueId === POOL_OBERLIGA) return team.oberliga ? oberligaById(team.oberliga).name : 'Oberliga'
  return null
}

/** Ziel eines Auf- oder Abstiegs als Text */
export function destinationName(state: Pick<GameState, 'leagues' | 'bezirk'>, team: Pick<Team, 'oberliga'>, to: string): string {
  const league = leagueById(state, to)
  if (league) return league.name
  const pool = poolLeagueName({ leagueId: to, oberliga: team.oberliga })
  if (pool) return pool
  return belowLowest(state)
}

/** Klasse unter der untersten modellierten Spielklasse (z. B. B-Klasse) */
export function belowLowest(state: Pick<GameState, 'bezirk'>): string {
  return verbandById(regionById(state.bezirk).verband).below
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
    verband: seed.verband,
    oberliga: seed.oberliga,
    reserve: seed.reserve,
  }
}

/** Verbände mit Vereinsformen des Nordens und Ostens (kaum DJK) */
const NORTH_EAST = new Set(['ns', 'hb', 'hh', 'sh', 'be', 'bb', 'mv', 'sn', 'st', 'th'])

/** Kürzel aus einem Ortsnamen, z. B. „Bad Tölz“ → BTÖ */
export function placeAbbr(place: string): string {
  const words = place.replace(/\(.*\)/, '').trim().split(/[\s-]+/).filter(Boolean)
  const letters = (w: string) => w.replace(/[^A-Za-zÄÖÜäöüß]/g, '')
  const abbr = words.length > 1 ? letters(words[0]).slice(0, 1) + letters(words[words.length - 1]).slice(0, 2) : letters(words[0] ?? place).slice(0, 3)
  return abbr.toUpperCase().slice(0, 3)
}

/** Erzeugt Amateurvereine aus echten Ortsnamen einer Region */
export function amateurSeeds(region: Region, level: number, count: number, used: Set<string>, rng: Rng): ClubSeed[] {
  const [lo, hi] = levelDef(level).strength
  const forms = NORTH_EAST.has(region.verband) ? CLUB_FORMS_NORTH_EAST : CLUB_FORMS
  const free = rng.shuffle(region.places.filter((p) => !used.has(p)))
  const out: ClubSeed[] = []
  for (let i = 0; i < count; i++) {
    let place = free[i]
    let suffix = ''
    if (!place) {
      // Alle Orte vergeben: zweite (oder dritte) Mannschaft eines Ortsvereins
      for (const s of [' II', ' III', ' IV']) {
        const options = region.places.filter((p) => !used.has(`${p}${s}`))
        if (options.length === 0) continue
        place = rng.pick(options)
        suffix = s
        break
      }
    }
    used.add(`${place}${suffix}`)
    const form = rng.weighted(forms, ([, w]) => w)[0]
    const colors = rng.pick(AMATEUR_COLORS)
    const rating = Math.round(lo + rng.random() * (hi - lo))
    out.push({
      name: `${form} ${place}${suffix}`,
      short: `${place}${suffix}`,
      abbr: placeAbbr(place),
      colors,
      rating,
      verband: region.verband,
      oberliga: region.oberliga,
      reserve: false,
    })
  }
  return out
}

export interface World {
  teams: Team[]
  leagues: League[]
}

/** Alle Ligen von der Bundesliga bis zur untersten Klasse der gewählten Region */
export function createWorld(rng: Rng, ids: IdSource, regionId: string): World {
  const { region, oberliga, rl } = homeLeagues(regionId)
  const real: Record<number, ClubSeed[]> = {
    1: BUNDESLIGA,
    2: ZWEITE_BUNDESLIGA,
    3: DRITTE_LIGA,
    4: REGIONALLIGEN[rl],
    5: OBERLIGA_CLUBS[oberliga],
  }
  const extern = (Object.keys(REGIONALLIGEN) as RegionalligaId[]).filter((id) => id !== rl).flatMap((id) => REGIONALLIGEN[id])
  const otherOberligen = OBERLIGEN.filter((o) => o.rl === rl && o.id !== oberliga).flatMap((o) => OBERLIGA_CLUBS[o.id])
  // Orte, die schon durch echte Vereine vertreten sind, nicht doppelt vergeben
  const used = new Set<string>()
  for (const c of [...Object.values(real).flat(), ...extern, ...otherOberligen]) used.add(c.short)
  const teams: Team[] = []
  const leagues: League[] = []
  for (const def of LEVELS) {
    const id = leagueIdOf(def.level)
    const seeds = real[def.level] ?? amateurSeeds(region, def.level, def.size, used, rng)
    const leagueTeams = seeds.map((s) => teamFromSeed(s, def.level, id, rng, ids))
    teams.push(...leagueTeams)
    leagues.push({ id, level: def.level, ...leagueNames(def.level, region), kind: 'liga', teamIds: leagueTeams.map((t) => t.id), matchdays: [], played: 0 })
  }
  for (const s of extern) teams.push(teamFromSeed(s, 4, POOL_EXTERN, rng, ids))
  for (const s of otherOberligen) teams.push(teamFromSeed(s, 5, POOL_OBERLIGA, rng, ids))
  return { teams, leagues }
}

/** Echter Verein zu einem Namen (für alte Spielstände) */
export function realClubByName(name: string): ClubSeed | undefined {
  return ALL_REAL_CLUBS.find((c) => c.name === name)
}

/** Neuer Spielplan für jede Liga */
export function scheduleLeagues(leagues: League[], rng: Rng, ids: IdSource): void {
  for (const l of leagues) {
    l.matchdays = generateSchedule(l.teamIds, rng, ids)
    l.played = 0
    delete l.deductions
  }
}

/** Neuer Amateurverein für eine Spielklasse (Aufsteiger aus Parallelstaffeln) */
export function newAmateurTeam(state: GameState, level: number, rng: Rng, ids: IdSource): Team {
  const { region: own, oberliga, rl } = homeLeagues(state.bezirk)
  let region = own
  if (level === 5) {
    // Oberliga: Aufsteiger aus allen Regionen derselben Oberliga
    region = rng.pick(REGIONS.filter((r) => r.oberliga === oberliga))
  } else if (level <= 4) {
    // Regionalliga: Aufsteiger aus den anderen Oberligen derselben Regionalliga
    const others = REGIONS.filter((r) => r.oberliga !== oberliga && oberligaById(r.oberliga).rl === rl)
    region = rng.pick(others.length > 0 ? others : REGIONS.filter((r) => r.oberliga === oberliga))
  }
  const used = new Set(state.teams.map((t) => t.shortName))
  const [seed] = amateurSeeds(region, level, 1, used, rng)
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
      const players = generateSquad(rng, ids, team.id, team.rating, { level: league.level })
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
  if (free < FREE_AGENTS) for (const p of generateFreeAgents(rng, ids, FREE_AGENTS - free, mean, league.level)) state.players[p.id] = p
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

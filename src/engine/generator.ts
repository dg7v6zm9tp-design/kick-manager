// Liga-Generator: fiktive Vereine, Spieler, Spielplan.
import { CLUB_COLORS, CLUB_PREFIXES, PLACE_ENDS, PLACE_STARTS, STADIUM_WORDS } from '../data/clubs'
import { FIRST_NAMES, LAST_NAMES } from '../data/names'
import type { Crest, CrestPattern, CrestShape, Match, Player, Position, Tactics, Team } from '../types'
import { autoLineup, bestFormation } from './lineup'
import type { Rng } from './rng'
import { marketValue, roundMoney, salaryFor } from './value'

export const LEAGUE_SIZE = 10
export const SQUAD_SIZE = 22

/** Kaderaufbau: 3 TW, 7 Abwehr, 7 Mittelfeld, 5 Sturm – mit Stärke-Abstufung je Rang */
export const SQUAD_TEMPLATE: { pos: Position; offsets: number[] }[] = [
  { pos: 'TW', offsets: [0, -8, -14] },
  { pos: 'IV', offsets: [1, 0, -5, -9] },
  { pos: 'AV', offsets: [0, -2, -7] },
  { pos: 'ZM', offsets: [1, 0, -4, -8] },
  { pos: 'OM', offsets: [1, -3, -8] },
  { pos: 'FL', offsets: [0, -4] },
  { pos: 'ST', offsets: [2, -1, -6] },
]

/** Basisstärken vom Favoriten bis zum Abstiegskandidaten */
const TIER_STRENGTH = [80, 77, 74, 71, 68, 66, 63, 60, 57, 54]

export interface IdSource {
  next(prefix: string): string
}

export function createIdSource(start = 1): IdSource & { peek(): number } {
  let n = start
  return {
    next: (prefix) => `${prefix}${n++}`,
    peek: () => n,
  }
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

function randomAge(rng: Rng, offset: number): number {
  // Stammspieler eher im besten Alter, Ergänzungsspieler jünger oder älter
  const center = offset >= -2 ? 26 : rng.chance(0.6) ? 21 : 30
  return clamp(Math.round(rng.normal(center, 3.4)), 17, 35)
}

export interface PlayerSpec {
  position: Position
  strength: number
  age: number
  teamId: string | null
  shirt: number
}

export function generatePlayer(rng: Rng, ids: IdSource, spec: PlayerSpec): Player {
  const strength = clamp(Math.round(spec.strength), 25, 95)
  const age = clamp(spec.age, 17, 36)
  const growth = age < 24 ? rng.int(2, Math.max(3, (25 - age) * 3)) : age < 28 ? rng.int(0, 3) : 0
  const potential = clamp(strength + growth, strength, 96)
  return {
    id: ids.next('p'),
    firstName: rng.pick(FIRST_NAMES),
    lastName: rng.pick(LAST_NAMES),
    position: spec.position,
    strength,
    potential,
    age,
    form: rng.int(4, 7),
    marketValue: marketValue(strength, age, potential),
    salary: salaryFor(strength, age),
    contractYears: rng.int(1, 4),
    teamId: spec.teamId,
    shirt: spec.shirt,
    injuredMatches: 0,
    suspendedMatches: 0,
    yellowCount: 0,
    stats: { apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 },
  }
}

/** Erzeugt einzigartige, fiktive Vereinsnamen */
export function generateClubNames(rng: Rng, count: number): { name: string; shortName: string; abbr: string }[] {
  const out: { name: string; shortName: string; abbr: string }[] = []
  const usedPlaces = new Set<string>()
  const usedAbbr = new Set<string>()
  const usedPrefix = new Map<string, number>()
  let guard = 0
  while (out.length < count && guard++ < 5000) {
    const start = rng.pick(PLACE_STARTS)
    const end = rng.pick(PLACE_ENDS)
    if (start.toLowerCase().endsWith(end.slice(0, 2))) continue
    const place = start + end
    const abbr = place.slice(0, 3).toUpperCase()
    if (usedPlaces.has(place) || usedAbbr.has(abbr)) continue
    const prefix = rng.pick(CLUB_PREFIXES)
    if ((usedPrefix.get(prefix) ?? 0) >= 2) continue
    usedPlaces.add(place)
    usedAbbr.add(abbr)
    usedPrefix.set(prefix, (usedPrefix.get(prefix) ?? 0) + 1)
    out.push({ name: `${prefix} ${place}`, shortName: place, abbr })
  }
  return out
}

const CREST_SHAPES: CrestShape[] = ['shield', 'round', 'diamond', 'badge']
const CREST_PATTERNS: CrestPattern[] = ['plain', 'stripes', 'half', 'band', 'cross', 'hoops']

export function generateCrest(rng: Rng): Crest {
  return { shape: rng.pick(CREST_SHAPES), pattern: rng.pick(CREST_PATTERNS) }
}

/** Shirt-Nummern: TW 1/12/22, sonst fortlaufend ohne Doppelte */
function shirtNumbers(positions: Position[]): number[] {
  const used = new Set<number>()
  const keeper = [1, 12, 22, 30]
  let next = 2
  return positions.map((pos) => {
    if (pos === 'TW') {
      const n = keeper.find((k) => !used.has(k))!
      used.add(n)
      return n
    }
    while (used.has(next) || keeper.includes(next)) next++
    used.add(next)
    return next
  })
}

export function defaultTactics(players: Player[]): Tactics {
  return { formation: bestFormation(players), style: 'ausgewogen', pressing: 'mittel' }
}

export interface League {
  teams: Team[]
  players: Record<string, Player>
}

/** Erzeugt eine Liga mit 10 Vereinen à 22 Spielern sowie vereinslose Spieler. */
export function generateLeague(rng: Rng, ids: IdSource, freeAgents = 24): League {
  const names = generateClubNames(rng, LEAGUE_SIZE)
  const colors = rng.shuffle(CLUB_COLORS).slice(0, LEAGUE_SIZE)
  const tiers = rng.shuffle(TIER_STRENGTH)
  const players: Record<string, Player> = {}
  const teams: Team[] = []

  names.forEach((n, i) => {
    const teamId = ids.next('t')
    const base = tiers[i] + rng.int(-1, 1)
    const specs: { pos: Position; strength: number; offset: number }[] = []
    for (const group of SQUAD_TEMPLATE) {
      for (const off of group.offsets) {
        specs.push({ pos: group.pos, strength: base + off + rng.normal(0, 3), offset: off })
      }
    }
    const shirts = shirtNumbers(specs.map((s) => s.pos))
    const squad = specs.map((s, k) =>
      generatePlayer(rng, ids, {
        position: s.pos,
        strength: s.strength,
        age: randomAge(rng, s.offset),
        teamId,
        shirt: shirts[k],
      }),
    )
    for (const p of squad) players[p.id] = p

    const tactics = defaultTactics(squad)
    const reputation = clamp(Math.round(base + rng.int(-2, 2)), 1, 100)
    const payroll = squad.reduce((sum, p) => sum + p.salary, 0)
    teams.push({
      id: teamId,
      name: n.name,
      shortName: n.shortName,
      abbr: n.abbr,
      colors: colors[i],
      crest: generateCrest(rng),
      reputation,
      tactics,
      lineup: autoLineup(squad, tactics.formation),
      balance: roundMoney(reputation * reputation * 900),
      salaryBudget: roundMoney(payroll * 1.12),
      stadium: {
        name: `${n.shortName}er ${rng.pick(STADIUM_WORDS)}`,
        capacity: Math.round((8_000 + (reputation - 50) * 900) / 100) * 100,
      },
    })
  })

  for (const p of generateFreeAgents(rng, ids, freeAgents)) players[p.id] = p
  return { teams, players }
}

/** Vereinslose Spieler für den Transfermarkt */
export function generateFreeAgents(rng: Rng, ids: IdSource, count: number): Player[] {
  const positions: Position[] = ['TW', 'IV', 'IV', 'AV', 'ZM', 'ZM', 'OM', 'FL', 'ST', 'ST']
  return Array.from({ length: count }, () => {
    const p = generatePlayer(rng, ids, {
      position: rng.pick(positions),
      strength: rng.normal(57, 6),
      age: rng.chance(0.5) ? rng.int(18, 23) : rng.int(27, 34),
      teamId: null,
      shirt: 0,
    })
    p.contractYears = 0
    return p
  })
}

/**
 * Spielplan nach dem Kreisverfahren (Berger-Tabellen).
 * Hinrunde: jeder gegen jeden; Rückrunde gespiegelt mit getauschtem Heimrecht.
 */
export function generateSchedule(teamIds: string[], rng: Rng, ids: IdSource): Match[][] {
  if (teamIds.length % 2 !== 0) throw new Error('Spielplan braucht eine gerade Anzahl Teams')
  const n = teamIds.length
  const order = rng.shuffle(teamIds)
  const fixed = order[0]
  let rotating = order.slice(1)
  const firstHalf: [string, string][][] = []

  for (let round = 0; round < n - 1; round++) {
    const current = [fixed, ...rotating]
    const pairs: [string, string][] = []
    for (let i = 0; i < n / 2; i++) {
      const a = current[i]
      const b = current[n - 1 - i]
      if (i === 0) pairs.push(round % 2 === 0 ? [a, b] : [b, a])
      else pairs.push(i % 2 === 1 ? [b, a] : [a, b])
    }
    firstHalf.push(pairs)
    rotating = [rotating[rotating.length - 1], ...rotating.slice(0, -1)]
  }

  const rounds = [...firstHalf, ...firstHalf.map((r) => r.map(([h, a]) => [a, h] as [string, string]))]
  return rounds.map((pairs, idx) =>
    pairs.map(([homeId, awayId]) => ({ id: ids.next('m'), matchday: idx + 1, homeId, awayId })),
  )
}

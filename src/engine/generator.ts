// Generator: fiktive Spieler, Kader, Wappen und Spielpläne.
import type { NamePool } from '../data/names'
import type { Crest, CrestPattern, CrestShape, Match, Player, Position, Tactics } from '../types'
import { autoLineup, bestFormation } from './lineup'
import { countryIdentity, DEFAULT_LEVEL, playerIdentity } from './origin'
import type { Rng } from './rng'
import { marketValue, salaryFor } from './value'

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

export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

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
  /** Spielklasse des Vereins: bestimmt den Ausländeranteil (Standard: Oberliga) */
  level?: number
  /** Verein im Ausland: Land und Namensliste */
  country?: { code: string; names: NamePool }
}

export function generatePlayer(rng: Rng, ids: IdSource, spec: PlayerSpec): Player {
  const strength = clamp(Math.round(spec.strength), 5, 95)
  const age = clamp(spec.age, 17, 36)
  const growth = age < 24 ? rng.int(2, Math.max(3, (25 - age) * 3)) : age < 28 ? rng.int(0, 3) : 0
  const potential = clamp(strength + growth, strength, 96)
  const who = spec.country ? countryIdentity(rng, spec.country.code, spec.country.names) : playerIdentity(rng, spec.level ?? DEFAULT_LEVEL)
  return {
    id: ids.next('p'),
    firstName: who.firstName,
    lastName: who.lastName,
    position: spec.position,
    strength,
    potential,
    age,
    form: rng.int(4, 7),
    marketValue: marketValue(strength, age, potential),
    salary: salaryFor(strength, age),
    // 0 = läuft zum Saisonende aus (schon in der ersten Saison für Vorabverträge interessant)
    contractYears: rng.int(0, 4),
    teamId: spec.teamId,
    shirt: spec.shirt,
    injuredMatches: 0,
    suspendedMatches: 0,
    yellowCount: 0,
    stats: { apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 },
    nation: who.nation,
    ...(who.origin ? { origin: who.origin } : {}),
  }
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

/** Kader eines Vereins rund um eine Grundstärke (22 Spieler nach Vorlage) */
export function generateSquad(rng: Rng, ids: IdSource, teamId: string, base: number, origin: Pick<PlayerSpec, 'level' | 'country'> = {}): Player[] {
  const specs: { pos: Position; strength: number; offset: number }[] = []
  for (const group of SQUAD_TEMPLATE) {
    for (const off of group.offsets) {
      specs.push({ pos: group.pos, strength: base + off + rng.normal(0, 3), offset: off })
    }
  }
  const shirts = shirtNumbers(specs.map((s) => s.pos))
  return specs.map((s, k) =>
    generatePlayer(rng, ids, {
      position: s.pos,
      strength: s.strength,
      age: randomAge(rng, s.offset),
      teamId,
      shirt: shirts[k],
      ...origin,
    }),
  )
}

/** Gehaltssumme eines typischen Kaders dieser Stärke (für Vereine ohne Kader) */
export function estimatedPayroll(rating: number): number {
  let sum = 0
  for (const group of SQUAD_TEMPLATE) for (const off of group.offsets) sum += salaryFor(rating + off, 26)
  return sum
}

/** Aufstellung und Taktik für einen frisch erzeugten Kader */
export function setupTeam(players: Player[]): { tactics: Tactics; lineup: (string | null)[] } {
  const tactics = defaultTactics(players)
  return { tactics, lineup: autoLineup(players, tactics.formation) }
}

/** Vereinslose Spieler für den Transfermarkt */
export function generateFreeAgents(rng: Rng, ids: IdSource, count: number, mean = 57, level = DEFAULT_LEVEL): Player[] {
  const positions: Position[] = ['TW', 'IV', 'IV', 'AV', 'ZM', 'ZM', 'OM', 'FL', 'ST', 'ST']
  return Array.from({ length: count }, () => {
    const p = generatePlayer(rng, ids, {
      position: rng.pick(positions),
      strength: rng.normal(mean, 5),
      age: rng.chance(0.5) ? rng.int(18, 23) : rng.int(27, 34),
      teamId: null,
      shirt: 0,
      level,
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

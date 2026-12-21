// Auf- und Abstieg zum Saisonende: direkte Plätze, Relegation (Hin- und
// Rückspiel), Kaskade bis zur untersten Klasse, Nachrücker aus anderen Staffeln.
import type { GameState, PlayoffResult, Team, Transition } from '../types'
import type { IdSource } from './generator'
import { teamById } from './query'
import { penaltyShootout, quickScore } from './quicksim'
import type { Rng } from './rng'
import { leagueTable } from './table'
import {
  FIXED_DOWN,
  homeLeagues,
  leagueIdOf,
  levelDef,
  LOWEST_LEVEL,
  newAmateurTeam,
  OUT,
  POOL_EXTERN,
  POOL_OBERLIGA,
  regionalligaOf,
  senior,
  teamRating,
} from './world'

/** Zweite Mannschaften dürfen höchstens in der 3. Liga spielen */
export function mayPromote(team: Team, toLevel: number): boolean {
  return !(team.reserve && toLevel < 3)
}

/** Relegation in Hin- und Rückspiel; Hinspiel beim Unterklassigen */
export function playoff(state: GameState, rng: Rng, upperId: string, lowerId: string, label: string): PlayoffResult {
  const up = teamRating(state, upperId)
  const low = teamRating(state, lowerId)
  const first = quickScore(rng, low, up)
  const second = quickScore(rng, up, low)
  const upperGoals = first[1] + second[0]
  const lowerGoals = first[0] + second[1]
  let penalties: [number, number] | undefined
  let winnerId: string
  if (upperGoals !== lowerGoals) winnerId = upperGoals > lowerGoals ? upperId : lowerId
  else {
    // Elfmeterschießen nach dem Rückspiel (Heim = höherklassig)
    penalties = penaltyShootout(rng, up, low)
    winnerId = penalties[0] > penalties[1] ? upperId : lowerId
  }
  return { label, upperId, lowerId, legs: [first, second], penalties, winnerId }
}

/**
 * Berechnet Auf- und Abstiege aller Ligen. Der eigene Verein steigt aus der
 * untersten Klasse nie ab. Absteiger aus der 3. Liga gehen in ihre eigene
 * Regionalliga, Absteiger aus der Regionalliga in ihre eigene Oberliga.
 */
export function computeTransition(state: GameState, rng: Rng): Transition {
  const leagues = senior(state)
  const tables = new Map(leagues.map((l) => [l.level, leagueTable(state, l).map((r) => r.teamId)]))
  const moves: Record<string, string> = {}
  const playoffs: PlayoffResult[] = []
  const user = teamById(state, state.userTeamId)
  const home = homeLeagues(state.bezirk)

  // 1. Direkte Aufsteiger je Klasse
  const up = new Map<number, string[]>()
  for (const l of leagues) {
    if (l.level === 1) continue
    const table = tables.get(l.level)!
    up.set(l.level, table.filter((id) => mayPromote(teamById(state, id), l.level - 1)).slice(0, levelDef(l.level).up))
  }

  // 2. Relegation: Drittletzter oben gegen den besten Nicht-Aufsteiger unten
  const playoffLosers = new Map<number, string>()
  for (const l of leagues) {
    if (!levelDef(l.level).playoff) continue
    const upperTable = tables.get(l.level - 1)
    if (!upperTable) continue
    const upperId = upperTable[upperTable.length - 3]
    const lowerId = tables.get(l.level)!.find((id) => !up.get(l.level)!.includes(id) && mayPromote(teamById(state, id), l.level - 1))
    if (!upperId || !lowerId) continue
    const upperName = leagues.find((x) => x.level === l.level - 1)!.name
    const result = playoff(state, rng, upperId, lowerId, `Relegation ${upperName} / ${l.name}`)
    playoffs.push(result)
    if (result.winnerId === lowerId) {
      up.get(l.level)!.push(lowerId)
      playoffLosers.set(l.level - 1, upperId)
    }
  }
  for (const [level, ids] of up) for (const id of ids) moves[id] = leagueIdOf(level - 1)

  // 3. Absteiger von oben nach unten: genug, damit keine Liga überläuft
  for (const l of leagues) {
    const table = tables.get(l.level)!
    const outUp = up.get(l.level)?.length ?? 0
    const inFromAbove = Object.values(moves).filter((to) => to === l.id).length - (up.get(l.level + 1)?.length ?? 0)
    const inFromBelow = up.get(l.level + 1)?.length ?? 0
    let count = Math.max(FIXED_DOWN[l.level], inFromAbove + inFromBelow - outUp)
    if (l.level <= 2) count = FIXED_DOWN[l.level]
    const candidates = table.filter((id) => !moves[id] && !(l.level === LOWEST_LEVEL && id === user.id))
    const down = candidates.slice(-count)
    const loser = playoffLosers.get(l.level)
    if (loser) down.push(loser)
    for (const id of down) {
      const team = teamById(state, id)
      if (l.level === LOWEST_LEVEL) moves[id] = OUT
      else if (l.level === 3 && regionalligaOf(team) !== home.rl && id !== user.id) moves[id] = POOL_EXTERN
      else if (l.level === 4 && team.oberliga && team.oberliga !== home.oberliga && id !== user.id) moves[id] = POOL_OBERLIGA
      else moves[id] = leagueIdOf(l.level + 1)
    }
  }
  const newcomers: Record<string, number> = {}
  for (const l of leagues) {
    const size = tables.get(l.level)!.length
    const leaving = Object.entries(moves).filter(([id, to]) => to !== l.id && tables.get(l.level)!.includes(id)).length
    const arriving = Object.values(moves).filter((to) => to === l.id).length
    const missing = size - (size - leaving + arriving)
    if (missing > 0) newcomers[l.id] = missing
  }
  const target = moves[user.id]
  const userLevel = leagues.find((l) => l.id === user.leagueId)?.level ?? 0
  const targetLevel = leagues.find((l) => l.id === target)?.level ?? (target === POOL_EXTERN ? 4 : userLevel)
  const userMove = !target ? null : targetLevel < userLevel ? 'auf' : 'ab'
  return { moves, newcomers, playoffs, userMove }
}

/**
 * Wendet die Auf- und Abstiege an: Vereine wechseln die Liga, aufgelöste
 * verschwinden, fehlende Plätze füllen Nachrücker. Verändert state.
 */
export function applyTransition(state: GameState, rng: Rng, ids: IdSource): void {
  const t = state.transition
  if (!t) return
  const removed = new Set<string>()
  for (const [id, to] of Object.entries(t.moves)) {
    const team = state.teams.find((x) => x.id === id)
    if (!team) continue
    if (to === OUT && id !== state.userTeamId) removed.add(id)
    else team.leagueId = to
  }
  if (removed.size > 0) {
    state.teams = state.teams.filter((x) => !removed.has(x.id))
    for (const p of Object.values(state.players)) if (p.teamId && removed.has(p.teamId)) delete state.players[p.id]
  }
  normalizeLeagues(state, rng, ids, new Set(Object.keys(t.moves)))
}

/** Bringt jede Liga auf ihre Sollgröße (von oben nach unten) */
export function normalizeLeagues(state: GameState, rng: Rng, ids: IdSource, justMoved = new Set<string>()): void {
  const home = homeLeagues(state.bezirk)
  for (const l of senior(state)) {
    const size = levelDef(l.level).size
    let members = state.teams.filter((x) => x.leagueId === l.id)
    // zu viele: die Schwächsten (nie der eigene Verein) eine Klasse tiefer
    while (members.length > size) {
      const out = members.filter((x) => x.id !== state.userTeamId).sort((a, b) => a.rating - b.rating)[0]
      out.leagueId = overflowTarget(l.level, out, home)
      members = members.filter((x) => x.id !== out.id)
    }
    // zu wenige: Nachrücker
    while (members.length < size) {
      const team = newcomer(state, l.level, rng, ids, justMoved)
      team.leagueId = l.id
      members.push(team)
    }
    l.teamIds = members.map((x) => x.id)
  }
  state.teams = state.teams.filter((x) => x.leagueId !== OUT)
}

/** Ziel eines Vereins, der eine überfüllte Liga verlassen muss */
function overflowTarget(level: number, team: Team, home: { oberliga: string; rl: string }): string {
  if (level === LOWEST_LEVEL) return OUT
  if (level === 3 && regionalligaOf(team) !== home.rl) return POOL_EXTERN
  if (level === 4 && team.oberliga && team.oberliga !== home.oberliga) return POOL_OBERLIGA
  return leagueIdOf(level + 1)
}

/** Nachrücker für eine Klasse: aus der Klasse darunter, den Pools oder neu gegründet */
function newcomer(state: GameState, level: number, rng: Rng, ids: IdSource, justMoved: Set<string>): Team {
  const pick = (pool: Team[]) => rng.weighted(pool, (x) => Math.max(1, x.rating - 30) ** 2)
  if (level <= 2) {
    const below = state.teams.filter((x) => x.leagueId === leagueIdOf(level + 1) && x.id !== state.userTeamId && mayPromote(x, level))
    if (below.length > 0) return [...below].sort((a, b) => b.rating - a.rating)[0]
  }
  if (level === 3) {
    const pool = state.teams.filter((x) => x.leagueId === POOL_EXTERN && !justMoved.has(x.id))
    if (pool.length > 0) return pick(pool)
  }
  if (level === 4) {
    const pool = state.teams.filter((x) => x.leagueId === POOL_OBERLIGA && !justMoved.has(x.id))
    if (pool.length > 0) return pick(pool)
  }
  const team = newAmateurTeam(state, Math.max(level, 4), rng, ids)
  state.teams.push(team)
  return team
}

// Hilfen für Tests: synthetische Kader mit fester Stärke, Testkarrieren.
import { DEFAULT_REGION } from '../data/regions'
import type { GameState, Player, Position, Tactics } from '../types'
import { dueCupTie } from './cup'
import { dueEuroMatch } from './euro'
import { createLeagueSetup, startCareer } from './game'
import { createIdSource, generateSquad, setupTeam, SQUAD_TEMPLATE } from './generator'
import { autoLineup, chooseBench } from './lineup'
import type { MatchSide } from './match'
import { createRng } from './rng'
import { playMatchday } from './season'

let counter = 0

export function makePlayer(position: Position, strength: number, teamId: string, extra: Partial<Player> = {}): Player {
  counter++
  return {
    id: `${teamId}-${position}-${counter}`,
    firstName: 'Test',
    lastName: `Spieler${counter}`,
    position,
    strength,
    potential: strength,
    age: 26,
    form: 5.5,
    marketValue: 1_000_000,
    salary: 100_000,
    contractYears: 2,
    teamId,
    shirt: counter % 99,
    injuredMatches: 0,
    suspendedMatches: 0,
    yellowCount: 0,
    stats: { apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 },
    ...extra,
  }
}

/** 22 Spieler nach Kadervorlage, alle mit gleicher Stärke */
export function makeSquad(teamId: string, strength: number): Player[] {
  const out: Player[] = []
  for (const g of SQUAD_TEMPLATE) for (let i = 0; i < g.offsets.length; i++) out.push(makePlayer(g.pos, strength, teamId))
  return out
}

export const BALANCED: Tactics = { formation: '4-4-2', style: 'ausgewogen', pressing: 'mittel' }

export function makeSide(teamId: string, squad: Player[], tactics: Tactics = BALANCED): MatchSide {
  const lineup = autoLineup(squad, tactics.formation)
  const bench = chooseBench(squad, lineup)
  return { teamId, tactics, lineup, bench, players: squad }
}

export interface TestTeam {
  id: string
  players: Player[]
  tactics: Tactics
  lineup: (string | null)[]
}

/** Erzeugte Kader unterschiedlicher Stärke (Favorit bis Abstiegskandidat) */
export function testTeams(seed: number, bases = [68, 66, 63, 61, 59, 57, 55, 53, 51, 48]): TestTeam[] {
  const rng = createRng(seed)
  const ids = createIdSource()
  return bases.map((base, i) => {
    const id = `t${i}`
    const players = generateSquad(rng, ids, id, base)
    return { id, players, ...setupTeam(players) }
  })
}

/**
 * Karriere für Tests: Verein Nr. `pick` (nach Stärke sortiert) einer Spielklasse.
 * Standard ist die Kreisliga (14 Vereine, 26 Spieltage) – schnell durchzuspielen.
 */
export function makeCareer(seed = 1, level = 8, pick = 0, bezirk: string = DEFAULT_REGION): GameState {
  const setup = createLeagueSetup(seed, bezirk)
  const league = setup.leagues.find((l) => l.level === level)!
  const teams = setup.teams.filter((t) => league.teamIds.includes(t.id)).sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name))
  return startCareer(setup, teams[pick].id, 'Test')
}

/** Fällige eigene Pokal- und Europapokalspiele abarbeiten (je ein Schritt) */
export function skipCups(g: GameState): GameState {
  let s = g
  while (dueCupTie(s) || dueEuroMatch(s)) s = playMatchday(s)
  return s
}

/** Fällige Pokalspiele und danach genau einen Liga-Spieltag spielen */
export function playRound(g: GameState, finished: Parameters<typeof playMatchday>[1] = {}): GameState {
  return playMatchday(skipCups(g), finished)
}

/** Spielt die Saison zu Ende; der Vorstand bleibt für Tests geduldig */
export function finishSeason(g: GameState): GameState {
  let s = g
  while (!s.seasonEnded) {
    s = structuredClone(s)
    s.boardConfidence = Math.max(s.boardConfidence, 50)
    s = playMatchday(s)
  }
  if (s.gameOver) {
    s = structuredClone(s)
    s.gameOver = false
  }
  return s
}

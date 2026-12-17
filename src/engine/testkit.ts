// Hilfen für Tests: synthetische Kader mit fester Stärke.
import type { Player, Position, Tactics } from '../types'
import { SQUAD_TEMPLATE } from './generator'
import { autoLineup, chooseBench } from './lineup'
import type { MatchSide } from './match'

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

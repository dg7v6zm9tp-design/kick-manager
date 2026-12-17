// Einfache Abfragen auf den Spielstand (ohne weitere Abhängigkeiten).
import type { GameState, Player, Team } from '../types'

export const MATCHDAYS = 18
export const WINTER_BREAK_AFTER = 9

export function teamById(state: Pick<GameState, 'teams'>, id: string): Team {
  const t = state.teams.find((x) => x.id === id)
  if (!t) throw new Error(`Team ${id} nicht gefunden`)
  return t
}

export function squadOf(state: Pick<GameState, 'players'>, teamId: string): Player[] {
  return Object.values(state.players).filter((p) => p.teamId === teamId)
}

export function playerName(p: Pick<Player, 'firstName' | 'lastName'>): string {
  return `${p.firstName} ${p.lastName}`
}


// Kondition: Jeder Spieler hat eine Frische von 0 bis 100. Im Spiel sinkt sie,
// zwischen den Spielen erholt er sich (junge Spieler schneller). Wer müde ins
// Spiel geht, ist schwächer und verletzt sich eher – Stammspieler brauchen
// Pausen, vor allem in Wochen mit Pokalspiel.
import type { GameState, Player } from '../types'
import type { MatchState } from './match'
import { squadOf, teamById, userLeague } from './query'
import { physioRecovery, staffLevel } from './staff'
import { TRAINING } from './training'

/** Ab hier gilt ein Spieler als müde */
export const TIRED = 70
/** Ab hier ist er erschöpft */
export const EXHAUSTED = 55
/** Anteil der fehlenden Kraft, der bis zum nächsten Ligaspiel zurückkommt */
export const WEEK_RECOVERY = 0.5
/** Erholung zwischen Pokal- und Ligaspiel (englische Woche) */
export const MIDWEEK_RECOVERY = 0.3

export function fitnessOf(p: Pick<Player, 'fitness'>): number {
  return p.fitness ?? 100
}

/** Erholungstempo nach Alter */
export function ageRecovery(age: number): number {
  return age <= 23 ? 1.15 : age <= 29 ? 1 : age <= 32 ? 0.9 : 0.8
}

/** Ein Spieler erholt sich um einen Anteil der fehlenden Kraft (verändert ihn) */
export function recoverPlayer(p: Player, share: number): void {
  const f = fitnessOf(p)
  if (f >= 100) return
  const next = Math.min(100, Math.round(f + (100 - f) * Math.min(1, share * ageRecovery(p.age))))
  if (next >= 100) delete p.fitness
  else p.fitness = next
}

/** Erholung aller Spieler der eigenen Liga; der eigene Verein mit dem Faktor seines Trainings */
export function recoverLeague(state: GameState, share: number): void {
  const ids = new Set(userLeague(state).teamIds)
  const own = state.gameOver ? share : share * TRAINING[state.training].recovery * physioRecovery(staffLevel(state, 'physio'))
  for (const p of Object.values(state.players)) {
    if (p.teamId === null || !ids.has(p.teamId)) continue
    recoverPlayer(p, p.teamId === state.userTeamId ? own : share)
  }
}

/** Alle Spieler wieder frisch (Winter- und Sommerpause) */
export function refreshAll(state: GameState): void {
  for (const p of Object.values(state.players)) delete p.fitness
}

/** Kraftverlust der Startelf nach einem schnell simulierten Spiel unter der Woche */
export const QUICK_MATCH_DRAIN = 18

/**
 * Schnell simuliertes Spiel (z. B. Europapokal) eines KI-Vereins der eigenen
 * Liga: Die Startelf verliert Kraft, damit auch die KI rotieren muss.
 */
export function quickMatchFatigue(state: GameState, teamId: string, drain = QUICK_MATCH_DRAIN): void {
  if (teamId === state.userTeamId) return
  const team = state.teams.find((t) => t.id === teamId)
  if (!team) return
  for (const id of team.lineup) {
    const p = id ? state.players[id] : undefined
    if (p && p.teamId === teamId) p.fitness = Math.max(EXHAUSTED - 10, fitnessOf(p) - drain)
  }
}

/** Kraft am Spielende in den Spielstand übernehmen */
export function applyMatchFitness(state: GameState, ms: MatchState): void {
  for (const side of [ms.home, ms.away]) {
    for (const id of side.played) {
      const p = state.players[id]
      if (!p) continue
      const c = Math.max(0, Math.round(side.condition[id] ?? fitnessOf(p)))
      if (c >= 100) delete p.fitness
      else p.fitness = c
    }
  }
}

export type FitnessTone = 'win' | 'draw' | 'loss'

/** Einstufung für die Anzeige */
export function fitnessLevel(f: number): { label: string; tone: FitnessTone } {
  if (f >= 85) return { label: 'frisch', tone: 'win' }
  if (f >= TIRED) return { label: 'gut', tone: 'win' }
  if (f >= EXHAUSTED) return { label: 'müde', tone: 'draw' }
  return { label: 'erschöpft', tone: 'loss' }
}

/** Müde Spieler in der Startelf des eigenen Vereins */
export function tiredStarters(state: Pick<GameState, 'players' | 'teams' | 'userTeamId'>): Player[] {
  const team = teamById(state, state.userTeamId)
  const own = new Set(squadOf(state, team.id).map((p) => p.id))
  return team.lineup
    .filter((id): id is string => !!id && own.has(id))
    .map((id) => state.players[id])
    .filter((p) => fitnessOf(p) < TIRED)
    .sort((a, b) => fitnessOf(a) - fitnessOf(b))
}

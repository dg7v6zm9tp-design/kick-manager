// Neues Spiel: Liga erzeugen, Verein wählen, Karriere starten.
import type { GameState } from '../types'
import { createIdSource, generateLeague, generateSchedule, type League } from './generator'
import { createRng } from './rng'
import { objectiveFor } from './season'
import { generateIncomingOffers } from './transfers'

export const SAVE_VERSION = 1
export const START_YEAR = 2026

export function seasonLabel(number: number): string {
  const y = START_YEAR + number - 1
  return `${y}/${String((y + 1) % 100).padStart(2, '0')}`
}

export interface LeagueSetup {
  seed: number
  league: League
  rngState: number
  nextId: number
}

/** Erzeugt eine Liga zur Vereinsauswahl. */
export function createLeagueSetup(seed: number): LeagueSetup {
  const rng = createRng(seed)
  const ids = createIdSource()
  const league = generateLeague(rng, ids)
  return { seed, league, rngState: rng.getState(), nextId: ids.peek() }
}

/** Startet die Karriere mit dem gewählten Verein. */
export function startCareer(setup: LeagueSetup, userTeamId: string, managerName = 'Trainer'): GameState {
  const rng = createRng(setup.rngState)
  const ids = createIdSource(setup.nextId)
  const teams = structuredClone(setup.league.teams)
  const players = structuredClone(setup.league.players)
  if (!teams.some((t) => t.id === userTeamId)) throw new Error('Unbekannter Verein')
  const matchdays = generateSchedule(
    teams.map((t) => t.id),
    rng,
    ids,
  )
  const state: GameState = {
    version: SAVE_VERSION,
    seed: setup.seed,
    rngState: 0,
    userTeamId,
    managerName,
    teams,
    players,
    season: {
      number: 1,
      label: seasonLabel(1),
      matchdays,
      played: 0,
      objective: { targetPlace: 5, label: '' },
    },
    nextId: ids.peek(),
    ledger: [],
    offers: [],
    negotiations: [],
    news: [],
    history: [],
    boardConfidence: 60,
    gameOver: false,
    seasonEnded: false,
  }
  state.season.objective = objectiveFor(state, userTeamId)
  state.rngState = rng.getState()
  const team = teams.find((t) => t.id === userTeamId)!
  state.news.push({
    id: `n${state.nextId++}`,
    season: 1,
    matchday: 0,
    kind: 'vorstand',
    text: `Willkommen bei ${team.name}! Der Vorstand erwartet: ${state.season.objective.label}.`,
  })
  generateIncomingOffers(state)
  return state
}

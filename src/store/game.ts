// Zustand-Store: hält den Spielstand und die Navigation.
import { create } from 'zustand'
import { createLeagueSetup, startCareer, type LeagueSetup } from '../engine/game'
import { assignSlot, autoLineup, remapLineup, repairLineup, swapSlots } from '../engine/lineup'
import { playMatchday, squadOf } from '../engine/season'
import type { Formation, GameState, Pressing, PlayStyle, Team } from '../types'

export type Screen =
  | 'start'
  | 'auswahl'
  | 'uebersicht'
  | 'kader'
  | 'taktik'
  | 'spiel'
  | 'liga'
  | 'markt'
  | 'finanzen'
  | 'saisonende'
  | 'menue'

export const SCREENS: Screen[] = ['start', 'auswahl', 'uebersicht', 'kader', 'taktik', 'spiel', 'liga', 'markt', 'finanzen', 'saisonende', 'menue']

export type LigaTab = 'tabelle' | 'spielplan' | 'torschuetzen'

export interface GameStore {
  game: GameState | null
  setup: LeagueSetup | null
  screen: Screen
  ligaTab: LigaTab
  go: (screen: Screen) => void
  setLigaTab: (tab: LigaTab) => void
  /** Neue Liga zur Vereinsauswahl erzeugen */
  newSetup: (seed?: number) => void
  /** Karriere mit gewähltem Verein starten */
  chooseClub: (teamId: string, managerName: string) => void
  /** Nächsten Spieltag sofort simulieren */
  playNextInstant: () => void
  /** Spielstand direkt setzen (Laden, Tests) */
  setGame: (game: GameState | null) => void
  update: (fn: (g: GameState) => GameState) => void
  // Aufstellung und Taktik
  setFormation: (f: Formation) => void
  setStyle: (s: PlayStyle) => void
  setPressing: (p: Pressing) => void
  bestEleven: () => void
  putOnSlot: (slot: number, playerId: string) => void
  swap: (a: number, b: number) => void
}

/** Ändert den eigenen Verein unveränderlich */
function withUserTeam(game: GameState, fn: (t: Team) => Team): GameState {
  return { ...game, teams: game.teams.map((t) => (t.id === game.userTeamId ? fn(t) : t)) }
}

export const useGame = create<GameStore>((set, get) => ({
  game: null,
  setup: null,
  screen: 'start',
  ligaTab: 'tabelle',
  go: (screen) => set({ screen }),
  setLigaTab: (ligaTab) => set({ ligaTab }),
  newSetup: (seed) => {
    const s = seed ?? Math.floor(Math.random() * 0xffffffff)
    set({ setup: createLeagueSetup(s), screen: 'auswahl' })
  },
  chooseClub: (teamId, managerName) => {
    const setup = get().setup
    if (!setup) return
    const game = startCareer(setup, teamId, managerName.trim() || 'Trainer')
    set({ game, setup: null, screen: 'uebersicht' })
  },
  playNextInstant: () => {
    const game = get().game
    if (!game || game.seasonEnded || game.gameOver) return
    const next = playMatchday(game)
    set({ game: next, screen: next.seasonEnded ? 'saisonende' : get().screen })
  },
  setGame: (game) => set({ game }),
  update: (fn) => {
    const game = get().game
    if (game) set({ game: fn(game) })
  },
  setFormation: (formation) =>
    get().update((g) =>
      withUserTeam(g, (t) => ({
        ...t,
        tactics: { ...t.tactics, formation },
        lineup: remapLineup(t.lineup, t.tactics.formation, formation, squadOf(g, t.id)),
      })),
    ),
  setStyle: (style) => get().update((g) => withUserTeam(g, (t) => ({ ...t, tactics: { ...t.tactics, style } }))),
  setPressing: (pressing) => get().update((g) => withUserTeam(g, (t) => ({ ...t, tactics: { ...t.tactics, pressing } }))),
  bestEleven: () =>
    get().update((g) => withUserTeam(g, (t) => ({ ...t, lineup: autoLineup(squadOf(g, t.id), t.tactics.formation) }))),
  putOnSlot: (slot, playerId) =>
    get().update((g) => withUserTeam(g, (t) => ({ ...t, lineup: assignSlot(t.lineup, slot, playerId) }))),
  swap: (a, b) => get().update((g) => withUserTeam(g, (t) => ({ ...t, lineup: swapSlots(t.lineup, a, b) }))),
}))

/** Aufstellung vor dem Spiel bereinigen (Verletzte/Gesperrte raus) */
export function repairUserLineup(game: GameState): GameState {
  return withUserTeam(game, (t) => ({ ...t, lineup: repairLineup(t.lineup, t.tactics.formation, squadOf(game, t.id)) }))
}

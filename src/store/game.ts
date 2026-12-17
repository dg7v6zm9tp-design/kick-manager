// Zustand-Store: hält den Spielstand und die Navigation.
import { create } from 'zustand'
import { createLeagueSetup, startCareer, type LeagueSetup } from '../engine/game'
import { playMatchday } from '../engine/season'
import type { GameState } from '../types'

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
}))

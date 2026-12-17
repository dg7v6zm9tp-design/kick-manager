// Zustand-Store: hält den Spielstand und die Navigation.
import { create } from 'zustand'
import { createLeagueSetup, startCareer, type LeagueSetup } from '../engine/game'
import { assignSlot, autoLineup, remapLineup, repairLineup, swapSlots } from '../engine/lineup'
import { changeTactics, runToEnd, stepMinute, substitute, type MatchState } from '../engine/match'
import { createMatchdayStates, playMatchday, squadOf } from '../engine/season'
import {
  acceptCounter,
  makeBid,
  requestOffer,
  respondToOffer,
  signFreeAgent,
  type TransferResult,
} from '../engine/transfers'
import type { Formation, GameState, Pressing, PlayStyle, Side, Tactics, Team } from '../types'

export type TransferFeedback = Omit<TransferResult, 'state'>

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

export type Speed = 1 | 2 | 5

/** Laufender Spieltag im Live-Modus */
export interface LiveState {
  states: Record<string, MatchState>
  /** Reihenfolge der Spiele des Spieltags */
  order: string[]
  userMatchId: string
  userSide: Side
  speed: Speed
  paused: boolean
  halftimeShown: boolean
  done: boolean
}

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
  // Live-Spiel
  live: LiveState | null
  startLive: () => void
  liveTick: () => void
  setSpeed: (s: Speed) => void
  setPaused: (p: boolean) => void
  finishLive: () => void
  liveSubstitute: (outId: string, inId: string) => boolean
  liveTactics: (t: Tactics) => void
  closeLive: () => void
  // Transfers
  bid: (playerId: string, amount: number) => TransferFeedback
  takeCounter: (playerId: string) => TransferFeedback
  signFree: (playerId: string) => TransferFeedback
  answerOffer: (offerId: string, accept: boolean) => TransferFeedback
  offerPlayer: (playerId: string) => TransferFeedback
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

  live: null,
  startLive: () => {
    const game = get().game
    if (!game || game.seasonEnded || game.gameOver) return
    if (get().live) return set({ screen: 'spiel' })
    const repaired = repairUserLineup(game)
    const { states, userMatchId } = createMatchdayStates(repaired)
    if (!userMatchId) return
    const md = repaired.season.matchdays[repaired.season.played]
    const um = md.find((m) => m.id === userMatchId)!
    set({
      game: repaired,
      screen: 'spiel',
      live: {
        states,
        order: md.map((m) => m.id),
        userMatchId,
        userSide: um.homeId === repaired.userTeamId ? 'home' : 'away',
        speed: 1,
        paused: false,
        halftimeShown: false,
        done: false,
      },
    })
  },
  liveTick: () => {
    const live = get().live
    if (!live || live.paused || live.done) return
    const states: Record<string, MatchState> = {}
    for (const [id, st] of Object.entries(live.states)) states[id] = st.finished ? st : stepMinute(st)
    const user = states[live.userMatchId]
    const done = Object.values(states).every((st) => st.finished)
    const halftime = !live.halftimeShown && user.minute >= 45
    set({ live: { ...live, states, done, paused: done || halftime, halftimeShown: live.halftimeShown || halftime } })
  },
  setSpeed: (speed) => {
    const live = get().live
    if (live) set({ live: { ...live, speed, paused: live.done } })
  },
  setPaused: (paused) => {
    const live = get().live
    if (live && !live.done) set({ live: { ...live, paused } })
  },
  finishLive: () => {
    const live = get().live
    if (!live) return
    const states: Record<string, MatchState> = {}
    for (const [id, st] of Object.entries(live.states)) {
      const copy = structuredClone(st)
      // Co-Trainer übernimmt die restlichen Wechsel
      copy.home.autoSubs = true
      copy.away.autoSubs = true
      states[id] = runToEnd(copy)
    }
    set({ live: { ...live, states, done: true, paused: true, halftimeShown: true } })
  },
  liveSubstitute: (outId, inId) => {
    const live = get().live
    if (!live) return false
    const st = structuredClone(live.states[live.userMatchId])
    const ok = substitute(st, live.userSide, outId, inId)
    if (ok) set({ live: { ...live, states: { ...live.states, [live.userMatchId]: st } } })
    return ok
  },
  liveTactics: (tactics) => {
    const live = get().live
    if (!live) return
    const st = structuredClone(live.states[live.userMatchId])
    changeTactics(st, live.userSide, tactics)
    set({ live: { ...live, states: { ...live.states, [live.userMatchId]: st } } })
  },
  closeLive: () => {
    const { live, game } = get()
    if (!live || !game) return
    if (!live.done) get().finishLive()
    const finished = get().live!.states
    const next = playMatchday(game, finished)
    set({ game: next, live: null, screen: next.seasonEnded ? 'saisonende' : 'uebersicht' })
  },

  bid: (playerId, amount) => applyTransfer(set, get, (g) => makeBid(g, playerId, amount)),
  takeCounter: (playerId) => applyTransfer(set, get, (g) => acceptCounter(g, playerId)),
  signFree: (playerId) => applyTransfer(set, get, (g) => signFreeAgent(g, playerId)),
  answerOffer: (offerId, accept) => applyTransfer(set, get, (g) => respondToOffer(g, offerId, accept)),
  offerPlayer: (playerId) => applyTransfer(set, get, (g) => requestOffer(g, playerId)),
}))

function applyTransfer(
  set: (p: Partial<GameStore>) => void,
  get: () => GameStore,
  fn: (g: GameState) => TransferResult,
): TransferFeedback {
  const game = get().game
  if (!game) return { outcome: 'fehler', message: 'Kein Spielstand geladen.' }
  const { state, ...feedback } = fn(game)
  if (state !== game) set({ game: state })
  return feedback
}

/** Aufstellung vor dem Spiel bereinigen (Verletzte/Gesperrte raus) */
export function repairUserLineup(game: GameState): GameState {
  return withUserTeam(game, (t) => ({ ...t, lineup: repairLineup(t.lineup, t.tactics.formation, squadOf(game, t.id)) }))
}

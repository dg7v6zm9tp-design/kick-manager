// Zustand-Store: hält den Spielstand und die Navigation.
import { create } from 'zustand'
import { DEFAULT_REGION } from '../data/regions'
import { createLeagueSetup, startCareer, type LeagueSetup } from '../engine/game'
import { applyDifficulty, startScenario } from '../engine/scenarios'
import { attemptOf, mergeAttempt, type ScenarioProgress } from '../engine/scenarioprogress'
import { chooseSponsor, setTicket, startBuild } from '../engine/club'
import { holdFanDay } from '../engine/fans'
import { downgradeFacility, upgradeFacility } from '../engine/facilities'
import { deleteFormation, saveFormation } from '../engine/formations'
import { createCupMatch, nextFixture } from '../engine/cup'
import { createEuroMatch, EURO_DATES } from '../engine/euro'
import { acceptJob } from '../engine/jobs'
import { assignSlot, autoLineup, remapLineup, repairLineup, swapSlots } from '../engine/lineup'
import { changeTactics, runToEnd, stepMinute, substitute, type MatchState } from '../engine/match'
import { startNewSeason } from '../engine/newseason'
import { exerciseOption, lendPlayer, loanIn } from '../engine/loans'
import { payClause } from '../engine/clauses'
import { parseSave, SaveError } from '../engine/save'
import { startScouting } from '../engine/scouting'
import { downgradeAcademy, promoteYouth, releaseYouth, setYouthScout, signTrial, toggleProTraining, upgradeAcademy } from '../engine/youth'
import { buildDept, closeDept } from '../engine/academy'
import { cancelYouthDeal, signYouthDeal } from '../engine/youthfunds'
import { negotiateContract } from '../engine/coachcontract'
import { buyLuxury, buyProperty, buyShares, sellLuxury, sellProperty, sellShares } from '../engine/privatelife'
import { setWageShare } from '../engine/etat'
import { createMatchdayStates, nextMatchday, playMatchday, squadOf } from '../engine/season'
import { answerPress } from '../engine/press'
import { setStaff } from '../engine/staff'
import { acceptPreCounter, offerPreContract } from '../engine/precontract'
import { signSideDeal } from '../engine/sponsors'
import {
  acceptContractCounter,
  acceptCounter,
  extendContract,
  offerContract,
  makeBid,
  requestOffer,
  respondToOffer,
  signFreeAgent,
  type TransferResult,
} from '../engine/transfers'
import type { AbroadFocus, Difficulty, AcademyDept, CoachTerms, CustomFormation, FacilityKind, Formation, GameState, Instruction, Player, Position, Pressing, PlayStyle, RoleKey, Side, StaffRole, Tactics, Team, TrainingFocus } from '../types'

/** Paarung im Live-Modus (Liga oder Pokal) */
export interface LiveFixture {
  id: string
  homeId: string
  awayId: string
}
import { deleteSlot, loadActive, readScenarioProgress, readSlot, writeScenarioProgress, writeSlot, type SlotId } from './storage'
import { hireLegend } from '../engine/legends'
import { disbandSecond, foundSecond, moveToFirst, moveToSecond } from '../engine/second'
import { dropFind, recallScout, sendScout, signAbroad } from '../engine/abroad'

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
  | 'jugend'
  | 'verein'
  | 'statistik'
  | 'museum'
  | 'gelaende'
  | 'trainer'
  | 'privat'
  | 'u23'
  | 'szenarien'
  | 'chronik'

export const SCREENS: Screen[] = ['start', 'auswahl', 'uebersicht', 'kader', 'taktik', 'spiel', 'liga', 'markt', 'finanzen', 'saisonende', 'menue', 'jugend', 'verein', 'statistik', 'museum', 'gelaende', 'trainer', 'privat', 'u23', 'szenarien', 'chronik']

export type LigaTab = 'tabelle' | 'spielplan' | 'torschuetzen' | 'pokal' | 'europa'

export type Speed = 1 | 2 | 5

/** Laufender Spieltag im Live-Modus */
export interface LiveState {
  kind: 'liga' | 'pokal'
  /** z. B. "Spieltag 5" oder "DFB-Pokal · 1. Runde" */
  title: string
  fixtures: LiveFixture[]
  states: Record<string, MatchState>
  /** Reihenfolge der Spiele des Spieltags */
  order: string[]
  userMatchId: string
  userSide: Side
  speed: Speed
  paused: boolean
  halftimeShown: boolean
  /** Pause vor der Verlängerung bzw. dem Elfmeterschießen schon gezeigt */
  extraTimeShown: boolean
  shootoutShown: boolean
  done: boolean
  /** Leihkader der Pokalgegner (für Namen im Ticker) */
  guests: Record<string, Player>
}

export interface SetupOpts {
  difficulty: Difficulty
  /** Szenario (fehlt = freies Spiel) */
  scenario?: string
}

export interface GameStore {
  game: GameState | null
  /** Speicherplatz des laufenden Spiels (null = nicht gespeichert) */
  slot: SlotId | null
  /** Letzter Speicherfehler oder null */
  saveError: string | null
  /** Zeitpunkt des letzten erfolgreichen Speicherns */
  savedAt: string | null
  setup: LeagueSetup | null
  /** Optionen der Karriere, die gerade eingerichtet wird */
  setupOpts: SetupOpts
  /** Szenarien: Fortschritt über alle Spielstände */
  scenarioProgress: ScenarioProgress
  screen: Screen
  ligaTab: LigaTab
  go: (screen: Screen) => void
  setLigaTab: (tab: LigaTab) => void
  /** Neues Ligensystem zur Vereinsauswahl erzeugen */
  newSetup: (seed?: number, bezirk?: string, opts?: SetupOpts) => void
  /** Schwierigkeitsgrad der Karriere, die eingerichtet wird */
  setDifficulty: (d: Difficulty) => void
  /** Karriere mit gewähltem Verein auf einem Speicherplatz starten */
  chooseClub: (teamId: string, managerName: string, slot: SlotId | null) => void
  /** Nach dem Saisonende in die nächste Saison wechseln */
  newSeason: () => void
  /** Jobangebot nach Saisonende annehmen */
  takeJob: (teamId: string) => void
  // Speicherstände
  loadSlot: (slot: SlotId) => string | null
  saveToSlot: (slot: SlotId) => string | null
  removeSlot: (slot: SlotId) => void
  importSave: (text: string, slot: SlotId | null) => string | null
  /** Nächsten Spieltag sofort simulieren */
  playNextInstant: () => void
  /** Spielstand direkt setzen (Laden, Tests) */
  setGame: (game: GameState | null) => void
  update: (fn: (g: GameState) => GameState) => void
  // Aufstellung und Taktik
  setFormation: (f: Formation) => void
  /** eigene Formation speichern, auf Wunsch gleich aufstellen */
  saveFormation: (name: string, code: CustomFormation, apply: boolean) => TransferFeedback
  deleteFormation: (code: CustomFormation) => void
  setStyle: (s: PlayStyle) => void
  setPressing: (p: Pressing) => void
  setInstruction: (i: Instruction) => void
  /** Rolle vergeben; null = automatisch */
  setRole: (role: RoleKey, playerId: string | null) => void
  setTraining: (focus: TrainingFocus) => void
  setTicketLevel: (ticket: number) => void
  buildStadium: (index: number) => TransferFeedback
  pickSponsor: (index: number) => TransferFeedback
  /** Fantag ausrichten (einmal je Halbserie) */
  fanDay: () => TransferFeedback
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
  bid: (playerId: string, amount: number, years?: number) => TransferFeedback
  takeCounter: (playerId: string, years?: number) => TransferFeedback
  signFree: (playerId: string, years?: number) => TransferFeedback
  loanIn: (playerId: string, withOption: boolean) => TransferFeedback
  exerciseOption: (playerId: string) => TransferFeedback
  lend: (playerId: string, teamId: string) => TransferFeedback
  answerOffer: (offerId: string, accept: boolean) => TransferFeedback
  offerPlayer: (playerId: string) => TransferFeedback
  extend: (playerId: string, years: number) => TransferFeedback
  offerContract: (playerId: string, salary: number, years: number, clause?: number) => TransferFeedback
  payClause: (playerId: string, years?: number) => TransferFeedback
  takeContractCounter: (playerId: string) => TransferFeedback
  /** Vorabvertrag für einen fremden Spieler mit auslaufendem Vertrag */
  offerPreContract: (playerId: string, salary: number, years: number) => TransferFeedback
  /** Vertrag mit einem Nebensponsor (Index in sideOffers) */
  signSide: (index: number) => TransferFeedback
  takePreCounter: (playerId: string) => TransferFeedback
  answerPress: (questionId: string, answer: number) => string
  hireStaff: (role: StaffRole, level: number) => TransferFeedback
  /** Vereinslegende in den Trainerstab holen */
  hireLegend: (id: string, role: StaffRole) => TransferFeedback
  // Nachwuchs und Scouting
  promote: (playerId: string, toSecond?: boolean) => TransferFeedback
  /** Auslandsscouting */
  sendScout: (country: string, focus: AbroadFocus, position?: Position) => TransferFeedback
  recallScout: (missionId: string) => TransferFeedback
  signAbroad: (findId: string) => TransferFeedback
  dropFind: (findId: string) => TransferFeedback
  /** Zweite Mannschaft (U23) */
  foundSecond: () => TransferFeedback
  disbandSecond: () => TransferFeedback
  toSecond: (playerId: string) => TransferFeedback
  toFirst: (playerId: string) => TransferFeedback
  releaseYouthPlayer: (playerId: string) => TransferFeedback
  /** Sichtungstag: einem Kandidaten einen Platz geben */
  signTrialCandidate: (index: number) => TransferFeedback
  /** Abteilung der Akademie bauen oder schließen */
  setDept: (id: AcademyDept, build: boolean) => TransferFeedback
  /** Talent bei den Profis mittrainieren lassen (an/aus) */
  toggleProTraining: (playerId: string) => TransferFeedback
  /** Fördervertrag anbieten bzw. auflösen */
  setYouthDeal: (playerId: string, sign: boolean) => TransferFeedback
  /** Trainervertrag nachverhandeln */
  negotiateCoach: (terms: CoachTerms) => TransferFeedback
  /** Privatleben: Immobilien, Aktien, Luxus kaufen und verkaufen */
  buyProperty: (id: string) => TransferFeedback
  sellProperty: (uid: string) => TransferFeedback
  tradeShares: (id: string, count: number) => TransferFeedback
  buyLuxury: (id: string) => TransferFeedback
  sellLuxury: (uid: string) => TransferFeedback
  setYouthScouting: (level: number) => TransferFeedback
  /** Jugendakademie eine Stufe aus- (+1) oder zurückbauen (−1) */
  changeAcademy: (dir: 1 | -1) => TransferFeedback
  /** Trainingsgelände oder Fanshop aus- (1) oder zurückbauen (-1) */
  changeFacility: (kind: FacilityKind, dir: 1 | -1) => TransferFeedback
  /** Regler des Kaderetats: Anteil für Gehälter */
  setWageShare: (share: number) => TransferFeedback
  scout: (playerId: string) => TransferFeedback
}

/** Ändert den eigenen Verein unveränderlich */
function withUserTeam(game: GameState, fn: (t: Team) => Team): GameState {
  return { ...game, teams: game.teams.map((t) => (t.id === game.userTeamId ? fn(t) : t)) }
}

const boot = loadActive()

/** Bildschirm nach einem Spieltag */
function afterMatchday(game: GameState, current: Screen): Screen {
  return game.seasonEnded || game.gameOver ? 'saisonende' : current
}

export const useGame = create<GameStore>((set, get) => ({
  game: boot?.state ?? null,
  slot: boot?.slot ?? null,
  saveError: null,
  savedAt: null,
  setup: null,
  setupOpts: { difficulty: 'normal' },
  scenarioProgress: readScenarioProgress(),
  screen: 'start',
  ligaTab: 'tabelle',
  go: (screen) => set({ screen }),
  setLigaTab: (ligaTab) => set({ ligaTab }),
  newSetup: (seed, bezirk, opts) => {
    const s = seed ?? Math.floor(Math.random() * 0xffffffff)
    // Ohne Angaben (Startbildschirm): freies Spiel
    const setupOpts = opts ?? (seed === undefined && bezirk === undefined ? { difficulty: get().setupOpts.difficulty } : get().setupOpts)
    set({ setup: createLeagueSetup(s, bezirk ?? get().setup?.bezirk ?? DEFAULT_REGION), setupOpts, screen: 'auswahl' })
  },
  setDifficulty: (difficulty) => set({ setupOpts: { ...get().setupOpts, difficulty } }),
  chooseClub: (teamId, managerName, slot) => {
    const setup = get().setup
    if (!setup) return
    const { scenario, difficulty } = get().setupOpts
    const game = startCareer(setup, teamId, managerName.trim() || 'Trainer')
    if (scenario) startScenario(game, scenario, difficulty)
    else applyDifficulty(game, difficulty)
    set({ game, slot, live: null, setup: null, screen: 'uebersicht' })
  },
  newSeason: () => {
    const game = get().game
    if (!game || !game.seasonEnded || game.gameOver) return
    set({ game: startNewSeason(game), screen: 'uebersicht' })
  },
  takeJob: (teamId) => {
    const game = get().game
    if (!game) return
    set({ game: acceptJob(game, teamId) })
  },
  loadSlot: (slot) => {
    try {
      const game = readSlot(slot)
      if (!game) return 'Dieser Speicherplatz ist leer.'
      set({ game, slot, live: null, setup: null, saveError: null, screen: afterMatchday(game, 'uebersicht') })
      return null
    } catch (e) {
      return e instanceof SaveError ? e.message : 'Der Spielstand konnte nicht geladen werden.'
    }
  },
  saveToSlot: (slot) => {
    const game = get().game
    if (!game) return 'Kein Spiel geladen.'
    const error = writeSlot(slot, game)
    set(error ? { saveError: error } : { slot, saveError: null, savedAt: new Date().toISOString() })
    return error
  },
  removeSlot: (slot) => {
    deleteSlot(slot)
    if (get().slot === slot) set({ slot: null })
  },
  importSave: (text, slot) => {
    let game: GameState
    try {
      game = parseSave(text).state
    } catch (e) {
      return e instanceof SaveError ? e.message : 'Die Datei konnte nicht gelesen werden.'
    }
    set({ game, slot, live: null, setup: null, screen: afterMatchday(game, 'uebersicht') })
    return null
  },
  playNextInstant: () => {
    const game = get().game
    if (!game || game.seasonEnded || game.gameOver) return
    const next = playMatchday(game)
    set({ game: next, screen: afterMatchday(next, get().screen) })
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
  saveFormation: (name, code, apply) => {
    const res = applyTransfer(set, get, (g) => saveFormation(g, name, code))
    if (apply && res.outcome === 'angenommen') get().setFormation(code)
    return res
  },
  deleteFormation: (code) => get().update((g) => deleteFormation(g, code)),
  setStyle: (style) => get().update((g) => withUserTeam(g, (t) => ({ ...t, tactics: { ...t.tactics, style } }))),
  setPressing: (pressing) => get().update((g) => withUserTeam(g, (t) => ({ ...t, tactics: { ...t.tactics, pressing } }))),
  setInstruction: (instruction) => get().update((g) => withUserTeam(g, (t) => ({ ...t, tactics: { ...t.tactics, instruction } }))),
  setRole: (role, playerId) =>
    get().update((g) =>
      withUserTeam(g, (t) => {
        const roles = { ...t.roles }
        if (playerId) roles[role] = playerId
        else delete roles[role]
        return { ...t, roles }
      }),
    ),
  setTraining: (training) => get().update((g) => ({ ...g, training })),
  setTicketLevel: (ticket) => get().update((g) => setTicket(g, ticket)),
  buildStadium: (index) => applyTransfer(set, get, (g) => startBuild(g, index)),
  pickSponsor: (index) => applyTransfer(set, get, (g) => chooseSponsor(g, index)),
  fanDay: () => applyTransfer(set, get, holdFanDay),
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
    const next = nextFixture(repaired)
    if (!next) return
    const base = { speed: 1 as Speed, paused: false, halftimeShown: false, extraTimeShown: false, shootoutShown: false, done: false }
    if (next.kind === 'pokal' || next.kind === 'europa') {
      const tie = next.tie
      const { match, guests } = next.kind === 'pokal' ? createCupMatch(repaired, tie) : createEuroMatch(repaired, next)
      return set({
        game: repaired,
        screen: 'spiel',
        live: {
          ...base,
          kind: 'pokal',
          title: next.kind === 'pokal' ? `${next.cup.name} · ${next.round.name}` : `${next.comp.name} · ${EURO_DATES[next.index].name}`,
          fixtures: [{ id: tie.id, homeId: tie.homeId, awayId: tie.awayId }],
          states: { [tie.id]: match },
          order: [tie.id],
          userMatchId: tie.id,
          userSide: tie.homeId === repaired.userTeamId ? 'home' : 'away',
          guests,
        },
      })
    }
    const { states, userMatchId } = createMatchdayStates(repaired)
    const md = nextMatchday(repaired)
    if (!userMatchId || !md) return
    const um = md.find((m) => m.id === userMatchId)!
    set({
      game: repaired,
      screen: 'spiel',
      live: {
        ...base,
        kind: 'liga',
        title: `Spieltag ${um.matchday}`,
        fixtures: md.map(({ id, homeId, awayId }) => ({ id, homeId, awayId })),
        states,
        order: md.map((m) => m.id),
        userMatchId,
        userSide: um.homeId === repaired.userTeamId ? 'home' : 'away',
        guests: {},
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
    const extraTime = !live.extraTimeShown && user.extraTime
    const shootout = !live.shootoutShown && !!user.shootout
    set({
      live: {
        ...live,
        states,
        done,
        paused: done || halftime || extraTime || shootout,
        halftimeShown: live.halftimeShown || halftime,
        extraTimeShown: live.extraTimeShown || extraTime,
        shootoutShown: live.shootoutShown || shootout,
      },
    })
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
    set({ live: { ...live, states, done: true, paused: true, halftimeShown: true, extraTimeShown: true, shootoutShown: true } })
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
    set({ game: next, live: null, screen: afterMatchday(next, 'uebersicht') })
  },

  bid: (playerId, amount, years) => applyTransfer(set, get, (g) => makeBid(g, playerId, amount, years)),
  takeCounter: (playerId, years) => applyTransfer(set, get, (g) => acceptCounter(g, playerId, years)),
  signFree: (playerId, years) => applyTransfer(set, get, (g) => signFreeAgent(g, playerId, years)),
  loanIn: (playerId, withOption) => applyTransfer(set, get, (g) => loanIn(g, playerId, withOption)),
  exerciseOption: (playerId) => applyTransfer(set, get, (g) => exerciseOption(g, playerId)),
  lend: (playerId, teamId) => applyTransfer(set, get, (g) => lendPlayer(g, playerId, teamId)),
  answerOffer: (offerId, accept) => applyTransfer(set, get, (g) => respondToOffer(g, offerId, accept)),
  offerPlayer: (playerId) => applyTransfer(set, get, (g) => requestOffer(g, playerId)),
  extend: (playerId, years) => applyTransfer(set, get, (g) => extendContract(g, playerId, years)),
  offerContract: (playerId, salary, years, clause = 0) => applyTransfer(set, get, (g) => offerContract(g, playerId, salary, years, clause)),
  payClause: (playerId, years) => applyTransfer(set, get, (g) => payClause(g, playerId, years)),
  takeContractCounter: (playerId) => applyTransfer(set, get, (g) => acceptContractCounter(g, playerId)),
  offerPreContract: (playerId, salary, years) => applyTransfer(set, get, (g) => offerPreContract(g, playerId, salary, years)),
  signSide: (index) => applyTransfer(set, get, (g) => signSideDeal(g, index)),
  takePreCounter: (playerId) => applyTransfer(set, get, (g) => acceptPreCounter(g, playerId)),
  hireStaff: (role, level) => applyTransfer(set, get, (g) => setStaff(g, role, level)),
  hireLegend: (id, role) => applyTransfer(set, get, (g) => hireLegend(g, id, role)),
  answerPress: (questionId, answer) => {
    const game = get().game
    if (!game) return ''
    const res = answerPress(game, questionId, answer)
    if (res.state !== game) set({ game: res.state })
    return res.message
  },
  promote: (playerId, toSecond = false) => applyTransfer(set, get, (g) => promoteYouth(g, playerId, toSecond)),
  foundSecond: () => applyTransfer(set, get, (g) => foundSecond(g)),
  sendScout: (country, focus, position) => applyTransfer(set, get, (g) => sendScout(g, country, focus, position)),
  recallScout: (id) => applyTransfer(set, get, (g) => recallScout(g, id)),
  signAbroad: (id) => applyTransfer(set, get, (g) => signAbroad(g, id)),
  dropFind: (id) => applyTransfer(set, get, (g) => dropFind(g, id)),
  disbandSecond: () => applyTransfer(set, get, (g) => disbandSecond(g)),
  toSecond: (playerId) => applyTransfer(set, get, (g) => moveToSecond(g, playerId)),
  toFirst: (playerId) => applyTransfer(set, get, (g) => moveToFirst(g, playerId)),
  releaseYouthPlayer: (playerId) => applyTransfer(set, get, (g) => releaseYouth(g, playerId)),
  signTrialCandidate: (index) => applyTransfer(set, get, (g) => signTrial(g, index)),
  setDept: (id, build) => applyTransfer(set, get, (g) => (build ? buildDept(g, id) : closeDept(g, id))),
  toggleProTraining: (playerId) => applyTransfer(set, get, (g) => toggleProTraining(g, playerId)),
  setYouthDeal: (playerId, sign) => applyTransfer(set, get, (g) => (sign ? signYouthDeal(g, playerId) : cancelYouthDeal(g, playerId))),
  negotiateCoach: (terms) => applyTransfer(set, get, (g) => negotiateContract(g, terms)),
  buyProperty: (id) => applyTransfer(set, get, (g) => buyProperty(g, id)),
  sellProperty: (uid) => applyTransfer(set, get, (g) => sellProperty(g, uid)),
  tradeShares: (id, count) => applyTransfer(set, get, (g) => (count > 0 ? buyShares(g, id, count) : sellShares(g, id, -count))),
  buyLuxury: (id) => applyTransfer(set, get, (g) => buyLuxury(g, id)),
  sellLuxury: (uid) => applyTransfer(set, get, (g) => sellLuxury(g, uid)),
  setYouthScouting: (level) => applyTransfer(set, get, (g) => setYouthScout(g, level)),
  changeAcademy: (dir) => applyTransfer(set, get, (g) => (dir > 0 ? upgradeAcademy(g) : downgradeAcademy(g))),
  changeFacility: (kind, dir) => applyTransfer(set, get, (g) => (dir > 0 ? upgradeFacility(g, kind) : downgradeFacility(g, kind))),
  setWageShare: (share) => applyTransfer(set, get, (g) => setWageShare(g, share)),
  scout: (playerId) => applyTransfer(set, get, (g) => startScouting(g, playerId)),
}))

// Automatisch speichern, sobald sich der Spielstand ändert (u. a. nach jedem Spieltag).
// Während eines Live-Spiels ändert sich der Spielstand nicht; gespeichert wird danach.
useGame.subscribe((s, prev) => {
  if (!s.game || s.game === prev.game) return
  // Szenario-Fortschritt gilt über alle Spielstände
  if (s.game.scenario && s.game.scenario !== prev.game?.scenario) {
    const a = attemptOf(s.game, new Date().toISOString())
    const merged = a ? mergeAttempt(s.scenarioProgress, a) : s.scenarioProgress
    if (merged !== s.scenarioProgress) {
      writeScenarioProgress(merged)
      useGame.setState({ scenarioProgress: merged })
    }
  }
  if (!s.slot) return
  const error = writeSlot(s.slot, s.game)
  if (error !== s.saveError || !error) useGame.setState(error ? { saveError: error } : { saveError: null, savedAt: new Date().toISOString() })
})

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

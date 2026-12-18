// Match-Engine: simuliert ein Spiel Minute für Minute.
// Der Zustand ist reines JSON und lässt sich pausieren, ändern (Wechsel,
// Taktik) und fortsetzen – dieselbe Engine treibt den Live-Ticker an.
import { FORMATIONS } from '../data/formations'
import type {
  Formation,
  MatchEvent,
  MatchEventType,
  MatchResult,
  MatchStats,
  Player,
  Position,
  Roles,
  SetPiece,
  Side,
  Tactics,
  TraitId,
} from '../types'
import { captainBonus, freekickSkill, instructionEffect, penaltySkill as rolePenaltySkill, resolveRoles } from './instructions'
import { autoLineup, fitnessFactor, formFactor, moraleFactor, positionFit, positionGroup } from './lineup'
import { createRng, type Rng } from './rng'
import {
  assistWeight,
  cardWeight,
  drainWeight,
  eventTrait,
  finishing,
  freekickBonus,
  injuryWeight,
  leaderBoost,
  penaltyKeeperMalus,
  ratingMods,
  shooterWeight,
  traitsOf,
  wingWeight,
} from './traits'

export const MAX_SUBS = 5
export const MATCH_MINUTES = 90
/** Ende der Verlängerung in K.-o.-Spielen */
export const EXTRA_TIME_END = 120

/** Kalibrierte Konstanten (siehe match.test.ts) */
export const TUNING = {
  possessionExp: 1.2,
  chanceBase: 0.225,
  chanceExp: 0.75,
  goalBase: 0.151,
  goalExp: 0.55,
  homeAdvantage: 1.05,
  dayFormSd: 0.035,
  yellowPerMinute: 0.019,
  redPerMinute: 0.0005,
  injuryPerMinute: 0.0012,
  conditionDrain: 0.3,
  /** Anteil der Chancen, die ein Elfmeter sind */
  penaltyShare: 0.014,
  /** Anteil der Chancen, die ein direkter Freistoß sind */
  freekickShare: 0.055,
}

/** Was die Engine von einem Spieler wissen muss */
export interface PlayerSnapshot {
  id: string
  position: Position
  strength: number
  form: number
  /** Frische vor dem Spiel (fehlt = 100) */
  fitness?: number
  /** Moral (fehlt = 60) */
  morale?: number
  /** Eigenschaften (fehlt = keine) */
  traits?: TraitId[]
}

/** Einflüsse von außen (Training): Faktoren, 1 = neutral */
export interface SideMods {
  /** Verletzungsrisiko */
  injury?: number
  /** Kraftverlust */
  drain?: number
  /** Mannschaftsstärke */
  cohesion?: number
  /** Standards: Trefferquote bei Elfmetern und Freistößen */
  setPieces?: number
  /** Torwartstärke (Torwarttrainer) */
  keeper?: number
}

export interface MatchSide {
  teamId: string
  tactics: Tactics
  /** Trainingseinflüsse (nur eigener Verein) */
  mods?: SideMods
  /** Spieler-IDs je Slot der Formation */
  lineup: (string | null)[]
  /** Auswechselspieler */
  bench: string[]
  /** alle beteiligten Spieler */
  players: Player[]
  /** Vorgaben für Kapitän und Schützen (fehlt = automatisch) */
  roles?: Roles
}

export interface OnPitch {
  playerId: string
  /** Position des Slots, auf dem er spielt */
  pos: Position
  slot: number
}

export interface SideState {
  teamId: string
  tactics: Tactics
  onPitch: OnPitch[]
  bench: string[]
  subsUsed: number
  /** Spieler mit Gelb */
  booked: string[]
  sentOff: string[]
  injured: string[]
  /** alle Spieler, die eingesetzt wurden */
  played: string[]
  condition: Record<string, number>
  /** Co-Trainer wechselt automatisch (KI) */
  autoSubs: boolean
  /** Tagesform-Faktor */
  dayForm: number
  /** Trainingseinflüsse */
  mods?: SideMods
  /** Kapitän, Elfmeter- und Freistoßschütze */
  roles: Roles
  /** Stärkebonus, solange der Kapitän auf dem Platz steht */
  captainBoost: number
}

/** Ballposition pro Minute für die 2D-Ansicht */
export interface BallFrame {
  /** 0 = Heim hat den Ball, 1 = Gast */
  s: 0 | 1
  /** 0 = Mittelfeld, 1 = Angriffsdrittel, 2 = Strafraum */
  z: 0 | 1 | 2
  /** seitliche Position 0–100 */
  y: number
}

export interface MatchState {
  minute: number
  home: SideState
  away: SideState
  score: [number, number]
  events: MatchEvent[]
  frames: BallFrame[]
  possessionMinutes: [number, number]
  shots: [number, number]
  onTarget: [number, number]
  yellow: [number, number]
  red: [number, number]
  roster: Record<string, PlayerSnapshot>
  rngState: number
  finished: boolean
  /** K.-o.-Spiel: bei Gleichstand Verlängerung und Elfmeterschießen */
  knockout: boolean
  extraTime: boolean
  neutral?: boolean
  /** Rückspiel: Tore aus dem Hinspiel aus Sicht dieser Partie [Heim, Gast] */
  aggregate?: [number, number]
  /** laufendes bzw. beendetes Elfmeterschießen */
  shootout?: Shootout
}

export interface Shootout {
  /** Anzahl ausgeführter Elfmeter (beide Teams zusammen) */
  kicks: number
  score: [number, number]
  /** Schützenreihenfolge je Team */
  order: [string[], string[]]
}

export interface Ratings {
  att: number
  mid: number
  def: number
  gk: number
}

const WEIGHTS: Record<Position, { att: number; mid: number; def: number; gk: number }> = {
  TW: { att: 0, mid: 0, def: 0, gk: 1 },
  IV: { att: 0, mid: 0.1, def: 1, gk: 0 },
  AV: { att: 0.15, mid: 0.3, def: 0.75, gk: 0 },
  ZM: { att: 0.2, mid: 1, def: 0.3, gk: 0 },
  OM: { att: 0.55, mid: 0.7, def: 0.05, gk: 0 },
  FL: { att: 0.8, mid: 0.35, def: 0.05, gk: 0 },
  ST: { att: 1, mid: 0.1, def: 0, gk: 0 },
}
const NORM = { att: 4, mid: 4, def: 4, gk: 1 }

const FORMATION_MOD: Record<Formation, { att: number; mid: number; def: number }> = {
  '4-4-2': { att: 1, mid: 1, def: 1 },
  '4-3-3': { att: 1.05, mid: 0.99, def: 0.97 },
  '3-5-2': { att: 1.01, mid: 1.05, def: 0.96 },
  '4-2-3-1': { att: 1.02, mid: 1.03, def: 0.99 },
  '5-3-2': { att: 0.94, mid: 0.98, def: 1.07 },
}

const STYLE_MOD = {
  defensiv: { att: 0.9, mid: 1, def: 1.08 },
  ausgewogen: { att: 1, mid: 1, def: 1 },
  offensiv: { att: 1.1, mid: 1, def: 0.92 },
} as const

const PRESSING_MOD = {
  niedrig: { mid: 0.95, def: 1.02, drain: 0.8, cards: 0.85 },
  mittel: { mid: 1, def: 1, drain: 1, cards: 1 },
  hoch: { mid: 1.06, def: 0.99, drain: 1.35, cards: 1.3 },
} as const

export function conditionFactor(condition: number): number {
  return fitnessFactor(condition)
}

/** Verletzungsrisiko nach Kraft: unter 60 % steigt es deutlich */
export function injuryRisk(condition: number): number {
  return 1 + Math.max(0, 60 - condition) / 30
}

function snapshot(p: Player): PlayerSnapshot {
  return {
    id: p.id,
    position: p.position,
    strength: p.strength,
    form: p.form,
    ...(p.fitness !== undefined && p.fitness < 100 ? { fitness: p.fitness } : {}),
    ...(p.morale !== undefined && p.morale !== 60 ? { morale: p.morale } : {}),
    ...withTraits(p),
  }
}

function withTraits(p: Player): { traits?: TraitId[] } {
  const t = traitsOf(p)
  return t.length > 0 ? { traits: t } : {}
}

const traitsIn = (state: Pick<MatchState, 'roster'>, id: string | undefined): TraitId[] | undefined => (id ? state.roster[id]?.traits : undefined)

function effective(state: MatchState, side: SideState, op: OnPitch): number {
  const p = state.roster[op.playerId]
  return (
    p.strength *
    positionFit(p.position, op.pos) *
    formFactor(p.form) *
    conditionFactor(side.condition[op.playerId] ?? 100) *
    moraleFactor(p.morale ?? 60)
  )
}

/** Angriffs-, Mittelfeld-, Abwehr- und Torwartstärke einer Mannschaft */
export function sideRatings(state: MatchState, which: Side): Ratings {
  const side = state[which]
  const r = { att: 0, mid: 0, def: 0, gk: 0 }
  let leaders = 0
  for (const op of side.onPitch) {
    const eff = effective(state, side, op)
    const w = WEIGHTS[op.pos]
    const traits = traitsIn(state, op.playerId)
    const t = ratingMods(traits)
    if (traits?.includes('fuehrung')) leaders++
    r.att += eff * w.att * t.att
    r.mid += eff * w.mid * t.mid
    r.def += eff * w.def * t.def
    r.gk += eff * w.gk * t.gk
  }
  // Ohne Torwart steht notdürftig ein Feldspieler im Tor
  if (r.gk === 0) r.gk = 20
  const f = FORMATION_MOD[side.tactics.formation]
  const s = STYLE_MOD[side.tactics.style]
  const pr = PRESSING_MOD[side.tactics.pressing]
  const home = which === 'home' && !state.neutral ? TUNING.homeAdvantage : 1
  const captain = side.roles.captain && side.onPitch.some((o) => o.playerId === side.roles.captain) ? side.captainBoost : 1
  const k = home * side.dayForm * (side.mods?.cohesion ?? 1) * captain * leaderBoost(leaders)
  // Anweisung: Ballbesitz kostet oder bringt Mittelfeldstärke
  const ins = instructionEffect({ own: side.tactics, opp: state[other(which)].tactics, wings: 0, attVsDef: 1 })
  return {
    att: (r.att / NORM.att) * f.att * s.att * k,
    mid: (r.mid / NORM.mid) * f.mid * s.mid * pr.mid * ins.mid * k,
    def: (r.def / NORM.def) * f.def * s.def * pr.def * k,
    gk: r.gk * k * (side.mods?.keeper ?? 1),
  }
}

function createSide(side: MatchSide, rng: Rng, autoSubs: boolean): SideState {
  const slots = FORMATIONS[side.tactics.formation]
  const ids = new Set(side.players.map((p) => p.id))
  let lineup = side.lineup.slice(0, slots.length)
  if (lineup.filter((id) => id && ids.has(id)).length < 11) {
    lineup = autoLineup(side.players, side.tactics.formation)
  }
  const onPitch: OnPitch[] = []
  lineup.forEach((id, slot) => {
    if (id && ids.has(id)) onPitch.push({ playerId: id, pos: slots[slot].pos, slot })
  })
  const starters = new Set(onPitch.map((o) => o.playerId))
  const bench = side.bench.filter((id) => ids.has(id) && !starters.has(id)).slice(0, 9)
  // Wer schon müde ins Spiel geht, beginnt mit weniger Kraft
  const fitness = new Map(side.players.map((p) => [p.id, p.fitness ?? 100]))
  const condition: Record<string, number> = {}
  for (const id of [...starters, ...bench]) condition[id] = fitness.get(id) ?? 100
  const byId = new Map(side.players.map((p) => [p.id, p]))
  const pick = (ids: Iterable<string>) => [...ids].map((id) => byId.get(id)!).filter(Boolean)
  const roles = resolveRoles(side.roles, pick(starters), pick([...starters, ...bench]))
  const captain = roles.captain ? byId.get(roles.captain) : undefined
  return {
    teamId: side.teamId,
    tactics: { ...side.tactics },
    onPitch,
    bench,
    subsUsed: 0,
    booked: [],
    sentOff: [],
    injured: [],
    played: [...starters],
    condition,
    autoSubs,
    dayForm: Math.max(0.9, Math.min(1.1, rng.normal(1, TUNING.dayFormSd))),
    ...(side.mods ? { mods: { ...side.mods } } : {}),
    roles,
    captainBoost: captain ? captainBonus(captain.age) : 1,
  }
}

export interface CreateMatchOptions {
  autoSubsHome?: boolean
  autoSubsAway?: boolean
  /** Pokalspiel: Verlängerung und Elfmeterschießen bei Gleichstand */
  knockout?: boolean
  /** neutraler Ort: kein Heimvorteil */
  neutral?: boolean
  /** Rückspiel eines K.-o.-Duells: Tore aus dem Hinspiel aus Sicht dieser Partie [Heim, Gast] */
  aggregate?: [number, number]
}

/** Bereitet ein Spiel vor (Anpfiff noch nicht erfolgt). */
export function createMatch(home: MatchSide, away: MatchSide, seed: number, opts: CreateMatchOptions = {}): MatchState {
  const rng = createRng(seed)
  const roster: Record<string, PlayerSnapshot> = {}
  for (const p of [...home.players, ...away.players]) roster[p.id] = snapshot(p)
  const state: MatchState = {
    minute: 0,
    home: createSide(home, rng, opts.autoSubsHome ?? true),
    away: createSide(away, rng, opts.autoSubsAway ?? true),
    score: [0, 0],
    events: [],
    frames: [],
    possessionMinutes: [0, 0],
    shots: [0, 0],
    onTarget: [0, 0],
    yellow: [0, 0],
    red: [0, 0],
    roster,
    rngState: 0,
    finished: false,
    knockout: opts.knockout ?? false,
    extraTime: false,
    ...(opts.neutral ? { neutral: true } : {}),
    ...(opts.aggregate ? { aggregate: [...opts.aggregate] as [number, number] } : {}),
  }
  state.events.push({ minute: 0, type: 'kickoff', side: null, score: [0, 0] })
  state.rngState = rng.getState()
  return state
}

const idx = (s: Side) => (s === 'home' ? 0 : 1)
const other = (s: Side): Side => (s === 'home' ? 'away' : 'home')

function pushEvent(state: MatchState, e: Omit<MatchEvent, 'score'>) {
  state.events.push({ ...e, score: [state.score[0], state.score[1]] })
}

/** Eigenschaft für den Ticker an ein Ereignis hängen */
function traitTag(state: MatchState, type: MatchEventType, playerId: string, setPiece?: SetPiece, keeperId?: string): { trait?: TraitId } {
  const t = eventTrait(type, traitsIn(state, playerId), state.minute, setPiece, traitsIn(state, keeperId))
  return t ? { trait: t } : {}
}

function removeFromPitch(side: SideState, playerId: string): OnPitch | undefined {
  const i = side.onPitch.findIndex((o) => o.playerId === playerId)
  if (i < 0) return undefined
  return side.onPitch.splice(i, 1)[0]
}

/** Bester Bankspieler für eine Position */
function bestBenchFor(state: MatchState, side: SideState, pos: Position): string | undefined {
  let best: string | undefined
  let bv = -1
  for (const id of side.bench) {
    const p = state.roster[id]
    if (!p) continue
    const v = p.strength * positionFit(p.position, pos) * formFactor(p.form) * conditionFactor(side.condition[id] ?? p.fitness ?? 100)
    if (v > bv) {
      bv = v
      best = id
    }
  }
  return best
}

/**
 * Auswechslung. Gibt false zurück, wenn sie nicht erlaubt ist
 * (Kontingent erschöpft, Spieler nicht auf dem Feld oder nicht auf der Bank).
 */
export function substitute(state: MatchState, which: Side, outId: string, inId: string): boolean {
  const side = state[which]
  if (state.finished || side.subsUsed >= MAX_SUBS) return false
  const benchIdx = side.bench.indexOf(inId)
  if (benchIdx < 0) return false
  const op = side.onPitch.find((o) => o.playerId === outId)
  if (!op) return false
  op.playerId = inId
  side.bench.splice(benchIdx, 1)
  side.subsUsed++
  side.condition[inId] = side.condition[inId] ?? state.roster[inId]?.fitness ?? 100
  if (!side.played.includes(inId)) side.played.push(inId)
  pushEvent(state, { minute: state.minute, type: 'sub', side: which, playerId: outId, inId })
  return true
}

/** Taktikänderung während des Spiels; bei neuer Formation werden die Slots neu verteilt. */
export function changeTactics(state: MatchState, which: Side, tactics: Tactics): void {
  const side = state[which]
  const formationChanged = tactics.formation !== side.tactics.formation
  side.tactics = { ...tactics }
  if (!formationChanged) return
  const slots = FORMATIONS[tactics.formation]
  const players = side.onPitch.map((o) => state.roster[o.playerId])
  const free = new Set(slots.map((_, i) => i))
  const assigned: OnPitch[] = []
  // Torwart zuerst, dann nach Passung
  const ordered = [...players].sort((a, b) => (a.position === 'TW' ? -1 : b.position === 'TW' ? 1 : 0))
  for (const p of ordered) {
    let bestSlot = -1
    let bv = -1
    for (const i of free) {
      const v = positionFit(p.position, slots[i].pos)
      if (v > bv) {
        bv = v
        bestSlot = i
      }
    }
    if (bestSlot >= 0) {
      free.delete(bestSlot)
      assigned.push({ playerId: p.id, pos: slots[bestSlot].pos, slot: bestSlot })
    }
  }
  side.onPitch = assigned
}

function chooseShooter(state: MatchState, side: SideState, rng: Rng): OnPitch {
  return rng.weighted(side.onPitch, (o) => {
    const w = WEIGHTS[o.pos].att + (o.pos === 'TW' ? 0 : 0.03)
    return w * w * state.roster[o.playerId].strength * shooterWeight(traitsIn(state, o.playerId))
  })
}

function chooseAssist(state: MatchState, side: SideState, shooter: string, rng: Rng): string | undefined {
  const candidates = side.onPitch.filter((o) => o.playerId !== shooter && o.pos !== 'TW')
  if (candidates.length === 0 || !rng.chance(0.74)) return undefined
  return rng.weighted(candidates, (o) => {
    const w = WEIGHTS[o.pos]
    return (w.mid * 0.6 + w.att) * state.roster[o.playerId].strength * assistWeight(traitsIn(state, o.playerId))
  }).playerId
}

function chooseOffender(state: MatchState, side: SideState, rng: Rng): OnPitch | undefined {
  const field = side.onPitch.filter((o) => o.pos !== 'TW')
  if (field.length === 0) return undefined
  return rng.weighted(field, (o) => (0.4 + WEIGHTS[o.pos].def + WEIGHTS[o.pos].mid * 0.6) * cardWeight(traitsIn(state, o.playerId)))
}

function sendOff(state: MatchState, which: Side, playerId: string) {
  const side = state[which]
  removeFromPitch(side, playerId)
  side.sentOff.push(playerId)
  state.red[idx(which)]++
}

/** Flügelstärke: Außenverteidiger und Flügelspieler, gemessen am Schnitt der Feldspieler */
function wingStrength(state: MatchState, side: SideState): number {
  const field = side.onPitch.filter((o) => o.pos !== 'TW')
  if (field.length === 0) return 0
  const eff = field.map((o) => ({ o, v: effective(state, side, o) }))
  const avg = eff.reduce((s, x) => s + x.v, 0) / eff.length
  return eff.filter((x) => x.o.pos === 'FL' || x.o.pos === 'AV').reduce((s, x) => s + x.v * wingWeight(traitsIn(state, x.o.playerId)), 0) / Math.max(1, avg)
}

/** Schütze für einen Elfmeter oder Freistoß: der bestimmte, sonst der Beste auf dem Platz */
function takerOnPitch(state: MatchState, side: SideState, kind: SetPiece): OnPitch {
  const chosen = side.roles[kind]
  const own = chosen ? side.onPitch.find((o) => o.playerId === chosen) : undefined
  if (own) return own
  const skill = (p: PlayerSnapshot) => (kind === 'penalty' ? rolePenaltySkill(p) : freekickSkill(p) + freekickBonus(p.traits))
  return side.onPitch.reduce((best, o) => {
    const a = state.roster[o.playerId]
    const b = state.roster[best.playerId]
    return a && b && skill(a) > skill(b) ? o : best
  }, side.onPitch[0])
}

/** Trefferchance bei Elfmeter bzw. direktem Freistoß */
export function setPieceChance(state: Pick<MatchState, 'roster'>, kind: SetPiece, shooterId: string, keeperId: string | undefined, mod = 1): number {
  const shooter = state.roster[shooterId]
  const keeper = keeperId ? state.roster[keeperId] : undefined
  const gk = keeper ? keeper.strength : 30
  if (kind === 'penalty') {
    const skill = shooter ? rolePenaltySkill(shooter) - 8 : 50
    return Math.max(0.5, Math.min(0.92, (0.76 + (skill - gk) * 0.003) * (1 + (mod - 1) * 0.3) - penaltyKeeperMalus(keeper?.traits)))
  }
  const skill = shooter ? freekickSkill(shooter) + freekickBonus(shooter.traits) - 8 : 50
  return Math.max(0.03, Math.min(0.18, (0.075 + (skill - gk) * 0.002) * mod))
}

/** Durchschnittliches Verletzungsrisiko der Spieler auf dem Feld */
function sideInjuryRisk(state: MatchState, side: SideState): number {
  if (side.onPitch.length === 0) return 1
  return side.onPitch.reduce((s, o) => s + playerInjuryRisk(state, side, o), 0) / side.onPitch.length
}

function playerInjuryRisk(state: MatchState, side: SideState, o: OnPitch): number {
  return injuryRisk(side.condition[o.playerId] ?? 100) * injuryWeight(traitsIn(state, o.playerId))
}

function handleInjury(state: MatchState, which: Side, rng: Rng) {
  const side = state[which]
  // Müde Spieler verletzen sich eher
  const victim = side.onPitch.length > 0 ? rng.weighted(side.onPitch, (o) => playerInjuryRisk(state, side, o)) : undefined
  if (!victim) return
  side.injured.push(victim.playerId)
  pushEvent(state, { minute: state.minute, type: 'injury', side: which, playerId: victim.playerId, ...traitTag(state, 'injury', victim.playerId) })
  // Verletzte werden immer ausgewechselt, solange Wechsel übrig sind
  const replacement = bestBenchFor(state, side, victim.pos)
  if (side.subsUsed < MAX_SUBS && replacement) {
    substitute(state, which, victim.playerId, replacement)
  } else {
    removeFromPitch(side, victim.playerId)
  }
}

function aiSubstitutions(state: MatchState, which: Side, rng: Rng) {
  const side = state[which]
  if (!side.autoSubs || side.subsUsed >= MAX_SUBS || state.minute < 55) return
  // Bis zu 3 geplante Wechsel ab Minute 55, bevorzugt müde Spieler
  const planned = Math.min(MAX_SUBS, 3 + (state.minute > 80 ? 1 : 0))
  if (side.subsUsed >= planned || !rng.chance(0.09)) return
  const tired = side.onPitch
    .filter((o) => o.pos !== 'TW')
    .sort((a, b) => (side.condition[a.playerId] ?? 100) - (side.condition[b.playerId] ?? 100))[0]
  if (!tired || (side.condition[tired.playerId] ?? 100) > 82) return
  const repl = bestBenchFor(state, side, tired.pos)
  if (repl) substitute(state, which, tired.playerId, repl)
}

/**
 * Spielstand-Effekt: Bei Gleichstand in der Schlussphase wird vorsichtiger
 * gespielt, wer knapp hinten liegt, drängt auf den Ausgleich.
 */
export function gameStateFactor(state: MatchState, att: Side): number {
  const diff = state.score[idx(att)] - state.score[idx(other(att))]
  const m = state.minute
  if (diff === 0) return m >= 70 ? 0.8 : 1
  if (m < 60) return 1
  if (diff === -1) return 1.15
  if (diff === 1) return 0.85
  return diff > 0 ? 0.9 : 1.05
}

function simulateMinute(state: MatchState, rng: Rng) {
  const minute = state.minute
  const rh = sideRatings(state, 'home')
  const ra = sideRatings(state, 'away')

  // Kondition
  for (const which of ['home', 'away'] as Side[]) {
    const side = state[which]
    const drain = TUNING.conditionDrain * PRESSING_MOD[side.tactics.pressing].drain * (side.mods?.drain ?? 1)
    for (const op of side.onPitch) {
      side.condition[op.playerId] = Math.max(0, (side.condition[op.playerId] ?? 100) - drain * drainWeight(traitsIn(state, op.playerId)) * (0.85 + rng.random() * 0.3))
    }
  }

  // Ballbesitz über Mittelfeldvergleich
  const e = TUNING.possessionExp
  const pHome = rh.mid ** e / (rh.mid ** e + ra.mid ** e)
  const att: Side = rng.random() < pHome ? 'home' : 'away'
  const def = other(att)
  state.possessionMinutes[idx(att)]++
  const ra1 = att === 'home' ? rh : ra
  const rd1 = att === 'home' ? ra : rh

  // Chance über Angriff vs. Abwehr, abhängig vom Spielstand und den Anweisungen
  const attVsDef = ra1.att / Math.max(1, rd1.def)
  const insAtt = instructionEffect({ own: state[att].tactics, opp: state[def].tactics, wings: wingStrength(state, state[att]), attVsDef })
  const insDef = instructionEffect({ own: state[def].tactics, opp: state[att].tactics, wings: 0, attVsDef: 1 })
  const pChance =
    TUNING.chanceBase * attVsDef ** TUNING.chanceExp * gameStateFactor(state, att) * insAtt.chance * insDef.oppChance
  let zone: 0 | 1 | 2 = rng.chance(Math.min(0.8, 0.35 * attVsDef)) ? 1 : 0

  if (state[att].onPitch.length > 0 && rng.random() < pChance) {
    zone = 2
    const side = state[att]
    const kind = rng.random()
    const setPiece: SetPiece | undefined = kind < TUNING.penaltyShare ? 'penalty' : kind < TUNING.penaltyShare + TUNING.freekickShare ? 'freekick' : undefined
    const shooter = setPiece ? takerOnPitch(state, side, setPiece) : chooseShooter(state, side, rng)
    state.shots[idx(att)]++
    const gkOp = state[def].onPitch.find((o) => o.pos === 'TW')
    let pGoal: number
    if (setPiece) {
      pGoal = setPieceChance(state, setPiece, shooter.playerId, gkOp ? gkOp.playerId : undefined, side.mods?.setPieces ?? 1)
    } else {
      const shooterEff = effective(state, side, shooter)
      pGoal = Math.min(0.75, TUNING.goalBase * insAtt.goal * finishing(traitsIn(state, shooter.playerId)) * (shooterEff / Math.max(10, rd1.gk)) ** TUNING.goalExp)
    }
    const sp = setPiece ? { setPiece } : {}
    if (rng.random() < pGoal) {
      state.onTarget[idx(att)]++
      state.score[idx(att)]++
      const assistId = setPiece ? undefined : chooseAssist(state, side, shooter.playerId, rng)
      pushEvent(state, { minute, type: 'goal', side: att, playerId: shooter.playerId, ...(assistId ? { assistId } : {}), ...sp, ...traitTag(state, 'goal', shooter.playerId, setPiece) })
    } else {
      const r = rng.random()
      // Elfmeter: meist hält der Torwart; Freistöße landen öfter in der Mauer bzw. daneben
      const [save, post, chance] = setPiece === 'penalty' ? [0.6, 0.72, 0.72] : setPiece === 'freekick' ? [0.35, 0.43, 0.43] : [0.38, 0.44, 0.62]
      if (r < save) {
        state.onTarget[idx(att)]++
        pushEvent(state, { minute, type: 'save', side: att, playerId: shooter.playerId, assistId: gkOp?.playerId, ...sp, ...traitTag(state, 'save', shooter.playerId, setPiece, gkOp?.playerId) })
      } else if (r < post) {
        pushEvent(state, { minute, type: 'post', side: att, playerId: shooter.playerId, ...sp })
      } else if (r < chance) {
        pushEvent(state, { minute, type: 'chance', side: att, playerId: shooter.playerId })
      } else {
        pushEvent(state, { minute, type: 'miss', side: att, playerId: shooter.playerId, ...sp })
      }
    }
  }

  state.frames.push({ s: att === 'home' ? 0 : 1, z: zone, y: rng.int(12, 88) })

  // Karten
  for (const which of ['home', 'away'] as Side[]) {
    const side = state[which]
    const k = PRESSING_MOD[side.tactics.pressing].cards * (which === def ? 1.3 : 0.7)
    if (rng.random() < TUNING.yellowPerMinute * k) {
      const off = chooseOffender(state, side, rng)
      if (off) {
        if (side.booked.includes(off.playerId)) {
          // Verwarnte Spieler halten sich meist zurück
          if (rng.chance(0.3)) {
            state.yellow[idx(which)]++
            pushEvent(state, { minute, type: 'secondYellow', side: which, playerId: off.playerId, ...traitTag(state, 'secondYellow', off.playerId) })
            sendOff(state, which, off.playerId)
          }
        } else {
          side.booked.push(off.playerId)
          state.yellow[idx(which)]++
          pushEvent(state, { minute, type: 'yellow', side: which, playerId: off.playerId, ...traitTag(state, 'yellow', off.playerId) })
        }
      }
    } else if (rng.random() < TUNING.redPerMinute * k) {
      const off = chooseOffender(state, side, rng)
      if (off) {
        pushEvent(state, { minute, type: 'red', side: which, playerId: off.playerId, ...traitTag(state, 'red', off.playerId) })
        sendOff(state, which, off.playerId)
      }
    }
    if (side.onPitch.length > 0 && rng.random() < TUNING.injuryPerMinute * (side.mods?.injury ?? 1) * sideInjuryRisk(state, side)) handleInjury(state, which, rng)
    aiSubstitutions(state, which, rng)
  }
}

/** Spielende der regulären Spielzeit bzw. der Verlängerung */
export function endMinute(state: Pick<MatchState, 'extraTime'>): number {
  return state.extraTime ? EXTRA_TIME_END : MATCH_MINUTES
}

function finish(state: MatchState) {
  state.finished = true
  pushEvent(state, { minute: state.minute, type: 'fulltime', side: null, ...(state.shootout ? { pens: [...state.shootout.score] as [number, number] } : {}) })
}

/** Gefühlte Sicherheit vom Punkt: Abschluss zählt am meisten, Torhüter schießen zuletzt */
function penaltySkill(state: MatchState, op: OnPitch): number {
  const p = state.roster[op.playerId]
  const bonus: Record<Position, number> = { ST: 12, OM: 10, FL: 8, ZM: 6, AV: 2, IV: 0, TW: -40 }
  return (p?.strength ?? 50) + bonus[op.pos] + (p?.form ?? 5)
}

function startShootout(state: MatchState) {
  // der bestimmte Elfmeterschütze tritt zuerst an
  const order = (side: SideState) =>
    side.onPitch
      .slice()
      .sort((a, b) => (b.playerId === side.roles.penalty ? 1 : 0) - (a.playerId === side.roles.penalty ? 1 : 0) || penaltySkill(state, b) - penaltySkill(state, a))
      .map((op) => op.playerId)
  state.shootout = { kicks: 0, score: [0, 0], order: [order(state.home), order(state.away)] }
  pushEvent(state, { minute: state.minute, type: 'shootout', side: null, pens: [0, 0] })
}

/** Ist das Elfmeterschießen entschieden? */
export function shootoutDecided(kicks: number, score: [number, number]): boolean {
  const taken: [number, number] = [Math.ceil(kicks / 2), Math.floor(kicks / 2)]
  if (kicks < 10) {
    const left: [number, number] = [5 - taken[0], 5 - taken[1]]
    return score[0] > score[1] + left[1] || score[1] > score[0] + left[0]
  }
  return kicks % 2 === 0 && score[0] !== score[1]
}

/** Ein Elfmeter; das Heimteam beginnt */
function penaltyKick(state: MatchState, rng: Rng) {
  const so = state.shootout!
  const which: Side = so.kicks % 2 === 0 ? 'home' : 'away'
  const i = idx(which)
  const order = so.order[i]
  const takerId = order[Math.floor(so.kicks / 2) % order.length]
  const keeper = state[other(which)].onPitch.find((op) => op.pos === 'TW') ?? state[other(which)].onPitch[0]
  const shooter = state.roster[takerId]?.strength ?? 50
  const gk = keeper ? (state.roster[keeper.playerId]?.strength ?? 50) : 30
  const p = Math.max(0.5, Math.min(0.92, 0.76 + (shooter - gk) * 0.003 - penaltyKeeperMalus(traitsIn(state, keeper?.playerId))))
  const scored = rng.chance(p)
  if (scored) so.score[i]++
  so.kicks++
  pushEvent(state, { minute: state.minute, type: scored ? 'penScored' : 'penMissed', side: which, playerId: takerId, pens: [...so.score] as [number, number] })
  if (shootoutDecided(so.kicks, so.score)) finish(state)
}

/** Simuliert die nächste Minute bzw. im Elfmeterschießen den nächsten Schuss (veränderlich, ohne Kopie). */
export function advance(state: MatchState): MatchState {
  if (state.finished) return state
  const rng = createRng(state.rngState)
  if (state.shootout) {
    penaltyKick(state, rng)
    state.rngState = rng.getState()
    return state
  }
  state.minute++
  simulateMinute(state, rng)
  if (state.minute === 45) pushEvent(state, { minute: 45, type: 'halftime', side: null })
  if (state.minute >= endMinute(state)) {
    const [h, a] = totalScore(state)
    const level = h === a
    if (!state.knockout || !level) finish(state)
    else if (!state.extraTime) {
      state.extraTime = true
      pushEvent(state, { minute: state.minute, type: 'extratime', side: null })
    } else startShootout(state)
  }
  state.rngState = rng.getState()
  return state
}

/** Spielstand einschließlich Hinspiel (ohne Hinspiel = aktueller Spielstand) */
export function totalScore(state: Pick<MatchState, 'score' | 'aggregate'>): [number, number] {
  const agg = state.aggregate ?? [0, 0]
  return [state.score[0] + agg[0], state.score[1] + agg[1]]
}

/** Unveränderliche Variante für die UI: liefert einen neuen Zustand. */
export function stepMinute(state: MatchState): MatchState {
  return advance(structuredClone(state))
}

/** Spielt bis zum Abpfiff durch. */
export function runToEnd(state: MatchState): MatchState {
  while (!state.finished) advance(state)
  return state
}

export function matchStats(state: MatchState): MatchStats {
  const total = state.possessionMinutes[0] + state.possessionMinutes[1] || 1
  const home = Math.round((state.possessionMinutes[0] / total) * 100)
  return {
    possession: [home, 100 - home],
    shots: [...state.shots],
    onTarget: [...state.onTarget],
    yellow: [...state.yellow],
    red: [...state.red],
  }
}

export type FullResult = MatchResult & { events: MatchEvent[]; stats: MatchStats; attendance: number; played: [string[], string[]] }

export function toResult(state: MatchState, attendance = 0): FullResult {
  const [h, a] = totalScore(state)
  const winner = state.shootout
    ? state.shootout.score[0] > state.shootout.score[1]
      ? state.home.teamId
      : state.away.teamId
    : h === a
      ? undefined
      : h > a
        ? state.home.teamId
        : state.away.teamId
  return {
    homeGoals: state.score[0],
    awayGoals: state.score[1],
    ...(state.extraTime ? { extraTime: true } : {}),
    ...(state.shootout ? { penalties: [...state.shootout.score] as [number, number] } : {}),
    ...(state.knockout && winner ? { winnerId: winner } : {}),
    events: state.events,
    stats: matchStats(state),
    attendance,
    played: [state.home.played.slice(), state.away.played.slice()],
  }
}

/** Ganze Partie auf einmal simulieren. */
export function simulateMatch(
  home: Omit<MatchSide, 'tactics'>,
  away: Omit<MatchSide, 'tactics'>,
  tacticsHome: Tactics,
  tacticsAway: Tactics,
  rng: Rng,
): MatchState {
  const seed = rng.int(0, 0xffffffff)
  const state = createMatch({ ...home, tactics: tacticsHome }, { ...away, tactics: tacticsAway }, seed)
  return runToEnd(state)
}

/** Hilfsfunktion: Positionsgruppe eines Snapshots */
export function snapshotGroup(p: PlayerSnapshot) {
  return positionGroup(p.position)
}

/** Durchschnittliche Gewichtssumme je Mannschaftsteil über alle Formationen */
const PROFILE_REF = (() => {
  const all = Object.values(FORMATIONS)
  const sum = (k: 'att' | 'mid' | 'def') =>
    all.reduce((s, slots) => s + slots.reduce((t, sl) => t + WEIGHTS[sl.pos][k], 0), 0) / all.length
  return { att: sum('att'), mid: sum('mid'), def: sum('def') }
})()

/**
 * Stärkeprofil einer Aufstellung für die Taktik-Ansicht: ohne Heimvorteil und
 * Tagesform, je Mannschaftsteil auf die Skala der Spielerstärke gebracht.
 */
export function profileOf(side: MatchSide): Ratings {
  const st = createMatch(side, side, 1)
  st.away.dayForm = 1
  const r = sideRatings(st, 'away')
  return {
    att: (r.att * NORM.att) / PROFILE_REF.att,
    mid: (r.mid * NORM.mid) / PROFILE_REF.mid,
    def: (r.def * NORM.def) / PROFILE_REF.def,
    gk: r.gk,
  }
}

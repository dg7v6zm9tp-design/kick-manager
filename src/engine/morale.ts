// Moral und Zufriedenheit der eigenen Spieler (0–100, fehlt = 60).
// Spielzeit gemessen an der Rolle im Kader, Ergebnisse, Noten,
// Pressekonferenzen und Vertragsgespräche verändern sie. Sehr unzufriedene
// Spieler bitten um ihre Freigabe.
import type { GameState, Player } from '../types'
import { formationSlots } from './formations'
import { autoLineup, isAvailable, positionGroup } from './lineup'
import { newsItem, playerName, squadOf, teamById } from './query'

export const MORALE_DEFAULT = 60
/** Darunter bittet ein Spieler um seine Freigabe */
export const WANTS_OUT = 25
/** Ab hier zieht er die Bitte zurück */
export const SETTLED = 40
/** Startwert für Neuzugänge */
export const NEW_SIGNING = 65
/** Anteil, um den die Moral nach jedem Spieltag zur Mitte pendelt */
const DRIFT = 0.05

export type SquadRole = 'stamm' | 'rotation' | 'reserve'

export const SQUAD_ROLE_LABEL: Record<SquadRole, string> = {
  stamm: 'Stammspieler',
  rotation: 'Rotation',
  reserve: 'Ergänzung',
}

export function moraleOf(p: Pick<Player, 'morale'>): number {
  return p.morale ?? MORALE_DEFAULT
}

export function clampMorale(m: number): number {
  return Math.max(0, Math.min(100, Math.round(m * 10) / 10))
}

export type MoraleTone = 'win' | 'draw' | 'loss' | 'mut'

export function moraleLevel(m: number): { label: string; tone: MoraleTone } {
  if (m >= 75) return { label: 'sehr zufrieden', tone: 'win' }
  if (m >= 55) return { label: 'zufrieden', tone: 'mut' }
  if (m >= 35) return { label: 'unzufrieden', tone: 'draw' }
  return { label: 'frustriert', tone: 'loss' }
}

/**
 * Rolle im Kader: Stammspieler ist, wer in der Ideal-Elf der Formation steht
 * (alle gesund und in Normalform). Danach folgt innerhalb des Mannschaftsteils
 * die Rotation bis zum 1,6-Fachen der Plätze, der Rest ist Ergänzung.
 */
export function squadRoles(state: Pick<GameState, 'players' | 'teams'>, teamId: string): Record<string, SquadRole> {
  const team = teamById(state, teamId)
  const formation = formationSlots(team.tactics.formation)
  const squad = squadOf(state, teamId)
  const healthy = squad.map((p) => ({ ...p, injuredMatches: 0, suspendedMatches: 0, form: 5.5, fitness: undefined, morale: undefined }))
  const starters = new Set(autoLineup(healthy, team.tactics.formation).filter((id): id is string => id !== null))
  const slots = new Map<string, number>()
  for (const s of formation) {
    const g = positionGroup(s.pos)
    slots.set(g, (slots.get(g) ?? 0) + 1)
  }
  const out: Record<string, SquadRole> = {}
  const byGroup = new Map<string, Player[]>()
  for (const p of squad) {
    if (starters.has(p.id)) {
      out[p.id] = 'stamm'
      continue
    }
    const g = positionGroup(p.position)
    byGroup.set(g, [...(byGroup.get(g) ?? []), p])
  }
  for (const [g, players] of byGroup) {
    const n = slots.get(g) ?? 0
    const spare = Math.max(1, Math.ceil(n * 1.6) - n)
    players
      .sort((a, b) => b.strength - a.strength || a.age - b.age)
      .forEach((p, i) => {
        out[p.id] = i < spare ? 'rotation' : 'reserve'
      })
  }
  return out
}

/** Moralwirkung der Spielzeit: [≥ 60 Minuten, Kurzeinsatz, kein Einsatz] */
const PLAYTIME: Record<SquadRole, [number, number, number]> = {
  stamm: [1, -2, -5],
  rotation: [3, 1, -2],
  reserve: [4, 2, -0.5],
}

export interface MoraleMatch {
  /** Einsatzminuten der eigenen Spieler */
  minutes: Record<string, number>
  /** Noten der eigenen Spieler */
  grades: Record<string, number>
  outcome: 'S' | 'U' | 'N'
}

/** Ändert die Moral eines eigenen Spielers und prüft die Wechselbitte */
export function changeMorale(state: GameState, p: Player, delta: number): void {
  if (p.teamId !== state.userTeamId) return
  p.morale = clampMorale(moraleOf(p) + delta)
  checkWish(state, p)
}

function checkWish(state: GameState, p: Player): void {
  const m = moraleOf(p)
  if (!p.wantsOut && m < WANTS_OUT) {
    p.wantsOut = true
    state.news.push(newsItem(state, `${playerName(p)} ist frustriert und bittet um seine Freigabe.`, 'transfer'))
  } else if (p.wantsOut && m >= SETTLED) {
    delete p.wantsOut
    state.news.push(newsItem(state, `${playerName(p)} hat sich wieder beruhigt und will bleiben.`, 'info'))
  }
}

/** Moral der eigenen Spieler nach einem Ligaspiel (verändert state) */
export function applyMatchMorale(state: GameState, match: MoraleMatch): void {
  clearForeign(state)
  const roles = squadRoles(state, state.userTeamId)
  const result = match.outcome === 'S' ? 2 : match.outcome === 'N' ? -2 : 0
  for (const p of squadOf(state, state.userTeamId)) {
    const role = roles[p.id] ?? 'reserve'
    const min = match.minutes[p.id] ?? 0
    const [full, short, none] = PLAYTIME[role]
    let delta = min >= 60 ? full : min > 0 ? short : isAvailable(p) ? none : 0
    // Junge Ergänzungsspieler sind geduldiger
    if (min === 0 && delta < 0 && p.age <= 20) delta /= 2
    delta += result
    const g = match.grades[p.id]
    if (g !== undefined) delta += g <= 2 ? 2 : g >= 5 ? -1 : 0
    const m = moraleOf(p) + delta
    p.morale = clampMorale(m + (MORALE_DEFAULT - m) * DRIFT)
    checkWish(state, p)
  }
}

/** Ändert die Moral aller eigenen Spieler */
export function teamMoraleChange(state: GameState, delta: number): void {
  for (const p of squadOf(state, state.userTeamId)) changeMorale(state, p, delta)
}

/** Durchschnittliche Moral eines Kaders */
export function teamMorale(state: Pick<GameState, 'players'>, teamId: string): number {
  const squad = squadOf(state, teamId)
  if (squad.length === 0) return MORALE_DEFAULT
  return squad.reduce((s, p) => s + moraleOf(p), 0) / squad.length
}

/** Pausen glätten die Stimmung: Moral rückt um share zur Mitte */
export function settleMorale(state: GameState, share: number): void {
  clearForeign(state)
  for (const p of squadOf(state, state.userTeamId)) {
    if (p.morale === undefined) continue
    p.morale = clampMorale(p.morale + (MORALE_DEFAULT - p.morale) * share)
    checkWish(state, p)
  }
}

/** Spieler fremder Vereine haben keine Moral (z. B. nach einem Jobwechsel) */
export function clearForeign(state: GameState): void {
  for (const p of Object.values(state.players)) {
    if (p.teamId === state.userTeamId) continue
    if (p.morale !== undefined) delete p.morale
    if (p.wantsOut) delete p.wantsOut
  }
}

/** Eigene Spieler, die um ihre Freigabe bitten */
export function unhappyPlayers(state: Pick<GameState, 'players' | 'userTeamId'>): Player[] {
  return squadOf(state, state.userTeamId)
    .filter((p) => p.wantsOut || moraleOf(p) < SETTLED)
    .sort((a, b) => moraleOf(a) - moraleOf(b))
}

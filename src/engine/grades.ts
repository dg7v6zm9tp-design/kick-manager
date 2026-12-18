// Noten wie im kicker: Jeder Spieler mit mindestens 30 Minuten Einsatzzeit
// bekommt nach dem Spiel eine Note von 1 (sehr gut) bis 6 (ungenügend) in
// halben Schritten. Grundlage sind Ergebnis, Tore, Vorlagen, Abschlüsse,
// Paraden, Gegentore, Karten, Stärke und etwas Zufall.
import type { PlayerSeasonStats, Position, Side } from '../types'
import { formFactor } from './lineup'
import type { MatchState } from './match'
import { createRng } from './rng'

/** Mindesteinsatzzeit für eine Note */
export const MIN_GRADE_MINUTES = 30
/** Durchschnittsnote */
export const AVERAGE_GRADE = 3.5

/** Gegentore je Position (während der Spieler auf dem Feld stand) */
const CONCEDED: Record<Position, number> = { TW: 0.4, IV: 0.25, AV: 0.2, ZM: 0.1, OM: 0, FL: 0, ST: 0 }
/** Bonus für ein Spiel ohne Gegentor (mindestens 60 Minuten) */
const CLEAN_SHEET: Record<Position, number> = { TW: 0.75, IV: 0.5, AV: 0.4, ZM: 0.2, OM: 0, FL: 0, ST: 0 }

/** Minuten auf dem Platz je Spieler */
export function minutesPlayed(state: MatchState): Record<string, number> {
  const out: Record<string, number> = {}
  for (const which of ['home', 'away'] as Side[]) {
    for (const [id, [a, b]] of Object.entries(windows(state, which))) out[id] = Math.max(0, b - a)
  }
  return out
}

/** Auf halbe Noten runden, 1 bis 6 */
export function roundGrade(g: number): number {
  return Math.max(1, Math.min(6, Math.round(g * 2) / 2))
}

/**
 * Noten aller Spieler eines beendeten Spiels (Spieler-ID → Note).
 * Deterministisch: Der Zufall hängt nur vom Spielverlauf ab.
 */
export function matchGrades(state: MatchState): Record<string, number> {
  const rng = createRng((state.rngState ^ 0x6a09e667) >>> 0)
  const minutes = minutesPlayed(state)
  const grades: Record<string, number> = {}
  for (const which of ['home', 'away'] as Side[]) {
    const side = state[which]
    const i = which === 'home' ? 0 : 1
    const own = state.score[i]
    const conc = state.score[1 - i]
    const pens = state.shootout?.score
    const result = own > conc ? 1 : own < conc ? -1 : pens ? (pens[i] > pens[1 - i] ? 0.5 : -0.5) : 0
    const ids = side.played.filter((id) => (minutes[id] ?? 0) >= MIN_GRADE_MINUTES && state.roster[id])
    if (ids.length === 0) continue
    const eff = (id: string) => state.roster[id].strength * formFactor(state.roster[id].form)
    const avg = ids.reduce((s, id) => s + eff(id), 0) / ids.length
    // Zeitfenster jedes Spielers für Gegentore
    const window = windows(state, which)
    for (const id of ids) {
      const p = state.roster[id]
      let g = AVERAGE_GRADE - result * 0.35
      // deutliche Ergebnisse färben ab
      g -= Math.sign(own - conc) * Math.min(2, Math.max(0, Math.abs(own - conc) - 1)) * 0.15
      let goals = 0
      let concededOnPitch = 0
      for (const e of state.events) {
        if (e.type === 'goal') {
          if (e.side === which && e.playerId === id) g -= goals++ === 0 ? 0.9 : 0.7
          if (e.side === which && e.assistId === id) g -= 0.45
          const [a, b] = window[id] ?? [0, state.minute]
          if (e.side !== which && e.minute > a && e.minute <= b) concededOnPitch++
        } else if (e.side === which && e.playerId === id) {
          // verschossener Elfmeter wiegt schwer
          if (e.setPiece === 'penalty' && (e.type === 'save' || e.type === 'post' || e.type === 'miss')) g += 0.5
          else if (e.type === 'save' || e.type === 'post') g -= 0.1
          else if (e.type === 'miss') g += 0.05
          else if (e.type === 'yellow') g += 0.25
          else if (e.type === 'secondYellow' || e.type === 'red') g += 1.5
        } else if (e.side !== which && e.type === 'save' && e.assistId === id) {
          // Parade des eigenen Torwarts, gehaltener Elfmeter zählt viel
          g -= e.setPiece === 'penalty' ? 0.8 : 0.2
        }
      }
      g += CONCEDED[p.position] * concededOnPitch
      if (concededOnPitch === 0 && (minutes[id] ?? 0) >= 60) g -= CLEAN_SHEET[p.position]
      if ((p.position === 'ST' || p.position === 'FL' || p.position === 'OM') && goals === 0 && !state.events.some((e) => e.type === 'goal' && e.side === which && e.assistId === id)) {
        g += 0.25
      }
      // Bessere Spieler spielen meist besser
      g -= ((eff(id) - avg) / Math.max(1, avg)) * 2
      if ((side.condition[id] ?? 100) < 40) g += 0.25
      g += rng.normal(0, 0.35)
      grades[id] = roundGrade(g)
    }
  }
  return grades
}

/** Zeitfenster (von, bis] jedes Spielers einer Seite */
export function windows(state: MatchState, which: Side): Record<string, [number, number]> {
  const side = state[which]
  const out: Record<string, [number, number]> = {}
  for (const id of side.played) out[id] = [0, state.minute]
  for (const e of state.events) {
    if (e.side !== which) continue
    if (e.type === 'sub' && e.inId) {
      out[e.inId] = [e.minute, out[e.inId]?.[1] ?? state.minute]
      if (e.playerId && out[e.playerId]) out[e.playerId][1] = Math.min(out[e.playerId][1], e.minute)
    } else if ((e.type === 'red' || e.type === 'secondYellow' || e.type === 'injury') && e.playerId && out[e.playerId]) {
      out[e.playerId][1] = Math.min(out[e.playerId][1], e.minute)
    }
  }
  return out
}

/** Note in die Saisonstatistik übernehmen (verändert stats) */
export function addGrade(stats: PlayerSeasonStats, grade: number): void {
  stats.gradeSum = (stats.gradeSum ?? 0) + grade
  stats.graded = (stats.graded ?? 0) + 1
}

/** Notenschnitt oder null ohne benotetes Spiel */
export function averageGrade(stats: Pick<PlayerSeasonStats, 'gradeSum' | 'graded'>): number | null {
  return stats.graded ? (stats.gradeSum ?? 0) / stats.graded : null
}

/** "2,5" bzw. mit zwei Stellen "2,85" */
export function formatGrade(g: number, digits = 1): string {
  return g.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Farbe einer Note */
export function gradeTone(g: number): 'win' | 'draw' | 'loss' | 'mut' {
  if (g <= 2.5) return 'win'
  if (g <= 3.5) return 'mut'
  if (g <= 4.5) return 'draw'
  return 'loss'
}

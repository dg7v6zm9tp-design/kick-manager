// Trainerstab: Co-Trainer, Torwarttrainer, Physiotherapeut, Chefscout und
// Jugendtrainer in drei Stufen. Ohne Mitarbeiter gilt der Grundwert; jede Stufe kostet
// Gehalt (Anteil an der Wirtschaftskraft, je Ligaspieltag abgebucht) und bringt Vorteile.
// Vereinslegenden (src/engine/legends.ts) arbeiten günstiger.
import type { GameState, Player, StaffRole } from '../types'
import { shiftFans } from './fans'
import { book } from './finance'
import { coachIdentity, fullName } from './origin'
import { playerName, squadOf, teamById, userLeague } from './query'
import { createRng, type Rng } from './rng'
import type { TransferResult } from './transfers'
import { playerValue, roundMoney } from './value'

/** Jahresgehalt je Stufe als Anteil an der Wirtschaftskraft */
export const STAFF_RATES = [0, 0.012, 0.028, 0.05]
export const STAFF_LEVELS = ['Keiner', 'Solide', 'Erfahren', 'Spitzenkraft']
/** Stimmungsverlust der Fans, wenn eine Vereinslegende gehen muss */
export const LEGEND_FIRE_MOOD = 3
/** Mindestens dieser Anteil des Jahresgehalts muss beim Einstellen auf dem Konto sein */
const HIRE_RESERVE = 0.25

export interface StaffDef {
  role: StaffRole
  label: string
  text: string
  /** Wirkung je Stufe 1–3 */
  effects: [string, string, string]
}

export const STAFF: Record<StaffRole, StaffDef> = {
  co: {
    role: 'co',
    label: 'Co-Trainer',
    text: 'Bereitet Spiele vor und leitet Einheiten.',
    effects: [
      'Mannschaft +0,6 % stärker, Training wirkt 25 % stärker',
      'Mannschaft +1,2 % stärker, Training wirkt 50 % stärker',
      'Mannschaft +1,8 % stärker, Training wirkt 75 % stärker',
    ],
  },
  torwart: {
    role: 'torwart',
    label: 'Torwarttrainer',
    text: 'Arbeitet täglich mit den Torhütern.',
    effects: ['Torhüter +2,5 % stärker, entwickeln sich schneller', 'Torhüter +5 % stärker, entwickeln sich schneller', 'Torhüter +7,5 % stärker, entwickeln sich schneller'],
  },
  physio: {
    role: 'physio',
    label: 'Physiotherapeut',
    text: 'Behandelt Verletzungen und steuert die Belastung.',
    effects: [
      '10 % weniger Verletzungen, 15 % kürzere Ausfälle, schnellere Erholung',
      '20 % weniger Verletzungen, 30 % kürzere Ausfälle, schnellere Erholung',
      '30 % weniger Verletzungen, 45 % kürzere Ausfälle, schnellere Erholung',
    ],
  },
  scout: {
    role: 'scout',
    label: 'Chefscout',
    text: 'Leitet die Spielerbeobachtung.',
    effects: [
      'Ein Scout mehr gleichzeitig, engere Potenzial-Schätzung',
      'Zwei Scouts mehr, Berichte nach einem Spieltag, engere Schätzung',
      'Drei Scouts mehr, Berichte nach einem Spieltag, sehr enge Schätzung',
    ],
  },
  jugend: {
    role: 'jugend',
    label: 'Jugendtrainer',
    text: 'Leitet das Training der Jugendakademie.',
    effects: [
      'Talente legen je Saison im Schnitt 0,25 Stärke mehr zu, Jugendteams +1',
      'Talente legen je Saison im Schnitt 0,5 Stärke mehr zu, Jugendteams +2',
      'Talente legen je Saison im Schnitt 0,75 Stärke mehr zu, Jugendteams +3',
    ],
  },
}

/** Gehaltsanteil je Rolle (der Jugendtrainer kostet weniger) */
export const ROLE_PAY: Record<StaffRole, number> = { co: 1, torwart: 1, physio: 1, scout: 1, jugend: 0.6 }
/** Vereinslegenden arbeiten für weniger Gehalt */
export const LEGEND_DISCOUNT = 0.25

export const STAFF_ROLES = Object.keys(STAFF) as StaffRole[]

/** Stufe eines Mitarbeiters (0 = keiner, ohne Verein immer 0) */
export function staffLevel(state: Pick<GameState, 'staff' | 'gameOver'>, role: StaffRole): number {
  if (state.gameOver) return 0
  return state.staff?.[role]?.level ?? 0
}

/** Jahresgehalt eines Mitarbeiters dieser Stufe (Vereinslegende: mit Nachlass) */
export function staffSalary(state: Pick<GameState, 'teams' | 'userTeamId'>, level: number, role: StaffRole = 'co', legend = false): number {
  if (level <= 0) return 0
  return roundMoney(teamById(state, state.userTeamId).economy * STAFF_RATES[level] * ROLE_PAY[role] * (legend ? 1 - LEGEND_DISCOUNT : 1))
}

/** Jahresgehalt des aktuellen Mitarbeiters einer Rolle */
export function memberSalary(state: GameState, role: StaffRole): number {
  return staffSalary(state, staffLevel(state, role), role, !!state.staff?.[role]?.legendId)
}

/** Jahresgehalt des ganzen Trainerstabs */
export function staffPayroll(state: GameState): number {
  return STAFF_ROLES.reduce((sum, r) => sum + memberSalary(state, r), 0)
}

// --- Wirkungen -----------------------------------------------------------

/** Stärkefaktor der Mannschaft durch den Co-Trainer */
export function coCohesion(level: number): number {
  return 1 + 0.006 * level
}

/** Verstärkung der Trainingswirkung (Form, Talentförderung) durch den Co-Trainer */
export function coTraining(level: number): number {
  return 1 + 0.25 * level
}

/** Stärkefaktor der Torhüter durch den Torwarttrainer */
export function keeperBoost(level: number): number {
  return 1 + 0.025 * level
}

/** Chance je Spieltag auf +1 Stärke für eigene Torhüter unter ihrem Potenzial */
export function keeperGrowth(level: number): number {
  return 0.025 * level
}

/** Faktor auf das Verletzungsrisiko durch den Physiotherapeuten */
export function physioInjury(level: number): number {
  return 1 - 0.1 * level
}

/** Ausfalldauer einer neuen Verletzung mit Physiotherapeut */
export function physioDuration(games: number, level: number): number {
  if (level <= 0) return games
  return Math.max(1, Math.round(games * (1 - 0.15 * level)))
}

/** Faktor auf die Erholung zwischen den Spielen */
export function physioRecovery(level: number): number {
  return 1 + 0.08 * level
}

/** Gleichzeitige Scout-Aufträge */
export function scoutSlots(base: number, level: number): number {
  return base + level
}

/** Spieltage bis zum Scout-Bericht */
export function scoutDuration(base: number, level: number): number {
  return level >= 2 ? Math.max(1, base - 1) : base
}

/** Jugendtrainer: Chance je Saison auf +1 Stärke für jedes Talent */
export function youthCoachGrowth(level: number): number {
  return 0.25 * level
}

/** Jugendtrainer: Bonus auf die Stärke der eigenen Jugendteams */
export function youthCoachBonus(level: number): number {
  return level
}

/** Halbe Breite der Potenzial-Schätzung */
export function estimateHalfWidth(base: number, level: number): number {
  return Math.max(2, base - 2 * level)
}

// --- Aktionen --------------------------------------------------------------

function staffName(rng: Rng): string {
  return fullName(coachIdentity(rng))
}

/** Warum diese Stufe gerade nicht möglich ist (oder null) */
export function staffBlocker(state: GameState, role: StaffRole, level: number): string | null {
  if (state.gameOver) return 'Ohne Verein gibt es keinen Trainerstab.'
  if (level < 0 || level >= STAFF_RATES.length) return 'Unbekannte Stufe.'
  if (level === staffLevel(state, role)) return 'Diese Stufe ist schon besetzt.'
  if (level === 0) return null
  const need = roundMoney(staffSalary(state, level, role) * HIRE_RESERVE)
  if (teamById(state, state.userTeamId).balance < need) return `Dafür fehlt das Geld (mindestens ${need.toLocaleString('de-DE')} € auf dem Konto).`
  return null
}

/** Stellt einen Mitarbeiter ein, wechselt die Stufe (neue Person) oder entlässt ihn (Stufe 0) */
export function setStaff(prev: GameState, role: StaffRole, level: number): TransferResult {
  const blocker = staffBlocker(prev, role, level)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const def = STAFF[role]
  const old = state.staff[role]
  // Eine Vereinslegende vor die Tür zu setzen, nehmen die Fans übel
  if (old?.legendId) shiftFans(state, -LEGEND_FIRE_MOOD, `Vereinslegende ${old.name} muss gehen`)
  if (level === 0) {
    delete state.staff[role]
    return { state, outcome: 'angenommen', message: `${def.label} ${old?.name ?? ''} verlässt den Verein.`.replace('  ', ' ') }
  }
  const rng = createRng(state.rngState)
  const name = staffName(rng)
  state.rngState = rng.getState()
  state.staff[role] = { name, level }
  const pay = staffSalary(state, level, role).toLocaleString('de-DE')
  return { state, outcome: 'angenommen', message: `${name} ist neuer ${def.label} (${STAFF_LEVELS[level]}, ${pay} € pro Saison).` }
}

/** Gehälter des Trainerstabs für einen Ligaspieltag (verändert state) */
export function payStaff(state: GameState): void {
  const total = staffPayroll(state)
  if (total <= 0) return
  const rounds = Math.max(1, userLeague(state).matchdays.length)
  book(state, state.userTeamId, -roundMoney(total / rounds), 'personal', 'Gehälter Trainerstab')
}

/** Torwarttrainer: eigene Torhüter entwickeln sich während der Saison (verändert state) */
export function keeperTraining(state: GameState, rng: Rng): Player[] {
  const chance = keeperGrowth(staffLevel(state, 'torwart'))
  if (chance <= 0) return []
  const improved: Player[] = []
  for (const p of squadOf(state, state.userTeamId)) {
    if (p.position !== 'TW' || p.strength >= p.potential || p.age > 33) continue
    if (rng.chance(chance)) {
      p.strength++
      p.marketValue = playerValue(p)
      improved.push(p)
    }
  }
  return improved
}

/** Meldung zum Torwarttraining */
export function keeperNews(improved: Player[]): string | null {
  if (improved.length === 0) return null
  return `Torwarttraining: ${improved.map((p) => `${playerName(p)} (jetzt Stärke ${p.strength})`).join(' und ')} ${improved.length === 1 ? 'hat' : 'haben'} sich verbessert.`
}

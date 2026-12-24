// Vereinslegenden kehren zurück: Ehemalige Spieler des eigenen Vereins können
// als Co-Trainer, Chefscout, Jugendtrainer oder (frühere Torhüter)
// Torwarttrainer in den Trainerstab kommen. Sie arbeiten für weniger Gehalt,
// und die Fans freuen sich. Ehemalige sind
//  - echte Legenden aus dem Vereinsmuseum, die ihre Karriere beendet haben,
//  - einige erfundene Vereinsikonen aus der Zeit vor Spielbeginn (je Verein fest).
import type { GameState, Legend, Position, StaffRole } from '../types'
import { unlockAchievements } from './achievements'
import { shiftFans } from './fans'
import { coachIdentity, fullName } from './origin'
import { newsItem, teamById } from './query'
import { createRng } from './rng'
import { STAFF, STAFF_LEVELS, staffSalary, LEGEND_DISCOUNT } from './staff'
import type { TransferResult } from './transfers'
import { formatMoney, roundMoney } from './value'
import { addMilestone } from './milestones'

/** so viele Einsätze braucht ein Ehemaliger, um als Legende zurückzukommen */
export const LEGEND_MIN_APPS = 40
/** ältere Ehemalige stehen nicht mehr zur Verfügung */
export const LEGEND_MAX_AGE = 70
/** Stimmungsplus bei der Rückkehr */
export const LEGEND_FAN_BOOST = 4
/** erfundene Vereinsikonen je Verein */
export const HISTORIC_COUNT = 3

export interface Alumnus extends Pick<Legend, 'id' | 'firstName' | 'lastName' | 'position' | 'apps' | 'goals' | 'from' | 'to' | 'nation' | 'origin'> {
  /** Alter in der laufenden Saison */
  age: number
  /** aus der Zeit vor Spielbeginn */
  historic: boolean
}

const POSITIONS: [Position, number, number][] = [
  // Position, Gewicht, Tore je Einsatz
  ['TW', 2, 0],
  ['IV', 3, 0.04],
  ['AV', 2, 0.05],
  ['ZM', 3, 0.1],
  ['OM', 2, 0.2],
  ['FL', 2, 0.18],
  ['ST', 3, 0.38],
]

/** Erfundene Vereinsikonen, fest je Spielstand und Verein */
export function historicAlumni(state: Pick<GameState, 'seed' | 'season'>, teamId: string): Alumnus[] {
  const rng = createRng(`legenden:${state.seed}:${teamId}`)
  const out: Alumnus[] = []
  for (let i = 0; i < HISTORIC_COUNT; i++) {
    const id = coachIdentity(rng)
    const [position, , rate] = rng.weighted(POSITIONS, ([, w]) => w)
    const startAge = rng.int(36, 62)
    const to = 1 - rng.int(1, Math.max(1, startAge - 35))
    const from = to - rng.int(6, 13)
    const apps = rng.int(110, 390)
    out.push({
      id: `ikone-${teamId}-${i}`,
      firstName: id.firstName,
      lastName: id.lastName,
      nation: id.nation,
      ...(id.origin ? { origin: id.origin } : {}),
      position,
      apps,
      goals: Math.round(apps * rate * (0.6 + rng.random() * 0.8)),
      from,
      to,
      age: startAge + state.season.number - 1,
      historic: true,
    })
  }
  return out
}

/** Ehemalige des Vereins, die zurückkommen könnten (meiste Einsätze zuerst) */
export function alumniOf(state: GameState, teamId = state.userTeamId): Alumnus[] {
  const team = state.teams.find((t) => t.id === teamId)
  if (!team || team.youthOf || team.country) return []
  const retired: Alumnus[] = (state.legends?.[teamId] ?? [])
    .filter((l) => !state.players[l.id] && l.apps >= LEGEND_MIN_APPS)
    .map((l) => ({ ...l, age: l.age + Math.max(0, state.season.number - l.to), historic: false }))
  return [...retired, ...historicAlumni(state, teamId)].filter((a) => a.age <= LEGEND_MAX_AGE).sort((a, b) => b.apps - a.apps)
}

/** Stufe, die eine Legende mitbringt: nach Einsätzen und Toren */
export function legendLevel(a: Pick<Alumnus, 'apps' | 'goals'>): 1 | 2 | 3 {
  if (a.apps >= 250 || (a.apps >= 180 && a.goals >= 60)) return 3
  if (a.apps >= 120) return 2
  return 1
}

/** Aufgaben, die eine Legende übernehmen kann */
export function legendRoles(a: Pick<Alumnus, 'position'>): StaffRole[] {
  return a.position === 'TW' ? ['co', 'torwart', 'scout', 'jugend'] : ['co', 'scout', 'jugend']
}

/** Rolle, in der die Legende schon arbeitet (oder null) */
export function legendOnStaff(state: Pick<GameState, 'staff'>, id: string): StaffRole | null {
  for (const [role, m] of Object.entries(state.staff ?? {})) if (m?.legendId === id) return role as StaffRole
  return null
}

export function legendSalary(state: GameState, a: Alumnus, role: StaffRole): number {
  return staffSalary(state, legendLevel(a), role, true)
}

export function hireLegendBlocker(state: GameState, a: Alumnus | undefined, role: StaffRole): string | null {
  if (state.gameOver) return 'Ohne Verein gibt es keinen Trainerstab.'
  if (!a) return 'Diesen Ehemaligen gibt es nicht.'
  if (!legendRoles(a).includes(role)) return `${a.lastName} war kein Torhüter.`
  const busy = legendOnStaff(state, a.id)
  if (busy) return busy === role ? `${a.lastName} hat diese Aufgabe schon.` : `${a.lastName} arbeitet schon als ${STAFF[busy].label}.`
  const need = roundMoney(legendSalary(state, a, role) * 0.25)
  if (teamById(state, state.userTeamId).balance < need) return `Dafür fehlt das Geld (mindestens ${formatMoney(need)} auf dem Konto).`
  return null
}

/** Legende in den Trainerstab holen; der bisherige Mitarbeiter der Rolle geht */
export function hireLegend(prev: GameState, id: string, role: StaffRole): TransferResult {
  const a = alumniOf(prev).find((x) => x.id === id)
  const blocker = hireLegendBlocker(prev, a, role)
  if (blocker || !a) return { state: prev, outcome: 'fehler', message: blocker ?? 'Unbekannt.' }
  const state = structuredClone(prev)
  const old = state.staff[role]
  const level = legendLevel(a)
  const name = fullName(a)
  if (old?.legendId) shiftFans(state, -2, `Vereinslegende ${old.name} macht Platz`)
  state.staff[role] = { name, level, legendId: a.id }
  shiftFans(state, LEGEND_FAN_BOOST, `Vereinslegende ${name} kehrt zurück`)
  state.stats.legendHires = (state.stats.legendHires ?? 0) + 1
  const team = teamById(state, state.userTeamId)
  const text = `Rückkehr einer Legende: ${name} (${a.apps} Spiele, ${a.goals} Tore für ${team.shortName}) wird ${STAFF[role].label} (${STAFF_LEVELS[level]}, ${formatMoney(
    legendSalary(state, a, role),
  )} pro Saison, ${Math.round(LEGEND_DISCOUNT * 100)} % unter Markt).${old ? ` ${old.name} verlässt den Verein.` : ''}`
  state.news.push(newsItem(state, text, 'info'))
  addMilestone(state, { kind: 'spieler', title: `Rückkehr der Legende ${name}`, text: `als ${STAFF[role].label}`, weight: 2 })
  unlockAchievements(state)
  return { state, outcome: 'angenommen', message: text }
}

/** Anzahl der Legenden im Trainerstab */
export function legendsOnStaff(state: Pick<GameState, 'staff' | 'gameOver'>): number {
  if (state.gameOver) return 0
  return Object.values(state.staff ?? {}).filter((m) => m?.legendId).length
}

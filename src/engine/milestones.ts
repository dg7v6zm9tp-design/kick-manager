// Meilensteine für die Vereinschronik, die sich nicht aus Saisonbilanzen ableiten
// lassen (Stadion, Anlagen, Akademie, zweite Mannschaft, Legenden). Ohne Importe
// außer Typen, damit Club, Anlagen, Jugend & Co. sie ohne Zyklus nutzen.
import type { GameState, Milestone } from '../types'

/** höchstens so viele Einträge im Spielstand */
export const MAX_MILESTONES = 400

export function addMilestone(state: GameState, m: Omit<Milestone, 'season' | 'matchday' | 'teamId'> & { teamId?: string }): void {
  const list = (state.milestones ??= [])
  list.push({ season: state.season.number, matchday: state.season.played, ...m, teamId: m.teamId ?? state.userTeamId })
  if (list.length > MAX_MILESTONES) list.splice(0, list.length - MAX_MILESTONES)
}

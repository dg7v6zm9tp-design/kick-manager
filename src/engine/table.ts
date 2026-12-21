// Tabellen aller Ligen.
import type { GameState, League, Match, Objective, TableRow } from '../types'
import { leagueOf, userLeague } from './query'

/** Saisonziel in der untersten Klasse (dort gibt es keinen Abstieg) */
export const LAST_PLACE_GOAL = 'Nicht Tabellenletzter werden'

/** Erwartete Punkte pro Spiel je Saisonziel */
export function expectedPoints(objective: Objective, size: number): number {
  const f = objective.targetPlace / size
  return f <= 0.07 ? 2.2 : f <= 0.2 ? 1.9 : f <= 0.5 ? 1.55 : f <= 0.72 ? 1.25 : 1.0
}

export function emptyRow(teamId: string): TableRow {
  return { teamId, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0, points: 0, formGuide: [] }
}

/** Sortierung: Punkte > Tordifferenz > geschossene Tore > Name */
export function compareRows(a: TableRow, b: TableRow, nameOf: (id: string) => string = (id) => id): number {
  return (
    b.points - a.points ||
    b.goalDiff - a.goalDiff ||
    b.goalsFor - a.goalsFor ||
    nameOf(a.teamId).localeCompare(nameOf(b.teamId), 'de')
  )
}

/** Tabelle einer Liga (bis einschließlich Spieltag `upTo`) */
export function leagueTable(
  state: Pick<GameState, 'teams'>,
  league: Pick<League, 'teamIds' | 'deductions'> & { matchdays: Pick<Match, 'homeId' | 'awayId' | 'result'>[][] },
  upTo = league.matchdays.length,
): TableRow[] {
  const rows = new Map(league.teamIds.map((id) => [id, emptyRow(id)]))
  for (const md of league.matchdays.slice(0, upTo)) {
    for (const m of md) {
      if (!m.result) continue
      const h = rows.get(m.homeId)
      const a = rows.get(m.awayId)
      if (!h || !a) continue
      const hg = m.result.homeGoals
      const ag = m.result.awayGoals
      h.played++
      a.played++
      h.goalsFor += hg
      h.goalsAgainst += ag
      a.goalsFor += ag
      a.goalsAgainst += hg
      if (hg > ag) {
        h.won++
        a.lost++
        h.points += 3
        h.formGuide.push('S')
        a.formGuide.push('N')
      } else if (hg < ag) {
        a.won++
        h.lost++
        a.points += 3
        h.formGuide.push('N')
        a.formGuide.push('S')
      } else {
        h.drawn++
        a.drawn++
        h.points++
        a.points++
        h.formGuide.push('U')
        a.formGuide.push('U')
      }
    }
  }
  // Punktabzüge (Lizenzauflagen, Insolvenz)
  for (const [id, pts] of Object.entries(league.deductions ?? {})) {
    const row = rows.get(id)
    if (row && pts > 0) {
      row.points -= pts
      row.deducted = pts
    }
  }
  const names = new Map(state.teams.map((t) => [t.id, t.name]))
  return [...rows.values()]
    .map((r) => ({ ...r, goalDiff: r.goalsFor - r.goalsAgainst, formGuide: r.formGuide.slice(-5) }))
    .sort((a, b) => compareRows(a, b, (id) => names.get(id) ?? id))
}

/** Tabelle der eigenen Liga */
export function computeTable(state: Pick<GameState, 'teams' | 'leagues' | 'userTeamId'>, upTo?: number): TableRow[] {
  return leagueTable(state, userLeague(state), upTo)
}

/** Tabellenplatz eines Vereins in seiner Liga (0 = spielt in keiner Liga) */
export function tablePlace(state: Pick<GameState, 'teams' | 'leagues'>, teamId: string): number {
  const league = leagueOf(state, teamId)
  if (!league) return 0
  return leagueTable(state, league).findIndex((r) => r.teamId === teamId) + 1
}

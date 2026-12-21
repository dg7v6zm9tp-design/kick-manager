// Vereinsmuseum: Titel, Aufstiege, Chronik und Vereinslegenden der Vereine,
// die der Spieler trainiert hat. Titel und Aufstiege stammen aus den
// Saisonbilanzen, Legenden aus den Karrieredaten der Spieler.
import type { GameState, Legend, Player, SeasonSummary } from '../types'
import { seasonLabel } from './game'
import { leagueById, teamById } from './query'

/** so viele Rekordspieler (nach Einsätzen) und Torschützen behält das Museum je Verein */
export const KEEP_BY_APPS = 30
export const KEEP_BY_GOALS = 15

/** Vereine mit Museum: jeder, den du trainiert hast, und der aktuelle */
export function museumClubs(state: Pick<GameState, 'history' | 'userTeamId'>): string[] {
  return [...new Set([...state.history.map((h) => h.teamId), state.userTeamId])]
}

/** Einsätze, Tore und Zeitraum für einen Verein laut Karrieredaten (ohne laufende Saison) */
export function careerAtClub(p: Pick<Player, 'career'>, teamId: string): Pick<Legend, 'apps' | 'goals' | 'from' | 'to'> | null {
  let apps = 0
  let goals = 0
  let from = Infinity
  let to = -Infinity
  for (const [n, id, a, g] of p.career ?? []) {
    if (id !== teamId || a === 0) continue
    apps += a
    goals += g
    from = Math.min(from, n)
    to = Math.max(to, n)
  }
  return apps > 0 ? { apps, goals, from, to } : null
}

const byApps = (a: Legend, b: Legend) => b.apps - a.apps || b.goals - a.goals || a.lastName.localeCompare(b.lastName, 'de')
const byGoals = (a: Legend, b: Legend) => b.goals - a.goals || a.apps - b.apps || a.lastName.localeCompare(b.lastName, 'de')

/** Die Besten nach Einsätzen und nach Toren behalten */
export function trimLegends(list: Legend[]): Legend[] {
  const keep = [...list].sort(byApps).slice(0, KEEP_BY_APPS)
  const ids = new Set(keep.map((l) => l.id))
  for (const l of list.filter((x) => x.goals > 0).sort(byGoals).slice(0, KEEP_BY_GOALS)) if (!ids.has(l.id)) keep.push(l)
  return keep
}

function legendOf(p: Player, c: Pick<Legend, 'apps' | 'goals' | 'from' | 'to'>): Legend {
  return {
    id: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    position: p.position,
    age: p.age,
    ...c,
    ...(p.nation ? { nation: p.nation } : {}),
    ...(p.origin ? { origin: p.origin } : {}),
  }
}

/**
 * Nach dem Sichern der Karrieredaten zum Saisonwechsel: Legenden aller Museumsvereine
 * fortschreiben. Wer seine Karriere beendet, bleibt mit dem letzten Stand im Museum.
 */
export function updateLegends(state: GameState): void {
  const all = (state.legends ??= {})
  for (const club of museumClubs(state)) {
    const byId = new Map((all[club] ?? []).map((l) => [l.id, l]))
    for (const p of Object.values(state.players)) {
      const c = careerAtClub(p, club)
      if (c) byId.set(p.id, legendOf(p, c))
    }
    if (byId.size > 0) all[club] = trimLegends([...byId.values()])
  }
}

export interface LegendRow extends Legend {
  /** spielt noch für den Verein */
  active: boolean
}

/** Rekordspieler und Rekordtorschützen eines Vereins, laufende Saison eingerechnet */
export function clubLegends(
  state: Pick<GameState, 'legends' | 'players' | 'season'>,
  teamId: string,
  limit = 10,
): { apps: LegendRow[]; goals: LegendRow[] } {
  const byId = new Map<string, LegendRow>((state.legends?.[teamId] ?? []).map((l) => [l.id, { ...l, active: false }]))
  for (const p of Object.values(state.players)) {
    const c = careerAtClub(p, teamId) ?? { apps: 0, goals: 0, from: Infinity, to: -Infinity }
    const here = p.teamId === teamId
    if (here && p.stats.apps > 0) {
      c.apps += p.stats.apps
      c.goals += p.stats.goals
      c.from = Math.min(c.from, state.season.number)
      c.to = state.season.number
    }
    if (c.apps > 0) byId.set(p.id, { ...legendOf(p, c), active: here })
  }
  const list = [...byId.values()]
  return {
    apps: [...list].sort(byApps).slice(0, limit),
    goals: list.filter((l) => l.goals > 0).sort(byGoals).slice(0, limit),
  }
}

export type HonourKind = 'meister' | 'pokal' | 'europa'

/** Titel eines Wettbewerbs, gesammelt über alle Saisons */
export interface Trophy {
  kind: HonourKind
  /** Wettbewerb, z. B. "Bundesliga", "DFB-Pokal" */
  name: string
  seasons: string[]
}

export interface Promotion {
  season: string
  from: string
  /** Zielliga, sobald bekannt */
  to: string | null
  place: number
}

/** Saisons eines Vereins unter dir, älteste zuerst */
export function clubSeasons(state: Pick<GameState, 'history'>, teamId: string): SeasonSummary[] {
  return state.history.filter((h) => h.teamId === teamId)
}

const won = (text: string | undefined): string | null => (text?.endsWith(': Sieger') ? text.slice(0, -': Sieger'.length) : null)

/** Titel des Vereins unter dir; Saisons mit Entlassung zählen nicht */
export function clubTrophies(state: Pick<GameState, 'history'>, teamId: string): Trophy[] {
  const out: Trophy[] = []
  const add = (kind: HonourKind, name: string, season: string) => {
    const t = out.find((x) => x.kind === kind && x.name === name)
    if (t) t.seasons.push(season)
    else out.push({ kind, name, seasons: [season] })
  }
  for (const h of clubSeasons(state, teamId)) {
    if (h.dismissed) continue
    if (h.place === 1) add('meister', h.league, h.label)
    const cup = won(h.cup)
    if (cup) add('pokal', cup, h.label)
    const euro = won(h.euro)
    if (euro) add('europa', euro, h.label)
  }
  const rank: Record<HonourKind, number> = { europa: 0, meister: 1, pokal: 2 }
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || b.seasons.length - a.seasons.length)
}

/** Aufstiege des Vereins unter dir (ohne Saisons mit Entlassung) */
export function clubPromotions(state: Pick<GameState, 'history' | 'teams' | 'leagues' | 'season'>, teamId: string): Promotion[] {
  const seasons = clubSeasons(state, teamId)
  return seasons.flatMap((h, i) => {
    if (h.move !== 'auf' || h.dismissed) return []
    const next = seasons[i + 1]
    let to: string | null = next && next.season === h.season + 1 ? next.league : null
    if (!to && state.season.number > h.season) to = leagueById(state, teamById(state, teamId).leagueId)?.name ?? null
    return [{ season: h.label, from: h.league, to, place: h.place }]
  })
}

export interface MuseumFacts {
  seasons: number
  titles: number
  promotions: number
  /** höchste Spielklasse unter dir (inklusive laufender Saison) */
  highest: { level: number; league: string } | null
}

export function museumFacts(state: Pick<GameState, 'history' | 'teams' | 'leagues' | 'season' | 'userTeamId'>, teamId: string): MuseumFacts {
  const seasons = clubSeasons(state, teamId)
  let highest: MuseumFacts['highest'] = null
  for (const h of seasons) if (!highest || h.level < highest.level) highest = { level: h.level, league: h.league }
  if (teamId === state.userTeamId) {
    const league = leagueById(state, teamById(state, teamId).leagueId)
    if (league && (!highest || league.level < highest.level)) highest = { level: league.level, league: league.name }
  }
  return {
    seasons: seasons.length,
    titles: clubTrophies(state, teamId).reduce((n, t) => n + t.seasons.length, 0),
    promotions: clubPromotions(state, teamId).length,
    highest,
  }
}

/** Zeitraum im Verein, z. B. "2025/26" oder "2025–2029" */
export function spanLabel(from: number, to: number): string {
  if (from === to) return seasonLabel(from)
  const startYear = Number(seasonLabel(from).slice(0, 4))
  const endYear = Number(seasonLabel(to).slice(0, 4)) + 1
  return `${startYear}–${endYear}`
}

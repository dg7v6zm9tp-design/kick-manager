// Trainerkarussell: Die erfundenen Trainer der anderen Vereine haben eine eigene
// Karriere. Ihr Ruf entsteht wie der eigene aus den Ergebnissen ihres Vereins
// (Titel, Auf- und Abstiege, Saisonziele), sie werden älter und gehen in Rente.
// Erfolglose Trainer werden während der Saison oder im Sommer entlassen; freie
// Stellen besetzen vereinslose Trainer oder Trainer, die aus tieferen Klassen
// abgeworben werden. Alles läuft über den Zufallsgenerator des Spielstands.
import { FIRST_NAMES, LAST_NAMES } from '../data/names'
import type { CoachMove, CoachRecord, GameState, Team, Transition } from '../types'
import { cupResultText } from './cup'
import { euroResultText } from './euro'
import { leagueById, newsItem, teamById } from './query'
import { createRng, type Rng } from './rng'
import { currentLevel, levelFactor, REP_BASE, REP_DECAY, repCeiling, reputation, repValue, seasonRep, seasonTitles } from './reputation'
import { objectiveFor, objectiveMet } from './season'
import { leagueTable } from './table'
import { levelMean, LOWEST_LEVEL, teamRating } from './world'

/** Ab diesem Alter kann ein Trainer in Rente gehen, ab 70 sicher */
export const COACH_RETIRE_FROM = 64
/** So viele vereinslose Trainer hält der Markt vor */
export const FREE_POOL = 16
/** Entlassungen während der Saison erst ab diesem Spieltag … */
export const SACK_FROM = 8
/** … und nicht mehr in den letzten Spieltagen */
export const SACK_UNTIL_LEFT = 3
/** Schonfrist nach einem Wechsel während der Saison (Spieltage) */
export const SACK_GRACE = 6
/** Chance je Spieltag, dass ein Verein in akuter Abstiegsnot den Trainer entlässt */
export const SACK_CHANCE = 0.08
/** Vereinslose Trainer verlieren an Ruf */
export const FREE_MALUS = 3

const round1 = (x: number) => Math.round(x * 10) / 10

/** Spielklasse je Verein (nur Ligen, keine Jugend) */
export function teamLevels(state: Pick<GameState, 'leagues'>): Map<string, number> {
  const out = new Map<string, number>()
  for (const l of state.leagues) if (l.kind === 'liga') for (const id of l.teamIds) out.set(id, l.level)
  return out
}

const managedByUser = (state: Pick<GameState, 'userTeamId' | 'gameOver'>, teamId: string) => !state.gameOver && teamId === state.userTeamId

// ---------------------------------------------------------------- Erzeugen

/** Neuer Trainer; die ersten Zufallszahlen bestimmen Name und Alter (fest je Verein) */
function generateCoach(id: string, rng: Rng, opts: { rating: number; level: number; teamId: string | null; star?: [number, number]; young?: boolean }): CoachRecord {
  const name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`
  const age = opts.young ? rng.int(34, 50) : rng.int(34, 67)
  const talent = (opts.rating - levelMean(opts.level)) * 0.5 + rng.normal(0, 4) + (age - 45) * 0.15
  const exp = opts.level <= 3 ? rng.random() * Math.max(0, age - 38) * 0.6 * ((4 - opts.level) / 3) : 0
  return {
    id,
    name,
    age,
    teamId: opts.teamId,
    level: opts.level,
    peak: opts.level,
    points: round1(talent + exp + (opts.star?.[0] ?? 0)),
    titles: opts.star?.[1] ?? (exp > 10 ? 1 : 0),
    since: 0,
    sinceMatchday: 0,
  }
}

/** Klassen der vereinslosen Trainer zum Start */
const POOL_LEVELS = [1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 6, 6, 7]

/** Trainer aller Vereine zum Start; die drei stärksten Bundesligisten haben Stars mit Titeln */
export function initialCoaches(state: Pick<GameState, 'leagues' | 'teams' | 'userTeamId' | 'gameOver'>): CoachRecord[] {
  const levels = teamLevels(state)
  const stars = new Map<string, [number, number]>()
  state.teams
    .filter((t) => levels.get(t.id) === 1)
    .sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id))
    .slice(0, 3)
    .forEach((t, i) => stars.set(t.id, ([[24, 3], [16, 2], [10, 1]] as [number, number][])[i]))
  const out: CoachRecord[] = []
  for (const t of state.teams) {
    const level = levels.get(t.id)
    if (level === undefined || t.youthOf || t.country || managedByUser(state, t.id)) continue
    out.push(generateCoach(`co-${t.id}`, createRng(`coach:${t.id}`), { rating: t.rating, level, teamId: t.id, star: stars.get(t.id) }))
  }
  POOL_LEVELS.forEach((level, i) => out.push(generateCoach(`co-frei-${i}`, createRng(`coach:frei:${i}`), { rating: levelMean(level), level, teamId: null })))
  return out
}

/** Trainer des Spielstands (ältere Stände: aus den Vereinen erzeugt) */
export function coachesOf(state: Pick<GameState, 'coaches' | 'leagues' | 'teams' | 'userTeamId' | 'gameOver'>): CoachRecord[] {
  return state.coaches ?? initialCoaches(state)
}

/** Trainer im Spielstand anlegen, falls noch nicht vorhanden */
export function ensureCoaches(state: GameState): CoachRecord[] {
  return (state.coaches ??= initialCoaches(state))
}

/** Trainer eines Vereins (undefined: eigener Verein oder unbesetzt) */
export function coachOf(state: Pick<GameState, 'coaches' | 'leagues' | 'teams' | 'userTeamId' | 'gameOver'>, teamId: string): CoachRecord | undefined {
  return coachesOf(state).find((c) => c.teamId === teamId)
}

// ---------------------------------------------------------------- Ruf

/** Ruf eines erfundenen Trainers: Grundruf der Klasse plus Karriere, mit Grenze der höchsten Klasse */
export function coachRep(c: CoachRecord, levels: Map<string, number>, atLevel?: number): number {
  const level = atLevel ?? (c.teamId ? (levels.get(c.teamId) ?? c.level) : c.level)
  const base = (REP_BASE[level] ?? 2) - (c.teamId || atLevel !== undefined ? 0 : FREE_MALUS)
  return repValue(base + c.points, repCeiling(Math.min(level, c.peak)))
}

// ---------------------------------------------------------------- Rangliste

export interface Coach {
  id: string
  /** '' = ohne Verein */
  teamId: string
  name: string
  /** 0 = du (Alter unbekannt) */
  age: number
  rep: number
  titles: number
  /** Veränderung durch die letzte Saisonbilanz */
  delta: number | null
  /** Spielklasse des Vereins (null = ohne Verein) */
  level: number | null
  /** der Spieler selbst */
  you?: boolean
}

export type RankingView = 'gesamt' | 'profis' | 'liga' | 'verband'

export const RANKING_VIEWS: { id: RankingView; label: string }[] = [
  { id: 'gesamt', label: 'Gesamt' },
  { id: 'profis', label: 'Profis' },
  { id: 'liga', label: 'Meine Liga' },
  { id: 'verband', label: 'Verband' },
]

/** Alle Trainer nach Ruf (vereinslose eingeschlossen), du mit deinem Ruf */
export function coachRanking(state: Pick<GameState, 'coaches' | 'leagues' | 'teams' | 'userTeamId' | 'history' | 'managerName' | 'gameOver'>): Coach[] {
  const levels = teamLevels(state)
  const out: Coach[] = []
  for (const c of coachesOf(state)) {
    if (c.teamId && (!levels.has(c.teamId) || managedByUser(state, c.teamId))) continue
    const rep = coachRep(c, levels)
    out.push({ id: c.id, teamId: c.teamId ?? '', name: c.name, age: c.age, rep, titles: c.titles, delta: c.prev === undefined ? null : rep - c.prev, level: c.teamId ? (levels.get(c.teamId) ?? null) : null })
  }
  const you = reputation(state)
  const before = state.history.length > 0 ? reputation({ ...state, history: state.history.slice(0, -1) }).value : null
  out.push({
    id: 'du',
    teamId: state.gameOver ? '' : state.userTeamId,
    name: state.managerName,
    age: 0,
    rep: you.value,
    titles: state.history.reduce((s, h) => s + seasonTitles(h), 0),
    delta: before === null ? null : you.value - before,
    level: state.gameOver ? null : currentLevel(state),
    you: true,
  })
  // bei Gleichstand: mehr Titel vorn, dann der Spieler, dann alphabetisch
  return out.sort((a, b) => b.rep - a.rep || b.titles - a.titles || (a.you ? -1 : b.you ? 1 : a.name.localeCompare(b.name)))
}

/** Ausschnitt einer Ansicht: Profis (1.–3. Liga), eigene Liga oder eigener Landesverband */
export function rankingFor(state: Pick<GameState, 'coaches' | 'leagues' | 'teams' | 'userTeamId' | 'history' | 'managerName' | 'gameOver'>, view: RankingView): Coach[] {
  const list = coachRanking(state)
  if (view === 'gesamt') return list
  const own = state.teams.find((t) => t.id === state.userTeamId)
  const keep = (c: Coach): boolean => {
    if (c.you) return true
    if (!c.teamId) return false
    if (view === 'profis') return c.level !== null && c.level <= 3
    const team = state.teams.find((t) => t.id === c.teamId)
    if (view === 'liga') return !!own && team?.leagueId === own.leagueId
    return !!own && team?.verband === own.verband
  }
  return list.filter(keep)
}

/** Ausschnitt der Rangliste: die Besten und die Plätze um dich herum */
export function rankingExcerpt(list: Coach[], top = 10, around = 2): { rank: number; coach: Coach }[] {
  const idx = list.findIndex((c) => c.you)
  const keep = new Set<number>()
  for (let i = 0; i < Math.min(top, list.length); i++) keep.add(i)
  if (idx >= 0) for (let i = Math.max(0, idx - around); i <= Math.min(list.length - 1, idx + around); i++) keep.add(i)
  return [...keep].sort((a, b) => a - b).map((i) => ({ rank: i + 1, coach: list[i] }))
}

/** Verein zu einem Ranglisteneintrag (ohne Verein: undefined) */
export function coachTeam(state: Pick<GameState, 'teams'>, c: Coach): Team | undefined {
  return c.teamId ? teamById(state, c.teamId) : undefined
}


// ---------------------------------------------------------------- Karussell

function logMove(state: GameState, move: Omit<CoachMove, 'id' | 'season' | 'matchday'>): void {
  const list = (state.coachMoves ??= [])
  // nach dem Saisonende zählt alles zur Sommerpause der nächsten Saison
  const summer = state.seasonEnded
  const season = state.season.number + (summer ? 1 : 0)
  list.push({ id: `cm${state.nextId++}`, season, matchday: summer ? 0 : state.season.played, ...move })
  const keepFrom = season - 1
  state.coachMoves = list.filter((m) => m.season >= keepFrom)
}

/** Meldung für Vereine der eigenen Liga */
function ownLeagueNews(state: GameState, teamId: string, text: string): void {
  if (state.gameOver) return
  const own = state.teams.find((t) => t.id === state.userTeamId)
  const team = state.teams.find((t) => t.id === teamId)
  if (own && team && own.leagueId === team.leagueId) state.news.push(newsItem(state, text, 'info'))
}

/** Trainer verlässt den Verein (Entlassung kostet Ruf) */
function release(state: GameState, c: CoachRecord, level: number): void {
  const teamId = c.teamId!
  c.points = round1(c.points - (2 + 3 * levelFactor(level)))
  c.teamId = null
  c.formerTeamId = teamId
  c.level = level
  c.idle = 0
  logMove(state, { coach: c.name, kind: 'entlassen', teamId })
}

function retire(state: GameState, c: CoachRecord): void {
  if (c.teamId) logMove(state, { coach: c.name, kind: 'ruhestand', teamId: c.teamId })
  state.coaches = (state.coaches ?? []).filter((x) => x !== c)
}

/**
 * Neuen Trainer für einen Verein finden: der beste passende vereinslose Trainer,
 * im Sommer auch einer, der in einer tieferen Klasse eine gute Saison hatte
 * (dessen Verein sucht dann selbst). Sonst ein neuer, junger Trainer.
 */
function hire(state: GameState, team: Team, level: number, rng: Rng, summer: boolean, levels: Map<string, number>): { coach: CoachRecord; fromId: string | null } {
  const coaches = ensureCoaches(state)
  const candidates: CoachRecord[] = []
  for (const c of coaches) {
    if (c.teamId === null) {
      // nie zurück zum Verein, der ihn gerade entlassen hat
      if (c.formerTeamId !== team.id && c.level >= level - 1 && c.level <= level + 2) candidates.push(c)
    } else if (summer && !managedByUser(state, c.teamId)) {
      const lv = levels.get(c.teamId)
      if (lv === undefined || lv <= level || lv > level + 2) continue
      const good = c.prev !== undefined && coachRep(c, levels) > c.prev
      if (good && coachRep(c, levels, level) >= (REP_BASE[level] ?? 0) && rng.chance(0.5)) candidates.push(c)
    }
  }
  const score = (c: CoachRecord) => coachRep(c, levels, level) + rng.random()
  const best = candidates.map((c) => ({ c, s: score(c) })).sort((a, b) => b.s - a.s)[0]?.c
  let chosen: CoachRecord
  let fromId: string | null = null
  if (best && coachRep(best, levels, level) >= (REP_BASE[level] ?? 0) - 6) {
    chosen = best
    fromId = best.teamId
  } else {
    chosen = generateCoach(`co-${state.nextId++}`, rng, { rating: teamRating(state, team.id), level, teamId: null, young: true })
    coaches.push(chosen)
  }
  chosen.teamId = team.id
  chosen.level = level
  chosen.peak = Math.min(chosen.peak, level)
  chosen.since = state.season.number
  chosen.sinceMatchday = state.season.played
  chosen.idle = undefined
  logMove(state, { coach: chosen.name, kind: 'neu', teamId: team.id, fromId })
  return { coach: chosen, fromId }
}

/** Verein in Abstiegsnot, obwohl mehr erwartet wurde? */
function inCrisis(place: number, expected: number, size: number): boolean {
  return place > size * 0.75 && place - expected >= Math.max(3, Math.round(size * 0.25))
}

/** Nach jedem Ligaspieltag: Vereine in akuter Not entlassen ihren Trainer */
export function coachesMatchday(state: GameState, rng: Rng): void {
  const coaches = ensureCoaches(state)
  const levels = teamLevels(state)
  const sackedThisSeason = new Set((state.coachMoves ?? []).filter((m) => m.season === state.season.number && m.kind === 'entlassen').map((m) => m.teamId))
  for (const l of state.leagues) {
    if (l.kind !== 'liga' || l.played < SACK_FROM || l.played > l.matchdays.length - SACK_UNTIL_LEFT) continue
    const table = leagueTable(state, l)
    const size = table.length
    const byRating = [...l.teamIds].sort((a, b) => teamRating(state, b) - teamRating(state, a))
    table.forEach((row, i) => {
      if (managedByUser(state, row.teamId) || sackedThisSeason.has(row.teamId)) return
      const c = coaches.find((x) => x.teamId === row.teamId)
      if (!c) return
      if (c.since === state.season.number && state.season.played - c.sinceMatchday < SACK_GRACE) return
      if (!inCrisis(i + 1, byRating.indexOf(row.teamId) + 1, size) || !rng.chance(SACK_CHANCE)) return
      const team = teamById(state, row.teamId)
      release(state, c, l.level)
      const next = hire(state, team, l.level, rng, false, levels).coach
      ownLeagueNews(state, team.id, `Trainerwechsel bei ${team.name}: ${c.name} muss nach dem ${l.played}. Spieltag gehen (Platz ${i + 1}), ${next.name} übernimmt.`)
    })
  }
}

/** Dein alter Verein nach einer Entlassung während der Saison: sofort ein neuer Trainer */
export function replaceUser(state: GameState, teamId: string, rng: Rng): void {
  const levels = teamLevels(state)
  const level = levels.get(teamId)
  if (level === undefined || coachesOf(state).some((c) => c.teamId === teamId)) return
  hire(state, teamById(state, teamId), level, rng, false, levels)
}

/**
 * Saisonende: Ruf aus den Ergebnissen fortschreiben (wie beim eigenen Ruf),
 * Titel zählen, Entlassungen im Sommer und Ruhestand.
 */
export function coachesSeasonEnd(state: GameState, transition: Transition, rng: Rng): void {
  const coaches = ensureCoaches(state)
  const levels = teamLevels(state)
  const info = new Map<string, { level: number; place: number; size: number; expected: number; league: string; met: boolean; move: 'auf' | 'ab' | null }>()
  for (const l of state.leagues) {
    if (l.kind !== 'liga') continue
    const table = leagueTable(state, l)
    const byRating = [...l.teamIds].sort((a, b) => teamRating(state, b) - teamRating(state, a))
    table.forEach((row, i) => {
      const to = transition.moves[row.teamId]
      const toLevel = to ? leagueById(state, to)?.level : undefined
      const move = to === undefined ? null : toLevel !== undefined && toLevel < l.level ? 'auf' : 'ab'
      const objective = objectiveFor(state, row.teamId)
      info.set(row.teamId, { level: l.level, place: i + 1, size: table.length, expected: byRating.indexOf(row.teamId) + 1, league: l.name, met: objectiveMet(objective, i + 1, move), move })
    })
  }
  for (const c of [...coaches]) {
    c.prev = coachRep(c, levels)
    const s = c.teamId ? info.get(c.teamId) : undefined
    if (!c.teamId || !s || managedByUser(state, c.teamId)) {
      c.points = round1(c.points * REP_DECAY)
      continue
    }
    const h = { level: s.level, place: s.place, move: s.move, objectiveMet: s.met, league: s.league, cup: cupResultText(state, c.teamId), euro: euroResultText(state, c.teamId) }
    c.points = round1(c.points * REP_DECAY + seasonRep(h).reduce((sum, x) => sum + x.points, 0))
    c.titles += seasonTitles(h)
    c.peak = Math.min(c.peak, s.level)
    c.level = s.level
    // Ruhestand nach der Saison
    if (c.age >= COACH_RETIRE_FROM && rng.chance(c.age >= 70 ? 1 : 0.25 + (c.age - COACH_RETIRE_FROM) * 0.1)) {
      const team = teamById(state, c.teamId)
      retire(state, c)
      ownLeagueNews(state, team.id, `${c.name} beendet nach der Saison seine Trainerlaufbahn bei ${team.name}.`)
      continue
    }
    // Entlassung im Sommer
    const badly = s.place - s.expected >= Math.round(s.size * 0.3)
    const chance = s.move === 'ab' ? 0.55 : !s.met && badly ? 0.4 : !s.met ? 0.12 : 0
    if (chance > 0 && rng.chance(chance)) {
      const team = teamById(state, c.teamId)
      release(state, c, s.level)
      ownLeagueNews(state, team.id, `${team.name} trennt sich nach der Saison von Trainer ${c.name}.`)
    }
  }
}

/**
 * Sommerpause nach Auf- und Abstieg: Alter, dein neuer Verein, freie Stellen
 * von oben nach unten besetzen, Markt der vereinslosen Trainer auffrischen.
 */
export function coachesNewSeason(state: GameState, rng: Rng): void {
  const coaches = ensureCoaches(state)
  const levels = teamLevels(state)
  for (const c of coaches) {
    c.age++
    if (c.teamId === null) c.idle = (c.idle ?? 0) + 1
  }
  // dein Verein: Der bisherige Trainer muss gehen
  for (const c of coaches) {
    if (c.teamId && managedByUser(state, c.teamId)) {
      const level = levels.get(c.teamId) ?? c.level
      const team = teamById(state, c.teamId)
      c.teamId = null
      c.formerTeamId = team.id
      c.level = level
      c.idle = 0
      logMove(state, { coach: c.name, kind: 'entlassen', teamId: team.id })
    }
    // Verein spielt nicht mehr in einer Liga des Spiels: Trainer wird frei
    if (c.teamId && !levels.has(c.teamId)) {
      c.teamId = null
      c.idle = 0
    }
  }
  // Vakanzen: höchste Klasse zuerst, Abwerbungen erzeugen neue Vakanzen weiter unten
  const taken = new Set(coaches.map((c) => c.teamId).filter((x): x is string => !!x))
  const queue = state.teams
    .filter((t) => levels.has(t.id) && !t.youthOf && !t.country && !managedByUser(state, t.id) && !taken.has(t.id))
    .map((t) => t.id)
  let guard = 0
  while (queue.length > 0 && guard++ < 400) {
    queue.sort((a, b) => levels.get(a)! - levels.get(b)! || teamById(state, b).rating - teamById(state, a).rating || a.localeCompare(b))
    const teamId = queue.shift()!
    const level = levels.get(teamId)!
    const team = teamById(state, teamId)
    const { coach, fromId } = hire(state, team, level, rng, true, levels)
    // Abgeworben? Dann sucht der alte Verein
    if (fromId) {
      queue.push(fromId)
      ownLeagueNews(state, fromId, `${coach.name} wechselt zu ${team.name} – ${teamById(state, fromId).name} sucht einen neuen Trainer.`)
    }
    ownLeagueNews(state, teamId, `${team.name} stellt ${coach.name} als neuen Trainer vor.`)
  }
  // Markt: lange vereinslose oder alte Trainer hören auf, neue kommen dazu
  state.coaches = (state.coaches ?? []).filter((c) => c.teamId !== null || ((c.idle ?? 0) < 3 && c.age < 66))
  let free = state.coaches.filter((c) => c.teamId === null).length
  while (free < FREE_POOL) {
    const level = rng.int(1, Math.min(7, LOWEST_LEVEL))
    state.coaches.push(generateCoach(`co-${state.nextId++}`, rng, { rating: levelMean(level), level, teamId: null }))
    free++
  }
}

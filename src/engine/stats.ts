// Statistiken über Saisons: Bilanz und Rekorde des Trainers, Spieler des
// Spieltags, Elf der Saison, ewige Tabellen und Karrieredaten der Spieler.
import type { CareerLine, GameState, ManagerStats, Match, MatchEvent, MatchRecord, Player, PlayerSeasonStats, PotmEntry, Position, Side, XiEntry } from '../types'
import { seasonLabel } from './game'
import { AVERAGE_GRADE, averageGrade, formatGrade } from './grades'
import { leagueById, playerName, squadOf, userLeague } from './query'
import { leagueTable } from './table'
import { senior } from './world'
import { recordDerby } from './rivals'

export function emptyStats(startLevel: number): ManagerStats {
  return {
    startLevel,
    matches: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    winStreak: 0,
    unbeaten: 0,
    bestWinStreak: 0,
    bestUnbeaten: 0,
    cleanSheets: 0,
    soldOut: 0,
    ownPotm: 0,
    biggestWin: null,
    biggestLoss: null,
    recordCrowd: null,
    comebacks: 0,
    shootoutWins: 0,
    giantKills: 0,
    promotedYouth: 0,
    cupWins: 0,
    euroMatches: 0,
    euroTitles: 0,
    meisterTitles: 0,
    hatTricks: 0,
    maxPlayerGoals: 0,
    lateWinners: 0,
    jokerGoals: 0,
    maxMatchGoals: 0,
    bestComeback: 0,
    cleanStreak: 0,
    bestCleanStreak: 0,
    seasonGames: 0,
    seasonDraws: 0,
    seasonLosses: 0,
    homeGames: 0,
    homeLosses: 0,
    awayWins: 0,
    buys: 0,
    bestBuy: 0,
    sales: 0,
    bestSale: 0,
    freeSignings: 0,
    loans: 0,
    seasonSignings: 0,
    homegrownSale: 0,
    bestGrowth: 0,
    worldClass: 0,
    bestPromotedPotential: 0,
    intlCalls: 0,
    maxIntlCalls: 0,
    homegrownIntl: 0,
    tournamentPlayers: 0,
  }
}

/** Zähler, die mit jeder Saison neu beginnen */
export function resetSeasonStats(stats: ManagerStats): void {
  stats.cleanSheets = 0
  stats.soldOut = 0
  stats.ownPotm = 0
  stats.seasonGames = 0
  stats.seasonDraws = 0
  stats.seasonLosses = 0
  stats.homeGames = 0
  stats.homeLosses = 0
  stats.awayWins = 0
}

/** Ab dieser Stärke gilt ein Spieler als Weltklasse */
export const WORLD_CLASS = 85

/** Minute, ab der ein Siegtor als Last-Minute-Tor zählt */
export const LATE_MINUTE = 88

/** Kennzahlen eines Spiels aus eigener Sicht: Tore je eigenem Spieler, Jokertore, Last-Minute-Siegtor */
export function matchFeats(events: MatchEvent[], side: Side): { goalsBy: Map<string, number>; joker: number; lateWinner: boolean } {
  const goalsBy = new Map<string, number>()
  const subs = new Set<string>()
  let joker = 0
  let last: MatchEvent | null = null
  let levelBefore = false
  let own = 0
  let opp = 0
  for (const e of events) {
    if (e.type === 'sub' && e.side === side && e.inId) subs.add(e.inId)
    if (e.type !== 'goal') continue
    const [h, a] = e.score
    const nowOwn = side === 'home' ? h : a
    const nowOpp = side === 'home' ? a : h
    if (nowOwn > own) {
      if (e.side === side && e.playerId) {
        goalsBy.set(e.playerId, (goalsBy.get(e.playerId) ?? 0) + 1)
        if (subs.has(e.playerId)) joker++
      }
      levelBefore = own === opp
      last = e
    } else if (nowOpp > opp) {
      last = e
      levelBefore = false
    }
    own = nowOwn
    opp = nowOpp
  }
  const lateWinner = !!last && own === opp + 1 && levelBefore && last.minute >= LATE_MINUTE
  return { goalsBy, joker, lateWinner }
}

const teamName = (state: Pick<GameState, 'teams'>, id: string) => state.teams.find((t) => t.id === id)?.name ?? 'ehemaliger Verein'

// ---------------------------------------------------------------- Bilanz und Rekorde

/** Größter Rückstand einer Seite im Spielverlauf */
export function maxDeficit(events: MatchEvent[], side: Side): number {
  let worst = 0
  for (const e of events) {
    if (e.type !== 'goal') continue
    const d = side === 'home' ? e.score[1] - e.score[0] : e.score[0] - e.score[1]
    worst = Math.max(worst, d)
  }
  return worst
}

/** Pflichtspiel des eigenen Vereins aus eigener Sicht */
export interface UserMatch {
  own: number
  opp: number
  opponentId: string
  /** Wettbewerb, z. B. Liganame oder "DFB-Pokal" */
  comp: string
  league: boolean
  /** Heimspiel im eigenen Stadion */
  home: boolean
  side: Side
  events: MatchEvent[]
  attendance?: number
  soldOut?: boolean
  /** Elfmeterschießen: eigene und gegnerische Treffer */
  penalties?: [number, number]
  /** Pokalsieg gegen einen viel höherklassigen Verein */
  giantKill?: boolean
  /** Endspiel gewonnen */
  cupWin?: boolean
}

/** Ein Rekordspiel ist besser, wenn der Abstand größer ist (bei Gleichstand: mehr Tore) */
function beats(margin: number, goals: number, rec: MatchRecord | null, win: boolean): boolean {
  if (!rec) return true
  const [o, g] = rec.score
  const m = win ? o - g : g - o
  const t = win ? o : g
  return margin > m || (margin === m && goals > t)
}

/** Trägt ein Pflichtspiel in Bilanz, Serien und Rekorde ein (verändert state) */
export function recordUserMatch(state: GameState, m: UserMatch): 'S' | 'U' | 'N' {
  const s = state.stats
  const outcome = m.own > m.opp ? 'S' : m.own < m.opp ? 'N' : 'U'
  s.matches++
  if (outcome === 'S') s.wins++
  else if (outcome === 'U') s.draws++
  else s.losses++
  s.goalsFor += m.own
  s.goalsAgainst += m.opp
  if (m.league) {
    s.winStreak = outcome === 'S' ? s.winStreak + 1 : 0
    s.unbeaten = outcome === 'N' ? 0 : s.unbeaten + 1
    s.bestWinStreak = Math.max(s.bestWinStreak, s.winStreak)
    s.bestUnbeaten = Math.max(s.bestUnbeaten, s.unbeaten)
    if (m.opp === 0) s.cleanSheets++
    if (m.home && m.soldOut) s.soldOut++
    s.cleanStreak = m.opp === 0 ? (s.cleanStreak ?? 0) + 1 : 0
    s.bestCleanStreak = Math.max(s.bestCleanStreak ?? 0, s.cleanStreak)
    s.seasonGames = (s.seasonGames ?? 0) + 1
    if (outcome === 'U') s.seasonDraws = (s.seasonDraws ?? 0) + 1
    if (outcome === 'N') s.seasonLosses = (s.seasonLosses ?? 0) + 1
    if (m.home) {
      s.homeGames = (s.homeGames ?? 0) + 1
      if (outcome === 'N') s.homeLosses = (s.homeLosses ?? 0) + 1
    } else if (outcome === 'S') s.awayWins = (s.awayWins ?? 0) + 1
  }
  const feats = matchFeats(m.events, m.side)
  for (const n of feats.goalsBy.values()) {
    if (n >= 3) s.hatTricks = (s.hatTricks ?? 0) + 1
    s.maxPlayerGoals = Math.max(s.maxPlayerGoals ?? 0, n)
  }
  s.jokerGoals = (s.jokerGoals ?? 0) + feats.joker
  if (outcome === 'S' && feats.lateWinner) s.lateWinners = (s.lateWinners ?? 0) + 1
  s.maxMatchGoals = Math.max(s.maxMatchGoals ?? 0, m.own + m.opp)
  if (outcome === 'S') s.bestComeback = Math.max(s.bestComeback ?? 0, maxDeficit(m.events, m.side))
  const record = (): MatchRecord => ({
    season: state.season.label,
    team: teamName(state, state.userTeamId),
    opponent: teamName(state, m.opponentId),
    score: [m.own, m.opp],
    comp: m.comp,
    ...(m.attendance ? { attendance: m.attendance } : {}),
  })
  if (outcome === 'S' && beats(m.own - m.opp, m.own, s.biggestWin, true)) s.biggestWin = record()
  if (outcome === 'N' && beats(m.opp - m.own, m.opp, s.biggestLoss, false)) s.biggestLoss = record()
  if (m.home && m.attendance && m.attendance > (s.recordCrowd?.attendance ?? 0)) s.recordCrowd = record()
  if (outcome === 'S' && maxDeficit(m.events, m.side) >= 2) s.comebacks++
  if (m.penalties && m.penalties[0] > m.penalties[1]) s.shootoutWins++
  if (m.giantKill) s.giantKills++
  if (m.cupWin) s.cupWins++
  recordDerby(state, { own: m.own, opp: m.opp, opponentId: m.opponentId, home: m.home, comp: m.comp, league: m.league })
  return outcome
}

// ---------------------------------------------------------------- Spieler des Spieltags

/** Ein gespieltes Spiel mit den eingesetzten Spielern (Heim, Gast) */
export interface PlayedMatch {
  match: Match
  played: [string[], string[]]
  events: MatchEvent[]
  /** Noten (Spieler-ID → Note), falls vergeben */
  grades?: Record<string, number>
}

/** Bonus für ein Spiel ohne Gegentor je Position */
const CLEAN_SHEET: Record<Position, number> = { TW: 2.5, IV: 1.5, AV: 1.2, ZM: 0.3, OM: 0, FL: 0, ST: 0 }

/** Note für einen Spieler in einem Spiel: Tore, Vorlagen, Ergebnis, Zu-null, Platzverweis */
export function matchScore(position: Position, strength: number, goals: number, assists: number, own: number, opp: number, red: boolean): number {
  let score = goals * 3 + assists * 2 + (own > opp ? 1 : own === opp ? 0.3 : 0) - (red ? 3 : 0) + strength / 100
  if (opp === 0) score += CLEAN_SHEET[position]
  return score
}

/**
 * Bester Spieler eines Spieltags der eigenen Liga: die beste Note, bei
 * Gleichstand entscheiden Tore, Vorlagen, Ergebnis und Stärke. Ohne Noten
 * zählt nur diese Wertung.
 */
export function playerOfMatchday(state: Pick<GameState, 'players'>, games: PlayedMatch[], matchday: number): PotmEntry | null {
  let best: { p: Player; teamId: string; score: number; grade?: number; goals: number; assists: number } | null = null
  for (const g of games) {
    const r = g.match.result
    if (!r) continue
    const goals = new Map<string, number>()
    const assists = new Map<string, number>()
    const red = new Set<string>()
    for (const e of g.events) {
      if (e.type === 'goal') {
        if (e.playerId) goals.set(e.playerId, (goals.get(e.playerId) ?? 0) + 1)
        if (e.assistId) assists.set(e.assistId, (assists.get(e.assistId) ?? 0) + 1)
      } else if ((e.type === 'red' || e.type === 'secondYellow') && e.playerId) red.add(e.playerId)
    }
    for (const i of [0, 1]) {
      const teamId = i === 0 ? g.match.homeId : g.match.awayId
      const own = i === 0 ? r.homeGoals : r.awayGoals
      const opp = i === 0 ? r.awayGoals : r.homeGoals
      for (const id of g.played[i]) {
        const p = state.players[id]
        if (!p) continue
        const gl = goals.get(id) ?? 0
        const as = assists.get(id) ?? 0
        const score = matchScore(p.position, p.strength, gl, as, own, opp, red.has(id))
        const grade = g.grades?.[id]
        // mit Noten: wer keine Note hat (unter 30 Minuten), kommt nicht in Frage
        if (g.grades && grade === undefined) continue
        const better = !best || (grade !== undefined && best.grade !== undefined && grade !== best.grade ? grade < best.grade : score > best.score)
        if (better) best = { p, teamId, score, grade, goals: gl, assists: as }
      }
    }
  }
  if (!best) return null
  const { p, teamId, goals, assists, grade } = best
  return { matchday, playerId: p.id, name: playerName(p), teamId, position: p.position, goals, assists, ...(grade !== undefined ? { grade } : {}) }
}

/** Kurzbeschreibung der Leistung, z. B. "Note 1,5 · 2 Tore, 1 Vorlage" */
export function potmLine(e: Pick<PotmEntry, 'goals' | 'assists' | 'position' | 'grade'>): string {
  const parts: string[] = []
  if (e.goals > 0) parts.push(e.goals === 1 ? '1 Tor' : `${e.goals} Tore`)
  if (e.assists > 0) parts.push(e.assists === 1 ? '1 Vorlage' : `${e.assists} Vorlagen`)
  const text = parts.length > 0 ? parts.join(', ') : e.grade !== undefined ? '' : e.position === 'TW' || e.position === 'IV' || e.position === 'AV' ? 'zu null gespielt' : 'starke Leistung'
  if (e.grade === undefined) return text
  const note = `Note ${formatGrade(e.grade)}`
  return text ? `${note} · ${text}` : note
}

/** Notenschnitt, zur Mitte gezogen, damit wenige Spiele nicht überbewertet werden */
export function shrunkGrade(s: Pick<PlayerSeasonStats, 'gradeSum' | 'graded'>, weight = 3): number {
  return ((s.gradeSum ?? 0) + AVERAGE_GRADE * weight) / ((s.graded ?? 0) + weight)
}

// ---------------------------------------------------------------- Elf der Saison

/** Aufstellung der Elf der Saison (4-3-3) */
export const XI_SLOTS: { label: string; positions: Position[]; count: number }[] = [
  { label: 'Tor', positions: ['TW'], count: 1 },
  { label: 'Innenverteidigung', positions: ['IV'], count: 2 },
  { label: 'Außenverteidigung', positions: ['AV'], count: 2 },
  { label: 'Mittelfeld', positions: ['ZM', 'OM'], count: 3 },
  { label: 'Angriff', positions: ['FL', 'ST'], count: 3 },
]

/** Elf der Saison der eigenen Liga (auch schon während der Saison) */
export function teamOfSeason(state: Pick<GameState, 'players' | 'teams' | 'leagues' | 'userTeamId' | 'potm'>): XiEntry[] {
  const league = userLeague(state)
  if (league.played === 0) return []
  const table = leagueTable(state, league)
  const size = table.length
  const rowOf = new Map(table.map((r, i) => [r.teamId, { place: i + 1, row: r }]))
  const minApps = Math.max(1, Math.round(league.played * 0.4))
  const potm = new Map<string, number>()
  for (const e of state.potm) potm.set(e.playerId, (potm.get(e.playerId) ?? 0) + 1)
  const scored = Object.values(state.players)
    .filter((p) => p.teamId !== null && rowOf.has(p.teamId) && p.stats.apps >= minApps)
    .map((p) => {
      const t = rowOf.get(p.teamId!)!
      const conceded = t.row.played > 0 ? t.row.goalsAgainst / t.row.played : 1.5
      const defence = p.position === 'TW' || p.position === 'IV' || p.position === 'AV' ? Math.max(0, 2 - conceded) * 5 : 0
      const score =
        p.strength * 0.6 +
        p.stats.goals * 2 +
        p.stats.assists * 1.3 +
        (potm.get(p.id) ?? 0) * 3 +
        (p.stats.apps / league.played) * 8 +
        ((size - t.place) / Math.max(1, size - 1)) * 8 +
        defence
      // mit Noten zählt der (zur Mitte gezogene) Notenschnitt, die Wertung entscheidet bei Gleichstand
      const grade = p.stats.graded ? shrunkGrade(p.stats) : null
      return { p, score, grade }
    })
  const xi: XiEntry[] = []
  for (const slot of XI_SLOTS) {
    const picks = scored
      .filter((c) => slot.positions.includes(c.p.position))
      .sort((a, b) => (a.grade ?? 9) - (b.grade ?? 9) || b.score - a.score || a.p.id.localeCompare(b.p.id))
      .slice(0, slot.count)
    for (const { p } of picks) {
      const avg = averageGrade(p.stats)
      xi.push({
        playerId: p.id,
        name: playerName(p),
        teamId: p.teamId!,
        position: p.position,
        apps: p.stats.apps,
        goals: p.stats.goals,
        assists: p.stats.assists,
        ...(avg !== null ? { grade: Math.round(avg * 100) / 100 } : {}),
      })
    }
  }
  return xi
}

/** Bester Torschütze des eigenen Vereins in dieser Saison */
export function ownTopScorer(state: Pick<GameState, 'players' | 'userTeamId'>): { name: string; goals: number } | null {
  const best = squadOf(state, state.userTeamId).sort((a, b) => b.stats.goals - a.stats.goals || b.stats.assists - a.stats.assists)[0]
  return best && best.stats.goals > 0 ? { name: playerName(best), goals: best.stats.goals } : null
}

// ---------------------------------------------------------------- Ewige Tabelle

/** Abgeschlossene Saison aller Ligen in die ewigen Tabellen übernehmen (verändert state) */
export function recordAllTime(state: GameState): void {
  for (const l of senior(state)) {
    if (l.teamIds.length < 2 || l.played < l.matchdays.length) continue
    const rows = (state.allTime[l.id] ??= {})
    leagueTable(state, l).forEach((r, i) => {
      const prev = rows[r.teamId]
      rows[r.teamId] = [
        teamName(state, r.teamId),
        (prev?.[1] ?? 0) + 1,
        (prev?.[2] ?? 0) + r.won,
        (prev?.[3] ?? 0) + r.drawn,
        (prev?.[4] ?? 0) + r.lost,
        (prev?.[5] ?? 0) + r.goalsFor,
        (prev?.[6] ?? 0) + r.goalsAgainst,
        (prev?.[7] ?? 0) + (i === 0 ? 1 : 0),
      ]
    })
  }
}

export interface AllTimeEntry {
  teamId: string
  name: string
  seasons: number
  played: number
  won: number
  drawn: number
  lost: number
  goalsFor: number
  goalsAgainst: number
  points: number
  titles: number
  /** spielt in der laufenden Saison in dieser Liga */
  current: boolean
}

/** Ewige Tabelle einer Liga, die laufende Saison eingerechnet */
export function allTimeTable(state: Pick<GameState, 'allTime' | 'leagues' | 'teams' | 'seasonEnded'>, leagueId: string): AllTimeEntry[] {
  const rows = new Map<string, AllTimeEntry>()
  for (const [teamId, r] of Object.entries(state.allTime[leagueId] ?? {})) {
    rows.set(teamId, {
      teamId,
      name: r[0],
      seasons: r[1],
      played: r[2] + r[3] + r[4],
      won: r[2],
      drawn: r[3],
      lost: r[4],
      goalsFor: r[5],
      goalsAgainst: r[6],
      points: r[2] * 3 + r[3],
      titles: r[7],
      current: false,
    })
  }
  const league = leagueById(state, leagueId)
  if (league) {
    const live = !state.seasonEnded && league.played > 0
    for (const r of live ? leagueTable(state, league) : league.teamIds.map((teamId) => ({ teamId, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 }))) {
      const e = rows.get(r.teamId) ?? {
        teamId: r.teamId,
        name: teamName(state, r.teamId),
        seasons: 0,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        points: 0,
        titles: 0,
        current: true,
      }
      e.current = true
      e.name = teamName(state, r.teamId)
      if (live) {
        e.seasons++
        e.won += r.won
        e.drawn += r.drawn
        e.lost += r.lost
        e.played += r.won + r.drawn + r.lost
        e.goalsFor += r.goalsFor
        e.goalsAgainst += r.goalsAgainst
        e.points += r.won * 3 + r.drawn
      }
      rows.set(r.teamId, e)
    }
  }
  return [...rows.values()]
    .filter((e) => e.played > 0)
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
        b.goalsFor - a.goalsFor ||
        a.name.localeCompare(b.name, 'de'),
    )
}

/** Abgeschlossene Saisons, die in den ewigen Tabellen stehen */
export function allTimeSeasons(state: Pick<GameState, 'allTime'>, leagueId: string): number {
  return Math.max(0, ...Object.values(state.allTime[leagueId] ?? {}).map((r) => r[1]))
}

// ---------------------------------------------------------------- Karrieredaten

/** Karriere-Zeile aus einer Saisonstatistik (Notenschnitt × 100, falls benotet) */
export function careerLine(season: number, teamId: string, s: PlayerSeasonStats): CareerLine {
  const avg = averageGrade(s)
  return avg === null ? [season, teamId, s.apps, s.goals, s.assists] : [season, teamId, s.apps, s.goals, s.assists, Math.round(avg * 100)]
}

/** Saisonstatistik aller Spieler mit Einsätzen in die Karrieredaten übernehmen (vor dem Zurücksetzen) */
export function closeCareerSeason(state: GameState): void {
  for (const p of Object.values(state.players)) {
    if (p.stats.apps === 0 || p.teamId === null) continue
    ;(p.career ??= []).push(careerLine(state.season.number, p.teamId, p.stats))
  }
}

/** Stärke und Marktwert aller Spieler zum Saisonende festhalten (vor Entwicklung und Alterung) */
export function closeGrowthSeason(state: GameState): void {
  for (const p of Object.values(state.players)) (p.growth ??= []).push([state.season.number, p.strength, p.marketValue])
}

export interface GrowthRow {
  season: string
  age: number
  strength: number
  value: number
  /** aktueller Stand statt Saisonende */
  current: boolean
}

/** Entwicklungskurve: Werte am Ende jeder abgeschlossenen Saison, zuletzt der aktuelle Stand */
export function growthRows(state: Pick<GameState, 'season'>, p: Player): GrowthRow[] {
  const rows: GrowthRow[] = (p.growth ?? []).map(([n, strength, value]) => ({
    season: seasonLabel(n),
    age: p.age - (state.season.number - n),
    strength,
    value,
    current: false,
  }))
  rows.push({ season: state.season.label, age: p.age, strength: p.strength, value: p.marketValue, current: true })
  return rows
}

export interface CareerRow {
  season: string
  team: string
  apps: number
  goals: number
  assists: number
  /** Notenschnitt, falls benotet */
  grade: number | null
  /** laufende Saison */
  current: boolean
}

/** Karriere eines Spielers: abgeschlossene Saisons und die laufende */
export function careerRows(state: Pick<GameState, 'teams' | 'season'>, p: Player): CareerRow[] {
  const rows: CareerRow[] = (p.career ?? []).map(([n, teamId, apps, goals, assists, grade]) => ({
    season: seasonLabel(n),
    team: teamName(state, teamId),
    apps,
    goals,
    assists,
    grade: grade !== undefined ? grade / 100 : null,
    current: false,
  }))
  if (p.stats.apps > 0 && p.teamId) {
    rows.push({
      season: state.season.label,
      team: teamName(state, p.teamId),
      apps: p.stats.apps,
      goals: p.stats.goals,
      assists: p.stats.assists,
      grade: averageGrade(p.stats),
      current: true,
    })
  }
  return rows
}

/** Einsätze und Tore für einen Verein über alle Saisons */
export function clubTotals(p: Player, teamId: string): { apps: number; goals: number } {
  let apps = 0
  let goals = 0
  for (const [, id, a, g] of p.career ?? []) {
    if (id !== teamId) continue
    apps += a
    goals += g
  }
  if (p.teamId === teamId) {
    apps += p.stats.apps
    goals += p.stats.goals
  }
  return { apps, goals }
}

/** Rekordspieler und Rekordtorschützen im aktuellen Kader (für den eigenen Verein) */
export function squadLeaders(state: Pick<GameState, 'players' | 'userTeamId'>, limit = 3): { apps: { player: Player; value: number }[]; goals: { player: Player; value: number }[] } {
  const totals = squadOf(state, state.userTeamId).map((p) => ({ player: p, ...clubTotals(p, state.userTeamId) }))
  const top = (key: 'apps' | 'goals') =>
    totals
      .filter((t) => t[key] > 0)
      .sort((a, b) => b[key] - a[key] || a.player.lastName.localeCompare(b.player.lastName, 'de'))
      .slice(0, limit)
      .map((t) => ({ player: t.player, value: t[key] }))
  return { apps: top('apps'), goals: top('goals') }
}

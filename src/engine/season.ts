// Saisonablauf: Spieltage simulieren, Tabelle, Torschützen, Sperren, Form.
import type {
  GameState,
  Match,
  MatchEvent,
  NewsItem,
  Objective,
  Player,
  SeasonSummary,
  TableRow,
  Team,
} from '../types'
import { aiLineup, aiTactics, squadStrength } from './ai'
import { chooseBench, repairLineup } from './lineup'
import { createMatch, runToEnd, toResult, type MatchSide, type MatchState } from './match'
import { applyMatchFinances } from './finance'
import { MATCHDAYS, playerName, squadOf, teamById, WINTER_BREAK_AFTER } from './query'
import { createRng, hashSeed, type Rng } from './rng'
import { closeWindow, generateIncomingOffers } from './transfers'

// ---------------------------------------------------------------- Abfragen

export { MATCHDAYS, playerName, squadOf, teamById, WINTER_BREAK_AFTER } from './query'

/** Der nächste (noch nicht gespielte) Spieltag oder undefined nach Saisonende */
export function nextMatchday(state: GameState): Match[] | undefined {
  return state.season.matchdays[state.season.played]
}

/** Nächstes Spiel eines Teams */
export function nextMatchFor(state: GameState, teamId: string): Match | undefined {
  return nextMatchday(state)?.find((m) => m.homeId === teamId || m.awayId === teamId)
}

/** Alle gespielten Spiele eines Teams, neueste zuletzt */
export function playedMatchesOf(state: GameState, teamId: string): Match[] {
  return state.season.matchdays
    .flat()
    .filter((m) => m.result && (m.homeId === teamId || m.awayId === teamId))
}

/** Ergebnis aus Sicht eines Teams */
export function outcomeFor(m: Match, teamId: string): 'S' | 'U' | 'N' | null {
  if (!m.result) return null
  const own = m.homeId === teamId ? m.result.homeGoals : m.result.awayGoals
  const opp = m.homeId === teamId ? m.result.awayGoals : m.result.homeGoals
  return own > opp ? 'S' : own === opp ? 'U' : 'N'
}

// ---------------------------------------------------------------- Tabelle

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

export function computeTable(state: Pick<GameState, 'teams' | 'season'>, upToMatchday = MATCHDAYS): TableRow[] {
  const rows = new Map(state.teams.map((t) => [t.id, emptyRow(t.id)]))
  for (const md of state.season.matchdays.slice(0, upToMatchday)) {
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
  const names = new Map(state.teams.map((t) => [t.id, t.name]))
  return [...rows.values()]
    .map((r) => ({ ...r, goalDiff: r.goalsFor - r.goalsAgainst, formGuide: r.formGuide.slice(-5) }))
    .sort((a, b) => compareRows(a, b, (id) => names.get(id) ?? id))
}

export function tablePlace(state: Pick<GameState, 'teams' | 'season'>, teamId: string): number {
  return computeTable(state).findIndex((r) => r.teamId === teamId) + 1
}

export interface ScorerRow {
  player: Player
  team: Team | null
  goals: number
  assists: number
}

export function topScorers(state: Pick<GameState, 'players' | 'teams'>, limit = 15): ScorerRow[] {
  return Object.values(state.players)
    .filter((p) => p.stats.goals > 0)
    .sort((a, b) => b.stats.goals - a.stats.goals || b.stats.assists - a.stats.assists || a.lastName.localeCompare(b.lastName, 'de'))
    .slice(0, limit)
    .map((p) => ({
      player: p,
      team: state.teams.find((t) => t.id === p.teamId) ?? null,
      goals: p.stats.goals,
      assists: p.stats.assists,
    }))
}

// ---------------------------------------------------------------- Saisonziel

export function teamStrength(state: Pick<GameState, 'players'>, teamId: string): number {
  return squadStrength(squadOf(state, teamId))
}

/** Saisonziel des Vorstands nach Stärke-Rang des Kaders */
export function objectiveFor(state: Pick<GameState, 'players' | 'teams'>, teamId: string): Objective {
  const ranking = state.teams
    .map((t) => ({ id: t.id, s: teamStrength(state, t.id) + t.reputation * 0.15 }))
    .sort((a, b) => b.s - a.s)
  const rank = ranking.findIndex((r) => r.id === teamId) + 1
  if (rank <= 1) return { targetPlace: 1, label: 'Meisterschaft' }
  if (rank <= 3) return { targetPlace: 3, label: 'Platz 1 bis 3' }
  if (rank <= 5) return { targetPlace: 5, label: 'Obere Tabellenhälfte' }
  if (rank <= 7) return { targetPlace: 7, label: 'Sicheres Mittelfeld' }
  return { targetPlace: 8, label: 'Klassenerhalt (Platz 8)' }
}

/** Erwartete Punkte pro Spiel je Saisonziel */
export function expectedPoints(objective: Objective): number {
  const t = objective.targetPlace
  return t <= 1 ? 2.2 : t <= 3 ? 1.9 : t <= 5 ? 1.55 : t <= 7 ? 1.25 : 1.0
}

/** Vorstandsvertrauen nach einem Spiel: Punkte gemessen an der Erwartung */
export function confidenceAfterMatch(confidence: number, points: number, objective: Objective): number {
  const delta = (points - expectedPoints(objective)) * 3
  return Math.max(0, Math.min(100, Math.round(confidence + delta)))
}

/** Entlassung während der Saison: Vertrauen aufgebraucht und weit hinter dem Ziel */
export function sackedMidSeason(confidence: number, played: number, place: number, objective: Objective): boolean {
  return played >= WINTER_BREAK_AFTER && played < MATCHDAYS && confidence <= 10 && place >= Math.min(10, objective.targetPlace + 3)
}

/** Ziel klar verfehlt → Entlassung */
export function objectiveFailedBadly(objective: Objective, place: number): boolean {
  if (objective.targetPlace >= 8) return place >= 10
  return place >= objective.targetPlace + 3
}

// ---------------------------------------------------------------- Spieltag

export function matchSeed(state: GameState, match: Match): number {
  return hashSeed(`${state.seed}:${state.season.number}:${match.id}`)
}

/** Stellt eine Mannschaft für ein Spiel zusammen (KI oder eigener Verein). */
export function buildMatchSide(state: GameState, teamId: string, opponentId: string, isHome: boolean, rng: Rng): MatchSide {
  const team = teamById(state, teamId)
  const squad = squadOf(state, teamId)
  if (teamId === state.userTeamId) {
    const lineup = repairLineup(team.lineup, team.tactics.formation, squad)
    return { teamId, tactics: team.tactics, lineup, bench: chooseBench(squad, lineup), players: squad }
  }
  const tactics = aiTactics(squad, squadStrength(squad), teamStrength(state, opponentId), isHome, rng)
  const { lineup, bench } = aiLineup(squad, tactics)
  return { teamId, tactics, lineup, bench, players: squad }
}

export interface MatchdayStates {
  /** Spiel-ID → Zustand */
  states: Record<string, MatchState>
  userMatchId: string | null
}

/**
 * Bereitet alle Spiele des nächsten Spieltags vor. Im eigenen Spiel wechselt
 * der Co-Trainer nicht automatisch (das macht der Spieler im Live-Modus).
 */
export function createMatchdayStates(state: GameState, userAutoSubs = false): MatchdayStates {
  const md = nextMatchday(state)
  const states: Record<string, MatchState> = {}
  let userMatchId: string | null = null
  if (!md) return { states, userMatchId }
  for (const m of md) {
    const seed = matchSeed(state, m)
    const rng = createRng(seed ^ 0x5bd1e995)
    const home = buildMatchSide(state, m.homeId, m.awayId, true, rng)
    const away = buildMatchSide(state, m.awayId, m.homeId, false, rng)
    const isUser = m.homeId === state.userTeamId || m.awayId === state.userTeamId
    if (isUser) userMatchId = m.id
    states[m.id] = createMatch(home, away, seed, {
      autoSubsHome: !(isUser && m.homeId === state.userTeamId) || userAutoSubs,
      autoSubsAway: !(isUser && m.awayId === state.userTeamId) || userAutoSubs,
    })
  }
  return { states, userMatchId }
}

/** Für fremde Spiele nur die wichtigsten Ereignisse speichern */
export function compactEvents(events: MatchEvent[]): MatchEvent[] {
  return events.filter((e) => e.type === 'goal' || e.type === 'red' || e.type === 'secondYellow' || e.type === 'injury')
}

function clampForm(f: number) {
  return Math.max(1, Math.min(10, f))
}

/** Form nach einem Spiel: Ergebnis, Tore, Vorlagen und etwas Zufall */
export function updateForm(form: number, outcome: 'S' | 'U' | 'N', goals: number, assists: number, red: boolean, rng: Rng): number {
  let delta = outcome === 'S' ? 0.55 : outcome === 'N' ? -0.55 : 0
  delta += goals * 0.6 + assists * 0.35 - (red ? 1.2 : 0) + rng.normal(0, 0.55)
  // Ausreißer ziehen zur Mitte zurück
  delta += (5.5 - form) * 0.08
  const whole = Math.trunc(delta)
  const frac = delta - whole
  const step = whole + (rng.random() < Math.abs(frac) ? Math.sign(frac) : 0)
  return clampForm(form + step)
}

function news(state: GameState, text: string, kind: NewsItem['kind']): NewsItem {
  return { id: `n${state.nextId++}`, season: state.season.number, matchday: state.season.played, text, kind }
}

/** Zuschauerzahl eines Heimspiels */
export function attendanceFor(state: GameState, home: Team, away: Team, rng: Rng): number {
  const place = tablePlace(state, home.id)
  const base = 0.5 + home.reputation / 250 + (11 - place) * 0.012 + away.reputation / 600
  const fill = Math.min(1, base + rng.normal(0, 0.04))
  return Math.round((home.stadium.capacity * fill) / 10) * 10
}

/**
 * Übernimmt die fertigen Spiele eines Spieltags in den Spielstand:
 * Ergebnisse, Statistiken, Karten, Sperren, Verletzungen, Form.
 * Nicht übergebene Spiele werden simuliert.
 */
export function playMatchday(prev: GameState, finished: Record<string, MatchState> = {}): GameState {
  const state = structuredClone(prev)
  const md = nextMatchday(state)
  if (!md || state.gameOver) return state
  const rng = createRng(state.rngState)
  const prepared = createMatchdayStates(state, true)

  // Wer am Spieltag bereits gesperrt/verletzt war, hat ein Spiel abgesessen
  const servedSuspension = new Set<string>()
  const servedInjury = new Set<string>()
  for (const p of Object.values(state.players)) {
    if (p.teamId === null) continue
    if (p.suspendedMatches > 0) servedSuspension.add(p.id)
    if (p.injuredMatches > 0) servedInjury.add(p.id)
  }
  for (const id of servedSuspension) state.players[id].suspendedMatches--
  for (const id of servedInjury) state.players[id].injuredMatches--
  const playedIds = new Set<string>()

  for (const m of md) {
    const ms = finished[m.id]?.finished ? finished[m.id] : runToEnd(prepared.states[m.id])
    const home = teamById(state, m.homeId)
    const away = teamById(state, m.awayId)
    const res = toResult(ms, attendanceFor(state, home, away, rng))
    const isUser = m.homeId === state.userTeamId || m.awayId === state.userTeamId
    applyMatchFinances(state, home.id, away.id, res.homeGoals, res.awayGoals, res.attendance)
    m.result = {
      homeGoals: res.homeGoals,
      awayGoals: res.awayGoals,
      events: isUser ? res.events : compactEvents(res.events),
      stats: res.stats,
      attendance: res.attendance,
    }

    if (isUser) {
      const o = outcomeFor(m, state.userTeamId)
      const before = state.boardConfidence
      state.boardConfidence = confidenceAfterMatch(before, o === 'S' ? 3 : o === 'U' ? 1 : 0, state.season.objective)
      if (before >= 30 && state.boardConfidence < 30) {
        state.news.push(news(state, 'Der Vorstand ist unzufrieden mit den Ergebnissen. Es muss sich etwas ändern.', 'vorstand'))
      }
    }

    const sides = [
      { team: home, played: res.played[0], side: 'home' as const },
      { team: away, played: res.played[1], side: 'away' as const },
    ]
    for (const s of sides) {
      const outcome = outcomeFor(m, s.team.id)!
      for (const id of s.played) {
        const p = state.players[id]
        if (!p) continue
        playedIds.add(id)
        p.stats.apps++
        const goals = res.events.filter((e) => e.type === 'goal' && e.playerId === id).length
        const assists = res.events.filter((e) => e.type === 'goal' && e.assistId === id).length
        const red = res.events.some((e) => (e.type === 'red' || e.type === 'secondYellow') && e.playerId === id)
        p.stats.goals += goals
        p.stats.assists += assists
        p.form = updateForm(p.form, outcome, goals, assists, red, rng)
      }
    }

    // Karten und Verletzungen
    for (const e of res.events) {
      if (!e.playerId || !e.side) continue
      const p = state.players[e.playerId]
      if (!p) continue
      const own = p.teamId === state.userTeamId
      if (e.type === 'yellow') {
        p.stats.yellow++
        p.yellowCount++
        if (p.yellowCount >= 5) {
          p.yellowCount = 0
          p.suspendedMatches += 1
          if (own) state.news.push(news(state, `${playerName(p)} ist nach der 5. Gelben Karte für ein Spiel gesperrt.`, 'sperre'))
        }
      } else if (e.type === 'secondYellow') {
        p.stats.red++
        p.suspendedMatches += 1
        if (own) state.news.push(news(state, `${playerName(p)} sah Gelb-Rot und fehlt im nächsten Spiel.`, 'sperre'))
      } else if (e.type === 'red') {
        p.stats.red++
        const games = rng.int(2, 3)
        p.suspendedMatches += games
        if (own) state.news.push(news(state, `${playerName(p)} wurde nach der Roten Karte für ${games} Spiele gesperrt.`, 'sperre'))
      } else if (e.type === 'injury') {
        const games = rng.weighted([1, 2, 3, 4, 6, 9], (g) => (g <= 2 ? 4 : g <= 4 ? 2 : 1))
        p.injuredMatches = Math.max(p.injuredMatches, games)
        if (own) {
          state.news.push(news(state, `${playerName(p)} hat sich verletzt und fällt ${games === 1 ? 'ein Spiel' : `${games} Spiele`} aus.`, 'verletzung'))
        }
      }
    }
  }

  // Spieler ohne Einsatz: Form pendelt langsam zur Mitte
  for (const p of Object.values(state.players)) {
    if (p.teamId === null || playedIds.has(p.id)) continue
    if (rng.chance(0.15)) p.form = clampForm(p.form + Math.sign(5.5 - p.form))
  }

  // Aufstellung des eigenen Vereins reparieren (Verletzte/Gesperrte raus)
  const user = teamById(state, state.userTeamId)
  user.lineup = repairLineup(user.lineup, user.tactics.formation, squadOf(state, user.id))

  // Transferfenster schließt mit dem Anpfiff dieses Spieltags
  if (state.season.played === 0 || state.season.played === WINTER_BREAK_AFTER) closeWindow(state)

  state.season.played++
  state.rngState = rng.getState()
  if (state.season.played === WINTER_BREAK_AFTER) {
    state.news.push(news(state, 'Winterpause: Das Transferfenster ist bis zum 10. Spieltag geöffnet.', 'info'))
    generateIncomingOffers(state)
  }
  if (state.season.played >= MATCHDAYS) endSeason(state)
  else if (sackedMidSeason(state.boardConfidence, state.season.played, tablePlace(state, state.userTeamId), state.season.objective)) {
    state.gameOver = true
    state.history.push(seasonSummary(state))
    state.news.push(news(state, 'Der Vorstand hat die Geduld verloren und trennt sich mit sofortiger Wirkung von dir.', 'vorstand'))
  }
  return state
}

/** Saisonabschluss: Zusammenfassung, Zielprüfung, ggf. Entlassung */
export function endSeason(state: GameState): void {
  const summary = seasonSummary(state)
  state.history.push(summary)
  state.seasonEnded = true
  if (summary.objectiveMet) {
    state.boardConfidence = Math.min(100, state.boardConfidence + 15)
    state.news.push(news(state, `Saisonziel erreicht: Platz ${summary.place}. Der Vorstand ist zufrieden.`, 'vorstand'))
  } else if (objectiveFailedBadly(summary.objective, summary.place) || state.boardConfidence < 25) {
    state.gameOver = true
    state.news.push(news(state, `Saisonziel klar verfehlt (Platz ${summary.place}). Der Vorstand trennt sich von dir.`, 'vorstand'))
  } else {
    state.boardConfidence = Math.max(0, state.boardConfidence - 15)
    state.news.push(news(state, `Saisonziel knapp verfehlt (Platz ${summary.place}). Der Vorstand erwartet eine Steigerung.`, 'vorstand'))
  }
}

export function seasonSummary(state: GameState): SeasonSummary {
  const table = computeTable(state)
  const place = table.findIndex((r) => r.teamId === state.userTeamId) + 1
  const row = table[place - 1]
  const top = topScorers(state, 1)[0]
  const objective = state.season.objective
  return {
    season: state.season.number,
    label: state.season.label,
    place,
    points: row.points,
    goalsFor: row.goalsFor,
    goalsAgainst: row.goalsAgainst,
    champion: teamById(state, table[0].teamId).name,
    topScorer: top ? { name: playerName(top.player), team: top.team?.name ?? '', goals: top.goals } : null,
    objective,
    objectiveMet: place <= objective.targetPlace,
  }
}

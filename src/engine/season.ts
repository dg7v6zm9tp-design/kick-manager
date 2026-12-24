// Saisonablauf: Spieltage simulieren (eigene Liga mit der Match-Engine, alle
// anderen Ligen schnell), Torschützen, Sperren, Form, Saisonziel und Saisonabschluss.
import type { GameState, Match, MatchEvent, Objective, Player, PlayStyle, SeasonSummary, Team, Transition } from '../types'
import { aiLineup, aiStyle, aiTactics, squadStrength } from './ai'
import { cupResultText, finishCups, playDueCups } from './cup'
import { euroResultText, finishEuro, playDueEuro } from './euro'
import { ensureSponsor, fullHouse, payGoalBonus, progressBuild } from './club'
import { unlockAchievements } from './achievements'
import { hasDept, medicalDuration } from './academy'
import { applyMatchFinances, expectedAttendance, FULL_HOUSE_BONUS, SOLD_OUT, ticketFactor, usableCapacity } from './finance'
import { generateJobOffers } from './jobs'
import { chooseBench, repairLineup } from './lineup'
import { createMatch, runToEnd, toResult, type MatchSide, type MatchState } from './match'
import { aiPreContracts } from './precontract'
import { payPromotionBonus } from './sponsors'
import { computeTransition } from './promotion'
import { leagueById, leagueOf, newsItem, playerName, squadOf, teamById, userLeague, winterBreak } from './query'
import { advanceLeague } from './quicksim'
import { createRng, hashSeed, type Rng } from './rng'
import { expectedPoints, LAST_PLACE_GOAL, leagueTable, tablePlace } from './table'
import { deliverScoutReports } from './scouting'
import { applyMatchFitness, recoverLeague, refreshAll, WEEK_RECOVERY } from './fitness'
import { addGrade, matchGrades, minutesPlayed } from './grades'
import { recordDevelopment } from './development'
import { applyMatchMorale, settleMorale, type MoraleMatch } from './morale'
import { resolvePromises, schedulePress, type PromiseMatch } from './press'
import { aiMarket, closeRumors, rumorsDue, spreadRumors } from './market'
import { boardEtatCheck } from './etat'
import { coCohesion, keeperBoost, keeperNews, keeperTraining, payStaff, physioDuration, physioInjury, staffLevel } from './staff'
import { ownTopScorer, playerOfMatchday, recordAllTime, recordUserMatch, teamOfSeason, type PlayedMatch } from './stats'
import { applyTraining, trainingMods, trainingNews } from './training'
import { closeWindow, generateIncomingOffers } from './transfers'
import { advanceYouth, trialMatchday, youthIdsOf } from './youth'
import { playEndrunde, playYouthCups } from './youthcups'
import { fanCrowdFactor, fansAfterLeagueMatch } from './fans'
import { coachesMatchday, coachesSeasonEnd, replaceUser } from './coaches'
import { internationalBreak, isBreakRound, playTournament } from './nations'
import { triggerClauses } from './clauses'
import { checkLicense, licenseDeadline, settleDebt } from './license'
import { loanReminders, loanReports } from './loans'
import { bookShopSales, trainingStage } from './facilities'
import { FIXED_DOWN, levelDef, LOWEST_LEVEL, POOL_EXTERN, teamRating } from './world'
import { ensureContract, extendIfExpiring, payCoachBonuses, paySeverance } from './coachcontract'
import { payDividends, privateMatchday } from './privatelife'
import { announceDerby, derbyCrowd } from './rivals'
import { advanceSecond } from './second'
import { abroadMatchday } from './abroad'
import { boardAfterMatch, checkScenario, DIFFICULTY_FORM, difficultyOf } from './scenarios'

// ---------------------------------------------------------------- Abfragen

export { playerName, seasonRounds, squadOf, teamById, userLeague, winterBreak } from './query'
export { compareRows, computeTable, emptyRow, expectedPoints, leagueTable, tablePlace } from './table'

/** Der nächste (noch nicht gespielte) Spieltag der eigenen Liga oder undefined nach Saisonende */
export function nextMatchday(state: Pick<GameState, 'leagues' | 'teams' | 'userTeamId'>): Match[] | undefined {
  const league = userLeague(state)
  return league.matchdays[league.played]
}

/** Nächstes Ligaspiel eines Teams der eigenen Liga */
export function nextMatchFor(state: GameState, teamId: string): Match | undefined {
  return nextMatchday(state)?.find((m) => m.homeId === teamId || m.awayId === teamId)
}

/** Alle gespielten Ligaspiele eines Teams, neueste zuletzt */
export function playedMatchesOf(state: Pick<GameState, 'leagues' | 'teams'>, teamId: string): Match[] {
  const league = leagueOf(state, teamId)
  if (!league) return []
  return league.matchdays.flat().filter((m) => m.result && (m.homeId === teamId || m.awayId === teamId))
}

/** Ergebnis aus Sicht eines Teams */
export function outcomeFor(m: Match, teamId: string): 'S' | 'U' | 'N' | null {
  if (!m.result) return null
  const own = m.homeId === teamId ? m.result.homeGoals : m.result.awayGoals
  const opp = m.homeId === teamId ? m.result.awayGoals : m.result.homeGoals
  return own > opp ? 'S' : own === opp ? 'U' : 'N'
}

export interface ScorerRow {
  player: Player
  team: Team | null
  goals: number
  assists: number
}

/** Torschützenliste der eigenen Liga (nur dort gibt es Spieler) */
export function topScorers(state: Pick<GameState, 'players' | 'teams' | 'leagues' | 'userTeamId'>, limit = 15): ScorerRow[] {
  const ids = new Set(userLeague(state).teamIds)
  return Object.values(state.players)
    .filter((p) => p.stats.goals > 0 && (p.teamId === null || ids.has(p.teamId)))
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

/** Stärke eines Vereins (Kader oder gespeicherter Wert) */
export function teamStrength(state: Pick<GameState, 'players' | 'teams'>, teamId: string): number {
  return teamRating(state, teamId)
}

/** Letzter Platz, der sicher den Klassenerhalt bedeutet */
export function safePlace(level: number, size: number): number {
  if (level >= LOWEST_LEVEL) return size - 1
  return size - FIXED_DOWN[level] - (level <= 2 ? 1 : 0)
}

/** Saisonziel des Vorstands nach dem Stärke-Rang in der eigenen Liga */
export function objectiveFor(state: Pick<GameState, 'players' | 'teams' | 'leagues'>, teamId: string): Objective {
  const league = leagueOf(state, teamId)
  if (!league) return { targetPlace: 1, label: 'Gute Saison', kind: 'platz' }
  const size = league.teamIds.length
  const ranking = league.teamIds
    .map((id) => ({ id, s: teamRating(state, id) + teamById(state, id).reputation * 0.1 }))
    .sort((a, b) => b.s - a.s)
  const rank = ranking.findIndex((r) => r.id === teamId) + 1
  const def = levelDef(league.level)
  const top = Math.max(3, Math.round(size * 0.2))
  const half = Math.floor(size / 2)
  const mid = Math.round(size * 0.7)
  const safe = safePlace(league.level, size)
  if (rank <= 1) {
    if (league.level === 1) return { targetPlace: 1, label: 'Meisterschaft', kind: 'titel' }
    return { targetPlace: Math.max(1, def.up), label: 'Aufstieg', kind: 'aufstieg' }
  }
  if (rank <= top) return { targetPlace: top, label: `Oben mitspielen (Platz 1 bis ${top})`, kind: 'platz' }
  if (rank <= half) return { targetPlace: half, label: 'Obere Tabellenhälfte', kind: 'platz' }
  if (rank <= mid && mid < safe) return { targetPlace: mid, label: 'Sicheres Mittelfeld', kind: 'platz' }
  if (league.level >= LOWEST_LEVEL) return { targetPlace: safe, label: LAST_PLACE_GOAL, kind: 'platz' }
  return { targetPlace: safe, label: `Klassenerhalt (Platz ${safe})`, kind: 'klassenerhalt' }
}

/** Vorstandsvertrauen nach einem Spiel: Punkte gemessen an der Erwartung */
export function confidenceAfterMatch(confidence: number, points: number, objective: Objective, size: number, rounds: number): number {
  // In langen Saisons zählt das einzelne Spiel etwas weniger
  const delta = (points - expectedPoints(objective, size)) * 3 * Math.sqrt(18 / rounds)
  return Math.max(0, Math.min(100, Math.round(confidence + delta)))
}

/** Entlassung während der Saison: Vertrauen aufgebraucht und weit hinter dem Ziel */
export function sackedMidSeason(confidence: number, played: number, rounds: number, place: number, size: number, objective: Objective): boolean {
  return played >= Math.floor(rounds / 2) && played < rounds && confidence <= 10 && place >= Math.min(size, objective.targetPlace + 3)
}

/** Ziel klar verfehlt → Entlassung */
export function objectiveFailedBadly(objective: Objective, place: number, size: number): boolean {
  return place >= Math.min(size, objective.targetPlace + 3)
}

/** Saisonziel erreicht? Aufstieg zählt immer, Abstieg nie. */
export function objectiveMet(objective: Objective, place: number, move: 'auf' | 'ab' | null | undefined): boolean {
  if (move === 'auf') return true
  if (move === 'ab') return false
  return place <= objective.targetPlace || objective.kind === 'klassenerhalt'
}

// ---------------------------------------------------------------- Spieltag

export function matchSeed(state: GameState, match: { id: string }): number {
  return hashSeed(`${state.seed}:${state.season.number}:${match.id}`)
}

/** Voraussichtlicher Spielstil eines KI-Gegners gegen den eigenen Verein */
export function expectedStyle(state: GameState, opponentId: string, opponentIsHome: boolean): PlayStyle {
  return aiStyle(teamRating(state, opponentId), teamRating(state, state.userTeamId), opponentIsHome)
}

/** Stellt eine Mannschaft für ein Spiel zusammen (KI oder eigener Verein). */
export function buildMatchSide(state: GameState, teamId: string, opponentId: string, isHome: boolean, rng: Rng, guests?: Player[]): MatchSide {
  const team = teamById(state, teamId)
  const squad = guests ?? squadOf(state, teamId)
  if (teamId === state.userTeamId && !state.gameOver) {
    const lineup = repairLineup(team.lineup, team.tactics.formation, squad)
    const mods = trainingMods(state.training)
    // Trainerstab: Co-Trainer, Torwarttrainer, Physiotherapeut
    mods.cohesion = (mods.cohesion ?? 1) * coCohesion(staffLevel(state, 'co'))
    mods.keeper = (mods.keeper ?? 1) * keeperBoost(staffLevel(state, 'torwart'))
    mods.injury = (mods.injury ?? 1) * physioInjury(staffLevel(state, 'physio')) * trainingStage(state).injury
    // Volles Haus trägt die Mannschaft
    if (isHome && fullHouse(state, teamId, opponentId)) mods.cohesion = (mods.cohesion ?? 1) * FULL_HOUSE_BONUS
    // Schwierigkeitsgrad
    mods.cohesion = (mods.cohesion ?? 1) * DIFFICULTY_FORM[difficultyOf(state)]
    return { teamId, tactics: team.tactics, lineup, bench: chooseBench(squad, lineup), players: squad, mods, ...(team.roles ? { roles: team.roles } : {}) }
  }
  const tactics = aiTactics(squad, squadStrength(squad), teamRating(state, opponentId), isHome, rng)
  const { lineup, bench } = aiLineup(squad, tactics)
  return { teamId, tactics, lineup, bench, players: squad }
}

export interface MatchdayStates {
  /** Spiel-ID → Zustand */
  states: Record<string, MatchState>
  userMatchId: string | null
}

/**
 * Bereitet alle Spiele des nächsten Spieltags der eigenen Liga vor. Im eigenen
 * Spiel wechselt der Co-Trainer nicht automatisch (das macht der Spieler im Live-Modus).
 */
export function createMatchdayStates(state: GameState, userAutoSubs = false): MatchdayStates {
  const md = nextMatchday(state)
  const states: Record<string, MatchState> = {}
  let userMatchId: string | null = null
  if (!md) return { states, userMatchId }
  for (const m of md) {
    if (m.homeId === state.userTeamId || m.awayId === state.userTeamId) userMatchId = m.id
    states[m.id] = createMatchState(state, m, userAutoSubs)
  }
  return { states, userMatchId }
}

/** Bereitet eine Ligapartie vor; der eigene Verein wechselt nur mit `userAutoSubs` automatisch. */
export function createMatchState(state: GameState, m: Match, userAutoSubs = false): MatchState {
  const seed = matchSeed(state, m)
  const rng = createRng(seed ^ 0x5bd1e995)
  const home = buildMatchSide(state, m.homeId, m.awayId, true, rng)
  const away = buildMatchSide(state, m.awayId, m.homeId, false, rng)
  const isUser = m.homeId === state.userTeamId || m.awayId === state.userTeamId
  return createMatch(home, away, seed, {
    autoSubsHome: !(isUser && m.homeId === state.userTeamId) || userAutoSubs,
    autoSubsAway: !(isUser && m.awayId === state.userTeamId) || userAutoSubs,
  })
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

export { newsItem }

/** Zuschauerzahl eines Heimspiels */
export function attendanceFor(state: GameState, home: Team, away: Team, rng: Rng, boost = 1): number {
  const league = leagueOf(state, home.id)
  const size = league?.teamIds.length ?? 18
  const place = (league && league.played > 0 && tablePlace(state, home.id)) || size / 2
  // Nachfrage (mit Preis des Gastgebers) schwankt etwas; mehr als das Stadion fasst, kommen nicht
  const demand = expectedAttendance(home, league?.level ?? 4, { place, size, awayRep: away.reputation, price: ticketFactor(state, home.id), capacity: Infinity })
  const derby = derbyCrowd(state, home.id, away.id)
  const fans = Math.min(usableCapacity(state, home), demand * boost * derby * fanCrowdFactor(state, home.id) * Math.max(0.5, 1 + rng.normal(0, 0.08)))
  return fans >= 1000 ? Math.round(fans / 10) * 10 : Math.round(fans)
}

/**
 * Übernimmt die fertigen Spiele eines Spieltags in den Spielstand:
 * Ergebnisse, Statistiken, Karten, Sperren, Verletzungen, Form.
 * Nicht übergebene Spiele werden simuliert. Alle anderen Ligen laufen mit.
 */
export function playMatchday(prev: GameState, finished: Record<string, MatchState> = {}): GameState {
  if (prev.seasonEnded || prev.gameOver || !nextMatchday(prev)) return prev
  const state = structuredClone(prev)
  const rng = createRng(state.rngState)
  advance(state, finished, rng)
  checkScenario(state)
  unlockAchievements(state)
  state.rngState = rng.getState()
  return state
}

/** Ein Spieltag der eigenen Liga mit der Match-Engine (verändert state) */
function playUserMatchday(state: GameState, md: Match[], finished: Record<string, MatchState>, rng: Rng): void {
  const league = userLeague(state)
  const size = league.teamIds.length
  const rounds = league.matchdays.length
  const prepared = createMatchdayStates(state, true)
  const managing = !state.gameOver
  const teamIds = new Set(league.teamIds)

  // Wer am Spieltag bereits gesperrt/verletzt war, hat ein Spiel abgesessen
  for (const p of Object.values(state.players)) {
    if (p.teamId === null || !teamIds.has(p.teamId)) continue
    if (p.suspendedMatches > 0) p.suspendedMatches--
    if (p.injuredMatches > 0) p.injuredMatches--
  }
  const playedIds = new Set<string>()
  const games: PlayedMatch[] = []
  let userGame: (MoraleMatch & PromiseMatch) | null = null

  for (const m of md) {
    const ms = finished[m.id]?.finished ? finished[m.id] : runToEnd(prepared.states[m.id])
    const home = teamById(state, m.homeId)
    const away = teamById(state, m.awayId)
    const res = toResult(ms, attendanceFor(state, home, away, rng))
    const isUser = m.homeId === state.userTeamId || m.awayId === state.userTeamId
    const grades = matchGrades(ms)
    applyMatchFitness(state, ms)
    applyMatchFinances(state, home.id, away.id, res.homeGoals, res.awayGoals, res.attendance)
    if (home.id === state.userTeamId) bookShopSales(state, away.shortName)
    m.result = {
      homeGoals: res.homeGoals,
      awayGoals: res.awayGoals,
      events: isUser ? res.events : compactEvents(res.events),
      stats: res.stats,
      attendance: res.attendance,
      ...(isUser ? { grades } : {}),
    }

    games.push({ match: m, played: res.played, events: res.events, grades })

    if (isUser && managing) {
      const atHome = m.homeId === state.userTeamId
      recordUserMatch(state, {
        own: atHome ? res.homeGoals : res.awayGoals,
        opp: atHome ? res.awayGoals : res.homeGoals,
        opponentId: atHome ? away.id : home.id,
        comp: league.name,
        league: true,
        home: atHome,
        side: atHome ? 'home' : 'away',
        events: res.events,
        attendance: atHome ? res.attendance : undefined,
        soldOut: atHome && res.attendance >= home.stadium.capacity * SOLD_OUT,
      })
      const o = outcomeFor(m, state.userTeamId)
      const minutes = minutesPlayed(ms)
      userGame = { minutes, grades, outcome: o!, opponentId: atHome ? away.id : home.id, matchday: league.played + 1 }
      const before = state.boardConfidence
      state.boardConfidence = boardAfterMatch(state, before, confidenceAfterMatch(before, o === 'S' ? 3 : o === 'U' ? 1 : 0, state.season.objective, size, rounds))
      fansAfterLeagueMatch(state, {
        own: atHome ? res.homeGoals : res.awayGoals,
        opp: atHome ? res.awayGoals : res.homeGoals,
        opponentId: atHome ? away.id : home.id,
        home: atHome,
      })
      if (before >= 30 && state.boardConfidence < 30) {
        state.news.push(newsItem(state, 'Der Vorstand ist unzufrieden mit den Ergebnissen. Es muss sich etwas ändern.', 'vorstand'))
      }
    }

    const sides = [
      { team: home, played: res.played[0] },
      { team: away, played: res.played[1] },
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
        if (grades[id] !== undefined) addGrade(p.stats, grades[id])
        p.form = updateForm(p.form, outcome, goals, assists, red, rng)
      }
    }
    applyCards(state, res.events, rng)
  }

  // Stimmung im Kader und Ankündigungen aus der Pressekonferenz
  if (userGame) {
    applyMatchMorale(state, userGame)
    resolvePromises(state, userGame)
  }

  // Spieler des Spieltags
  const best = playerOfMatchday(state, games, md[0]?.matchday ?? league.played + 1)
  if (best) {
    state.potm.push(best)
    if (managing && best.teamId === state.userTeamId) state.stats.ownPotm++
  }

  // Spieler ohne Einsatz: Form pendelt langsam zur Mitte
  for (const p of Object.values(state.players)) {
    if (p.teamId === null || !teamIds.has(p.teamId) || playedIds.has(p.id)) continue
    if (rng.chance(0.15)) p.form = clampForm(p.form + Math.sign(5.5 - p.form))
  }

  // Trainingswoche bis zum nächsten Spieltag
  if (managing) {
    const text = trainingNews(applyTraining(state, rng), youthIdsOf(state.userTeamId))
    if (text) state.news.push(newsItem(state, text, 'info'))
    const keepers = keeperNews(keeperTraining(state, rng))
    if (keepers) state.news.push(newsItem(state, keepers, 'info'))
    payStaff(state)
    recordDevelopment(state, league.played + 1, userGame?.grades)
    // Der Vorstand prüft Gehalts- und Transferrahmen des Kaderetats
    const etat = boardEtatCheck(state)
    if (etat) state.news.push(newsItem(state, etat, 'vorstand'))
  }
  recoverLeague(state, WEEK_RECOVERY)

  // Aufstellung des eigenen Vereins reparieren (Verletzte/Gesperrte raus)
  const user = teamById(state, state.userTeamId)
  user.lineup = repairLineup(user.lineup, user.tactics.formation, squadOf(state, user.id))
}

/** Karten, Sperren und Verletzungen aus den Ereignissen eines Spiels */
export function applyCards(state: GameState, events: MatchEvent[], rng: Rng): void {
  const managing = !state.gameOver
  for (const e of events) {
    if (!e.playerId || !e.side) continue
    const p = state.players[e.playerId]
    if (!p) continue
    const own = managing && p.teamId === state.userTeamId
    if (e.type === 'yellow') {
      p.stats.yellow++
      p.yellowCount++
      if (p.yellowCount >= 5) {
        p.yellowCount = 0
        p.suspendedMatches += 1
        if (own) state.news.push(newsItem(state, `${playerName(p)} ist nach der 5. Gelben Karte für ein Spiel gesperrt.`, 'sperre'))
      }
    } else if (e.type === 'secondYellow') {
      p.stats.red++
      p.suspendedMatches += 1
      if (own) state.news.push(newsItem(state, `${playerName(p)} sah Gelb-Rot und fehlt im nächsten Spiel.`, 'sperre'))
    } else if (e.type === 'red') {
      p.stats.red++
      const games = rng.int(2, 3)
      p.suspendedMatches += games
      if (own) state.news.push(newsItem(state, `${playerName(p)} wurde nach der Roten Karte für ${games} Spiele gesperrt.`, 'sperre'))
    } else if (e.type === 'injury') {
      const raw = rng.weighted([1, 2, 3, 4, 6, 9], (g) => (g <= 2 ? 4 : g <= 4 ? 2 : 1))
      // Physiotherapeut und Sportmedizin der Akademie (junge Spieler) verkürzen die Ausfallzeit
      const games = own ? medicalDuration(physioDuration(raw, staffLevel(state, 'physio')), p.age, hasDept(state, 'medizin')) : raw
      p.injuredMatches = Math.max(p.injuredMatches, games)
      if (own) {
        state.news.push(newsItem(state, `${playerName(p)} hat sich verletzt und fällt ${games === 1 ? 'ein Spiel' : `${games} Spiele`} aus.`, 'verletzung'))
      }
    }
  }
}

/** Alle anderen Ligen im gleichen Verhältnis mitlaufen lassen */
export function syncOtherLeagues(state: GameState, rng: Rng): void {
  const own = userLeague(state)
  const rounds = own.matchdays.length
  for (const l of state.leagues) {
    if (l.id === own.id) continue
    const target = own.played >= rounds ? l.matchdays.length : Math.round((own.played * l.matchdays.length) / rounds)
    if (l.kind === 'jugend') advanceYouth(state, l, target, rng)
    else if (l.kind === 'u23') advanceSecond(state, l, target)
    else advanceLeague(state, l, target, rng)
  }
}

/** Ein kompletter Spieltag (verändert state) */
export function advance(state: GameState, finished: Record<string, MatchState>, rng: Rng): void {
  const league = userLeague(state)
  const md = league.matchdays[league.played]
  if (!md || state.seasonEnded) return
  // Fällige Pokalrunden zuerst; ein eigenes Pokalspiel ist ein eigener Schritt
  if (playDueCups(state, finished, rng)) return
  if (playDueEuro(state, finished, rng)) return
  const firstNews = state.news.length
  state.press = null
  const signed = ensureSponsor(state)
  if (signed) state.news.push(newsItem(state, signed, 'vorstand'))
  playUserMatchday(state, md, finished, rng)
  const wb = winterBreak(state)
  // Transferfenster schließt mit dem Anpfiff dieses Spieltags
  if (league.played === 0 || league.played === wb) {
    closeWindow(state)
    closeRumors(state)
  }
  league.played++
  state.season.played = league.played
  // Privatleben: Gehalt, Mieten, Kurse
  privateMatchday(state, state.gameOver ? 0 : ensureContract(state).salary)
  if (!state.gameOver) {
    const built = progressBuild(state)
    if (built) state.news.push(newsItem(state, built, 'info'))
  }
  // Verbindlichkeiten tilgen, in den Profiligen droht bei hoher Verschuldung die Insolvenz
  if (!state.gameOver) settleDebt(state)
  // Meldungen aus den Spielen tragen die Nummer dieses Spieltags
  for (const n of state.news.slice(firstNews)) n.matchday = league.played
  syncOtherLeagues(state, rng)
  for (const text of playYouthCups(state)) state.news.push(newsItem(state, text, 'info'))
  announceDerby(state)
  coachesMatchday(state, rng)
  if (!state.gameOver) deliverScoutReports(state)
  abroadMatchday(state)
  if (isBreakRound(state)) internationalBreak(state)
  if (league.played === wb) {
    refreshAll(state)
    if (!state.gameOver) settleMorale(state, 0.25)
  }
  if (league.played === wb && !state.gameOver) {
    state.news.push(newsItem(state, `Winterpause: Das Transferfenster ist bis zum ${wb + 1}. Spieltag geöffnet. Die Spieler sind wieder frisch.`, 'info'))
    for (const text of loanReports(state)) state.news.push(newsItem(state, text, 'transfer'))
    generateIncomingOffers(state, undefined, rng)
  }
  // Winterfenster der KI-Vereine
  if (league.played === wb) {
    licenseDeadline(state)
    aiMarket(state, rng)
    for (const text of triggerClauses(state)) state.news.push(newsItem(state, text, 'transfer'))
  }
  if (rumorsDue(state)) spreadRumors(state, rng)
  // Ab der Winterpause: Vorabverträge der KI für eigene Auslaufende
  if (league.played < league.matchdays.length) aiPreContracts(state)
  for (const text of trialMatchday(state)) state.news.push(newsItem(state, text, 'transfer'))
  if (league.played >= league.matchdays.length) {
    endSeason(state, rng)
    return
  }
  const size = league.teamIds.length
  if (!state.gameOver && sackedMidSeason(state.boardConfidence, league.played, league.matchdays.length, tablePlace(state, state.userTeamId), size, state.season.objective)) {
    dismissMidSeason(state, rng)
    return
  }
  if (!state.gameOver) schedulePress(state, rng)
}

/** Entlassung während der Saison: Die Saison wird ohne dich zu Ende gespielt. */
function dismissMidSeason(state: GameState, rng: Rng): void {
  state.news.push(newsItem(state, 'Der Vorstand hat die Geduld verloren und trennt sich mit sofortiger Wirkung von dir.', 'vorstand'))
  const severance = paySeverance(state)
  if (severance) state.news.push(newsItem(state, severance, 'vorstand'))
  state.gameOver = true
  state.season.sackedAt = state.season.played
  replaceUser(state, state.userTeamId, rng)
  closeWindow(state)
  while (!state.seasonEnded) advance(state, {}, rng)
}

/** Saisonabschluss: restliche Ligen, Auf- und Abstieg, Zielprüfung, Jobangebote */
export function endSeason(state: GameState, rng: Rng): void {
  for (const l of state.leagues) {
    if (l.kind === 'jugend') advanceYouth(state, l, l.matchdays.length, rng)
    else if (l.kind === 'u23') advanceSecond(state, l, l.matchdays.length)
    else advanceLeague(state, l, l.matchdays.length, rng)
  }
  // Jugend: restliche Pokalrunden, dann die Endrunden um die Meisterschaft
  for (const text of [...playYouthCups(state, Infinity), ...playEndrunde(state)]) state.news.push(newsItem(state, text, 'info'))
  finishCups(state, rng)
  finishEuro(state, rng)
  recordAllTime(state)
  const transition = computeTransition(state, rng)
  // Lizenzprüfung für die neue Saison (kann den Verein eine Klasse tiefer schicken)
  checkLicense(state, transition)
  state.transition = transition
  const summary = seasonSummary(state, transition)
  state.history.push(summary)
  state.seasonEnded = true
  const dividends = payDividends(state)
  if (dividends) state.news.push(newsItem(state, dividends, 'info'))
  // Neuzugänge zählen ab jetzt für die kommende Saison (Sommer- und Winterpause)
  state.stats.seasonSignings = 0
  coachesSeasonEnd(state, transition, rng)
  if (!state.gameOver) loanReminders(state)
  playTournament(state)
  const user = teamById(state, state.userTeamId)
  const target = transition.moves[user.id]
  const nextLeague = target ? leagueById(state, target) : undefined

  if (state.gameOver) {
    summary.dismissed = true
    state.jobOffers = generateJobOffers(state, 'entlassen', rng)
    return
  }
  if (transition.userMove === 'auf' && nextLeague) {
    state.news.push(newsItem(state, `Aufstieg! ${user.name} spielt in der nächsten Saison in der ${nextLeague.name}.`, 'vorstand'))
  } else if (transition.userMove === 'ab' && nextLeague) {
    state.news.push(newsItem(state, `Abstieg: ${user.name} muss in die ${nextLeague.name}.`, 'vorstand'))
  }
  if (target === POOL_EXTERN) {
    const severance = paySeverance(state)
    if (severance) state.news.push(newsItem(state, severance, 'vorstand'))
    state.gameOver = true
    summary.dismissed = true
    state.news.push(newsItem(state, `${user.name} steigt in eine andere Regionalliga ab – dein Vertrag wird nicht verlängert.`, 'vorstand'))
    state.jobOffers = generateJobOffers(state, 'entlassen', rng)
    return
  }
  const size = userLeague(state).teamIds.length
  const goalBonus = payGoalBonus(state, summary.objectiveMet)
  if (goalBonus) state.news.push(newsItem(state, goalBonus, 'info'))
  const promoBonus = payPromotionBonus(state, transition.userMove === 'auf')
  if (promoBonus) state.news.push(newsItem(state, promoBonus, 'info'))
  for (const text of payCoachBonuses(state, summary, transition.userMove === 'auf')) state.news.push(newsItem(state, text, 'info'))
  if (summary.objectiveMet) {
    state.boardConfidence = Math.min(100, state.boardConfidence + 15)
    state.news.push(newsItem(state, `Saisonziel erreicht: Platz ${summary.place}. Der Vorstand ist zufrieden.`, 'vorstand'))
    state.jobOffers = generateJobOffers(state, 'erfolg', rng)
  } else if (objectiveFailedBadly(summary.objective, summary.place, size) || state.boardConfidence < 25) {
    state.gameOver = true
    summary.dismissed = true
    state.news.push(newsItem(state, `Saisonziel klar verfehlt (Platz ${summary.place}). Der Vorstand trennt sich von dir.`, 'vorstand'))
    const severance = paySeverance(state)
    if (severance) state.news.push(newsItem(state, severance, 'vorstand'))
    state.jobOffers = generateJobOffers(state, 'entlassen', rng)
  } else {
    state.boardConfidence = Math.max(0, state.boardConfidence - 15)
    state.news.push(newsItem(state, `Saisonziel knapp verfehlt (Platz ${summary.place}). Der Vorstand erwartet eine Steigerung.`, 'vorstand'))
    state.jobOffers = []
  }
  const extended = extendIfExpiring(state)
  if (extended) state.news.push(newsItem(state, extended, 'vorstand'))
}

export function seasonSummary(state: GameState, transition: Transition | null = state.transition): SeasonSummary {
  const league = userLeague(state)
  const table = leagueTable(state, league)
  const place = table.findIndex((r) => r.teamId === state.userTeamId) + 1
  const row = table[place - 1]
  const top = topScorers(state, 1)[0]
  const objective = state.season.objective
  const move = transition?.userMove ?? null
  return {
    season: state.season.number,
    label: state.season.label,
    league: league.name,
    level: league.level,
    teamId: state.userTeamId,
    place,
    points: row.points,
    goalsFor: row.goalsFor,
    goalsAgainst: row.goalsAgainst,
    champion: teamById(state, table[0].teamId).name,
    topScorer: top ? { name: playerName(top.player), team: top.team?.name ?? '', goals: top.goals } : null,
    objective,
    objectiveMet: objectiveMet(objective, place, move),
    move,
    cup: cupResultText(state),
    euro: euroResultText(state),
    dismissedAt: state.season.sackedAt,
    teamOfSeason: teamOfSeason(state),
    ownTopScorer: ownTopScorer(state),
  }
}

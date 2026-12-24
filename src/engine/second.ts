// Eigene zweite Mannschaft (U23): Brücke zwischen U19 und Profis.
//
// U23-Spieler bleiben Spieler des Vereins (Vertrag, Gehalt, Verkauf wie bei
// Profis), gehören aber nicht zum Profikader: squadOf() lässt sie weg, sie zählen
// nicht zur Kadergrenze und stehen nicht in der Aufstellung. Markiert sind sie mit
// `Player.u23 = Vereins-ID`. Die U23 spielt in einer eigenen Runde mit den
// zweiten Mannschaften der Vereine aus der eigenen Liga, spielstärkemäßig
// zwischen U19 und Profis. Wer in der U23 regelmäßig spielt, entwickelt sich besser.
// Eigener Zufall (`u23:…`), damit der Spielverlauf der Profis unberührt bleibt.
import type { GameState, League, MatchEvent, Player, SecondStats, Team } from '../types'
import { unlockAchievements } from './achievements'
import { shiftFans } from './fans'
import { book } from './finance'
import { generateSchedule, type IdSource } from './generator'
import { isAvailable, repairLineup } from './lineup'
import { changeMorale, squadRoles } from './morale'
import { leagueTable } from './table'
import { newsItem, playerName, squadOf, teamById, userLeague } from './query'
import { quickScore } from './quicksim'
import { createRng, type Rng } from './rng'
import { MAX_SQUAD, MIN_SQUAD, nextShirt, type TransferResult } from './transfers'
import { formatMoney, roundMoney } from './value'
import { levelMean } from './world'
import { clubBaseName, youthLevelStrength } from './youth'
import { addMilestone } from './milestones'

export const U23_LEAGUE_ID = 'u23'
/** Teams in der U23-Runde */
export const U23_LEAGUE_SIZE = 10
/** Höchstzahl Spieler in der U23 */
export const U23_MAX = 24 // auch in youth.ts (promoteYouth)
/** U23-Alter: älter ist „überaltert“ */
export const U23_AGE = 23
/** so viele Überaltete dürfen in der U23 spielen */
export const U23_OVERAGE = 3
/** Gründung: Anteil der Wirtschaftskraft (inklusive erster Saison) */
export const FOUND_SHARE = 0.04
/** Spielbetrieb je Saison: Anteil der Wirtschaftskraft */
export const RUN_SHARE = 0.025
/** ab so vielen U23-Einsätzen zählt ein Spieler als Stammspieler (wie bei den Profis) */
export const U23_REGULAR = 9
/** Chance auf +1 Stärke für junge Stammspieler der U23 (Spielpraxis) */
export const U23_PRACTICE_CHANCE = 0.35
/** Klassen, die die U23 unter der ersten Mannschaft spielt */
export const U23_GAP = 2

const MIN_FEE = 2_000

/** ID der U23 eines Vereins */
export function secondIdOf(clubId: string): string {
  return `${clubId}-u23`
}

/** Hat der eigene Verein eine U23? */
export function secondOf(state: Pick<GameState, 'second' | 'userTeamId' | 'gameOver'>): GameState['second'] | undefined {
  const s = state.second
  return s && s.clubId === state.userTeamId && !state.gameOver ? s : undefined
}

/** Spieler der eigenen U23 */
export function secondSquad(state: Pick<GameState, 'players' | 'userTeamId'>): Player[] {
  const id = state.userTeamId
  return Object.values(state.players).filter((p) => p.teamId === id && p.u23 === id)
}

export function secondTeam(state: Pick<GameState, 'teams' | 'userTeamId'>): Team | undefined {
  return state.teams.find((t) => t.id === secondIdOf(state.userTeamId))
}

export function secondLeague(state: Pick<GameState, 'leagues'>): League | undefined {
  return state.leagues.find((l) => l.id === U23_LEAGUE_ID)
}

export function secondStatsOf(state: Pick<GameState, 'second'>, id: string): SecondStats {
  return state.second?.stats[id] ?? { apps: 0, goals: 0, assists: 0 }
}

/**
 * Typische Stärke der U23-Teams zu einer ersten Mannschaft dieser Spielklasse:
 * zwischen U19 und Profis (in der Bundesliga etwa 3.-Liga-Niveau, ganz unten
 * kaum schwächer als die erste Mannschaft)
 */
export function secondStrength(level: number): number {
  const base = levelMean(level)
  return base - (base - 10) * 0.25
}

export function foundCost(team: Pick<Team, 'economy'>): number {
  return roundMoney(Math.max(MIN_FEE * 2, team.economy * FOUND_SHARE))
}

export function runningCost(team: Pick<Team, 'economy'>): number {
  return roundMoney(Math.max(MIN_FEE, team.economy * RUN_SHARE))
}

export function overage(state: Pick<GameState, 'players' | 'userTeamId'>): number {
  return secondSquad(state).filter((p) => p.age > U23_AGE).length
}

/**
 * Stärke der eigenen U23: die besten verfügbaren elf (ein Torwart); fehlende
 * Plätze füllen Aushilfen aus der U19.
 */
export function secondRating(state: GameState): number {
  const squad = secondSquad(state)
    .filter(isAvailable)
    .sort((a, b) => b.strength - a.strength)
  const fill = youthLevelStrength(userLeague(state).level)
  const keeper = squad.find((p) => p.position === 'TW')
  const field = squad.filter((p) => p !== keeper).slice(0, 10)
  const values = [keeper?.strength ?? fill, ...field.map((p) => p.strength)]
  while (values.length < 11) values.push(fill)
  return values.reduce((s, v) => s + v, 0) / values.length
}

function copyTeam(club: Team, rating: number): Team {
  const t: Team = {
    ...structuredClone(club),
    id: secondIdOf(club.id),
    name: `${clubBaseName(club.name)} U23`,
    // kurz ohne Zusatz: In der U23-Runde spielen nur zweite Mannschaften
    shortName: clubBaseName(club.shortName),
    youthOf: club.id,
    reserve: false,
    rating: Math.round(rating),
    lineup: [],
    balance: 0,
    economy: 0,
    stadium: { name: `Nebenplatz ${clubBaseName(club.shortName)}`, capacity: 1500 },
  }
  delete t.ageGroup
  return t
}

/** U23-Runde und ihre Teams entfernen (nicht die Spieler) */
function dropLeague(state: GameState): void {
  const league = secondLeague(state)
  if (!league) return
  const ids = new Set(league.teamIds)
  state.teams = state.teams.filter((t) => !ids.has(t.id))
  state.leagues = state.leagues.filter((l) => l.id !== U23_LEAGUE_ID)
}

/**
 * U23-Runde für die laufende Saison anlegen: eigene U23 und die zweiten
 * Mannschaften der Vereine aus der eigenen Liga.
 */
export function setupSecond(state: GameState, ids: IdSource): string[] {
  const s = secondOf(state)
  if (!s) return []
  dropLeague(state)
  const rng = createRng(`u23:${state.seed}:${state.season.number}`)
  const club = teamById(state, s.clubId)
  const own = userLeague(state)
  const typical = secondStrength(own.level)
  const seen = new Set([clubBaseName(club.shortName)])
  const clubs = rng
    .shuffle(state.teams.filter((t) => t.leagueId === club.leagueId && t.id !== club.id && !t.reserve && !t.youthOf && !t.country))
    .filter((t) => {
      const base = clubBaseName(t.shortName)
      if (seen.has(base)) return false
      seen.add(base)
      return true
    })
    .slice(0, U23_LEAGUE_SIZE - 1)
  if ((clubs.length + 1) % 2 !== 0) clubs.pop()
  const ownTeam = copyTeam(club, typical)
  const rivals = clubs.map((c) => copyTeam(c, typical + rng.normal(0, 2.5) + (c.reputation - 50) * 0.04))
  const teams = [ownTeam, ...rivals]
  for (const t of teams) t.leagueId = U23_LEAGUE_ID
  state.teams.push(...teams)
  const league: League = {
    id: U23_LEAGUE_ID,
    level: own.level + U23_GAP,
    name: `U23-Runde ${own.name}`,
    short: 'U23',
    kind: 'u23',
    teamIds: teams.map((t) => t.id),
    matchdays: [],
    played: 0,
  }
  league.matchdays = teams.length >= 2 ? generateSchedule(league.teamIds, rng, ids) : []
  state.leagues.push(league)
  return [`Die U23 spielt in der ${league.name} (${league.matchdays.length} Spieltage).`]
}

/** Spielt die U23-Runde bis zum Spieltag `target` */
export function advanceSecond(state: GameState, league: League, target: number): void {
  const end = Math.min(target, league.matchdays.length)
  if (league.played >= end) return
  const rng = createRng(`u23-spiele:${state.seed}:${state.season.number}:${league.played}`)
  const ownId = state.second ? secondIdOf(state.second.clubId) : ''
  const ratings = new Map(league.teamIds.map((id) => [id, state.teams.find((t) => t.id === id)?.rating ?? 30]))
  if (ratings.has(ownId) && state.second?.clubId === state.userTeamId) ratings.set(ownId, secondRating(state))
  while (league.played < end) {
    for (const m of league.matchdays[league.played]) {
      if (m.result) continue
      const [hg, ag] = quickScore(rng, ratings.get(m.homeId) ?? 30, ratings.get(m.awayId) ?? 30)
      m.result = { homeGoals: hg, awayGoals: ag }
      if ((m.homeId === ownId || m.awayId === ownId) && state.second?.clubId === state.userTeamId) {
        m.result.events = secondMatch(state, m.homeId === ownId, hg, ag, rng)
      }
    }
    league.played++
  }
}

const GOAL_WEIGHT: Record<Player['position'], number> = { ST: 5, FL: 3, OM: 3, ZM: 1.5, AV: 0.6, IV: 0.5, TW: 0 }
const ASSIST_WEIGHT: Record<Player['position'], number> = { ST: 2, FL: 3, OM: 4, ZM: 2.5, AV: 1.5, IV: 0.5, TW: 0.1 }

/** Einsätze, Tore und Vorlagen der eigenen U23 in einem Spiel */
function secondMatch(state: GameState, home: boolean, hg: number, ag: number, rng: Rng): MatchEvent[] {
  const s = state.second!
  const squad = secondSquad(state)
    .filter(isAvailable)
    .sort((a, b) => b.strength - a.strength)
  const keeper = squad.find((p) => p.position === 'TW')
  const field = squad.filter((p) => p !== keeper)
  const played = [...(keeper ? [keeper] : []), ...field.slice(0, 10), ...rng.shuffle(field.slice(10)).slice(0, 3)]
  const line = (p: Player) => (s.stats[p.id] ??= { apps: 0, goals: 0, assists: 0 })
  for (const p of played) line(p).apps++
  const own = home ? hg : ag
  const minutes = Array.from({ length: hg + ag }, () => rng.int(1, 90)).sort((a, b) => a - b)
  const sides = rng.shuffle([...Array(hg).fill('home'), ...Array(ag).fill('away')] as ('home' | 'away')[])
  const score: [number, number] = [0, 0]
  let ownGoals = 0
  return minutes.map((minute, i) => {
    const side = sides[i]
    score[side === 'home' ? 0 : 1]++
    let playerId: string | undefined
    let assistId: string | undefined
    if ((side === 'home') === home && played.length > 0 && ownGoals < own) {
      ownGoals++
      const scorer = rng.weighted(played, (p) => GOAL_WEIGHT[p.position] * Math.max(1, p.strength) + 0.01)
      line(scorer).goals++
      playerId = scorer.id
      const others = played.filter((p) => p !== scorer)
      if (others.length > 0 && rng.chance(0.7)) {
        const a = rng.weighted(others, (p) => ASSIST_WEIGHT[p.position] * Math.max(1, p.strength) + 0.01)
        line(a).assists++
        assistId = a.id
      }
    }
    return { minute, type: 'goal' as const, side, playerId, assistId, score: [score[0], score[1]] as [number, number] }
  })
}

// ---------------------------------------------------------------- Gründen und Auflösen

export function foundBlocker(state: GameState): string | null {
  if (state.gameOver) return 'Ohne Verein keine zweite Mannschaft.'
  if (secondOf(state)) return 'Der Verein hat schon eine U23.'
  const team = teamById(state, state.userTeamId)
  const cost = foundCost(team)
  if (team.balance < cost) return `Für die Gründung fehlt das Geld (${formatMoney(cost)}).`
  return null
}

/** Zweite Mannschaft gründen; vor dem ersten Spieltag spielt sie sofort mit */
export function foundSecond(prev: GameState): TransferResult {
  const blocker = foundBlocker(prev)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const team = teamById(state, state.userTeamId)
  const cost = foundCost(team)
  book(state, team.id, -cost, 'u23', 'Gründung der zweiten Mannschaft (U23)')
  state.second = { clubId: team.id, founded: state.season.number, stats: {}, promoted: [], history: [] }
  const ids: IdSource = { next: (prefix) => `${prefix}${state.nextId++}` }
  const now = userLeague(state).played === 0 && !state.seasonEnded
  const parts = [`${clubBaseName(team.name)} gründet eine zweite Mannschaft (U23) für ${formatMoney(cost)}.`]
  if (now) parts.push(...setupSecond(state, ids))
  else parts.push('Die U23 nimmt zur neuen Saison den Spielbetrieb auf; Spieler kannst du ihr schon jetzt zuteilen.')
  const text = parts.join(' ')
  state.news.push(newsItem(state, text, 'info'))
  addMilestone(state, { kind: 'verein', title: 'Gründung der zweiten Mannschaft (U23)', weight: 2 })
  shiftFans(state, 1, 'Der Verein gründet eine U23')
  unlockAchievements(state)
  return { state, outcome: 'angenommen', message: text }
}

export function disbandBlocker(state: GameState): string | null {
  if (!secondOf(state)) return 'Der Verein hat keine U23.'
  const n = secondSquad(state).length
  if (n > 0) return `Erst alle ${n} Spieler hochziehen oder abgeben.`
  return null
}

export function disbandSecond(prev: GameState): TransferResult {
  const blocker = disbandBlocker(prev)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  dropLeague(state)
  delete state.second
  const text = 'Die zweite Mannschaft wird abgemeldet.'
  state.news.push(newsItem(state, text, 'info'))
  return { state, outcome: 'angenommen', message: text }
}

/** Beim Vereinswechsel: Die U23 bleibt beim alten Verein, ihre Spieler gehen zu dessen Kader zurück */
export function leaveSecond(state: GameState): string | null {
  const s = state.second
  if (!s || s.clubId === state.userTeamId) return null
  for (const p of Object.values(state.players)) if (p.u23) delete p.u23
  dropLeague(state)
  delete state.second
  return 'Die U23 bleibt beim alten Verein.'
}

// ---------------------------------------------------------------- Spieler zuteilen

export function toSecondBlocker(state: GameState, p: Player | undefined): string | null {
  if (!secondOf(state)) return 'Der Verein hat keine U23.'
  if (!p || p.teamId !== state.userTeamId) return 'Nur eigene Spieler.'
  if (p.u23 === state.userTeamId) return `${p.lastName} spielt schon in der U23.`
  if (p.loan && p.loan.fromId !== state.userTeamId) return 'Leihspieler bleiben im Profikader.'
  if (secondSquad(state).length >= U23_MAX) return `Die U23 ist voll (höchstens ${U23_MAX} Spieler).`
  if (p.age > U23_AGE && overage(state) >= U23_OVERAGE) return `In der U23 dürfen höchstens ${U23_OVERAGE} Spieler über ${U23_AGE} spielen.`
  if (squadOf(state, state.userTeamId).length <= MIN_SQUAD) return `Der Profikader braucht mindestens ${MIN_SQUAD} Spieler.`
  return null
}

/** Profi in die U23 schicken (raus aus Kader und Aufstellung) */
export function moveToSecond(prev: GameState, id: string): TransferResult {
  const blocker = toSecondBlocker(prev, prev.players[id])
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const p = state.players[id]
  const role = squadRoles(state, state.userTeamId)[p.id] ?? 'reserve'
  p.u23 = state.userTeamId
  const team = teamById(state, state.userTeamId)
  team.lineup = repairLineup(team.lineup, team.tactics.formation, squadOf(state, team.id))
  // Junge Ergänzungsspieler freuen sich über Spielzeit, gestandene Profis fühlen sich degradiert
  const young = p.age <= 21
  const delta = role === 'stamm' ? -10 : role === 'rotation' ? (young ? -2 : -6) : young ? 3 : -3
  changeMorale(state, p, delta)
  const text = `${playerName(p)} spielt ab sofort in der U23${delta < 0 ? ' – begeistert ist er nicht' : ' und bekommt dort Spielpraxis'}.`
  return { state, outcome: 'angenommen', message: text }
}

export function toFirstBlocker(state: GameState, p: Player | undefined): string | null {
  if (!p || p.teamId !== state.userTeamId || p.u23 !== state.userTeamId) return 'Der Spieler gehört nicht zur U23.'
  if (squadOf(state, state.userTeamId).length >= MAX_SQUAD) return `Der Profikader ist voll (höchstens ${MAX_SQUAD} Spieler).`
  return null
}

/** U23-Spieler in den Profikader holen */
export function moveToFirst(prev: GameState, id: string): TransferResult {
  const blocker = toFirstBlocker(prev, prev.players[id])
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const p = state.players[id]
  delete p.u23
  if (squadOf(state, state.userTeamId).some((x) => x.id !== p.id && x.shirt === p.shirt) || !p.shirt) p.shirt = nextShirt(state, state.userTeamId, p.position)
  const s = state.second
  const fresh = !!s && !s.promoted.includes(p.id)
  if (s && fresh) s.promoted.push(p.id)
  changeMorale(state, p, 4)
  const st = secondStatsOf(state, p.id)
  const text = `${playerName(p)} rückt aus der U23 in den Profikader auf${st.apps > 0 ? ` (${st.apps} Spiele, ${st.goals} Tore in der U23)` : ''}.`
  if (fresh) state.news.push(newsItem(state, text, 'transfer'))
  unlockAchievements(state)
  return { state, outcome: 'angenommen', message: text }
}

/** Kandidaten aus dem Profikader: junge Spieler mit wenig Einsätzen zuerst */
export function secondCandidates(state: GameState): Player[] {
  return squadOf(state, state.userTeamId)
    .filter((p) => !p.loan || p.loan.fromId === state.userTeamId)
    .sort((a, b) => Number(a.age > U23_AGE) - Number(b.age > U23_AGE) || a.stats.apps - b.stats.apps || a.age - b.age)
}

// ---------------------------------------------------------------- Saisonwechsel

/** Spielpraxis für die Entwicklung: U23-Einsätze zählen wie Profi-Einsätze */
export function secondPractice(state: GameState, p: Player): number {
  if (!state.second || p.u23 !== state.second.clubId || p.teamId !== p.u23) return 0
  return state.second.stats[p.id]?.apps ?? 0
}

/**
 * Saisonende der U23: Platzierung festhalten, Runde abbauen, Statistik
 * zurücksetzen, verwaiste Markierungen löschen. Vor dem neuen Spielplan aufrufen.
 */
export function closeSecondSeason(state: GameState): string[] {
  const news: string[] = []
  const s = state.second
  const league = secondLeague(state)
  if (s && league && league.played > 0) {
    const table = leagueTable(state, league)
    const ownId = secondIdOf(s.clubId)
    const place = table.findIndex((r) => r.teamId === ownId) + 1
    if (place > 0) {
      s.history.push({ season: state.season.number, league: league.name, place, size: table.length, points: table[place - 1].points })
      if (s.clubId === state.userTeamId && !state.gameOver) {
        if (place === 1) {
          state.stats.u23Titles = (state.stats.u23Titles ?? 0) + 1
          news.push(`Die U23 gewinnt die ${league.name}!`)
        } else news.push(`Die U23 beendet die ${league.name} auf Platz ${place}.`)
      }
    }
  }
  dropLeague(state)
  if (s) s.stats = {}
  for (const p of Object.values(state.players)) {
    if (p.u23 && (!s || p.u23 !== s.clubId || p.teamId !== p.u23)) delete p.u23
  }
  return news
}

/** Neue Saison: Spielbetrieb bezahlen und Runde anlegen */
export function newSecondSeason(state: GameState, ids: IdSource): string[] {
  if (!secondOf(state)) return []
  const team = teamById(state, state.userTeamId)
  const cost = runningCost(team)
  book(state, team.id, -cost, 'u23', 'Spielbetrieb der U23', 0)
  return [...setupSecond(state, ids), `Spielbetrieb der U23: ${formatMoney(cost)}.`]
}

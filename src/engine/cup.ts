// Pokalwettbewerbe: DFB-Pokal, Landespokal des Verbands (in Bayern Toto-Pokal)
// und Kreis- bzw. Bezirkspokal. K.-o.-Runden mit Verlängerung und
// Elfmeterschießen. Das Spiel des eigenen Vereins läuft über die Match-Engine,
// alle anderen per Schnellsimulation. Der Landespokalsieger spielt in der
// nächsten Saison im DFB-Pokal, der Kreispokalsieger im Landespokal.
import type { Cup, CupKind, CupRound, CupTie, GameState, Match, MatchResult, Player, Team } from '../types'
import { book, gatePrice } from './finance'
import { generateSquad, type IdSource } from './generator'
import { createMatch, runToEnd, toResult, type FullResult, type MatchState } from './match'
import { leagueById, squadOf, teamById, userLeague } from './query'
import { penaltyShootout, quickScore } from './quicksim'
import { createRng, type Rng } from './rng'
import { fansAfterCup } from './fans'
import { applyCards, attendanceFor, buildMatchSide, matchSeed, nextMatchFor, newsItem, updateForm } from './season'
import { recordUserMatch } from './stats'
import { applyMatchFitness, MIDWEEK_RECOVERY, recoverLeague } from './fitness'
import { matchGrades } from './grades'
import { poolLeagueName, POOL_EXTERN, POOL_OBERLIGA, regionById, regionCupNames, teamRating } from './world'
import { namePool } from '../data/europe'
import { dueEuroMatch, type EuroFixture } from './euro'

export const CUP_ORDER: CupKind[] = ['dfb', 'toto', 'bezirk']

/** Teilnehmerzahl (Zweierpotenz) */
export const CUP_SIZE: Record<CupKind, number> = { dfb: 64, toto: 32, bezirk: 64 }

/** Zuschauer beim DFB-Pokal-Finale in Berlin */
export const FINAL_ATTENDANCE = 74_475
export const FINAL_VENUE = 'Olympiastadion Berlin'

/**
 * Prämien je erreichter Runde (für 6 Runden; kürzere Wettbewerbe nehmen die
 * letzten Einträge) und Extraprämie für den Pokalsieg.
 */
export const CUP_PRIZES: Record<CupKind, { rounds: number[]; winner: number }> = {
  dfb: { rounds: [210_000, 420_000, 840_000, 1_680_000, 3_360_000, 2_880_000], winner: 1_440_000 },
  toto: { rounds: [1_500, 2_000, 4_000, 7_500, 15_000, 25_000], winner: 25_000 },
  bezirk: { rounds: [150, 250, 400, 600, 1_000, 1_500], winner: 1_500 },
}

export function cupName(state: Pick<GameState, 'bezirk'>, kind: CupKind): string {
  if (kind === 'dfb') return 'DFB-Pokal'
  const names = regionCupNames(state.bezirk)
  return kind === 'toto' ? names.land : names.local
}

/** Rundennamen von der 1. Runde bis zum Finale */
export function roundNames(n: number): string[] {
  const tail = ['Achtelfinale', 'Viertelfinale', 'Halbfinale', 'Finale']
  return Array.from({ length: n }, (_, i) => {
    const fromEnd = n - 1 - i
    return fromEnd < tail.length ? tail[tail.length - 1 - fromEnd] : `${i + 1}. Runde`
  })
}

/** "im Achtelfinale", "in der 2. Runde" */
export function inRound(name: string): string {
  return name.endsWith('Runde') ? `in der ${name}` : `im ${name}`
}

/** Termine: 1. Runde vor dem ersten Spieltag, Finale vor dem letzten */
export function cupSchedule(rounds: number, n: number): number[] {
  const last = Math.max(0, rounds - 1)
  return Array.from({ length: n }, (_, i) => (n === 1 ? last : Math.round((last * i) / (n - 1))))
}

/** Prämie für die Teilnahme an Runde i eines Pokals mit n Runden */
export function cupPrize(kind: CupKind, i: number, n: number): number {
  const list = CUP_PRIZES[kind].rounds
  return list[Math.max(0, list.length - n + i)]
}

/** Spielklasse eines Vereins (auch für Vereine außerhalb des modellierten Ligensystems) */
export function cupLevel(state: Pick<GameState, 'leagues'>, team: Team): number {
  if (team.leagueId === POOL_EXTERN) return 4
  if (team.leagueId === POOL_OBERLIGA) return 5
  return leagueById(state, team.leagueId)?.level ?? 11
}

/** Liga eines Vereins als Text, auch für Vereine außerhalb des modellierten Ligensystems */
export function leagueNameOf(state: Pick<GameState, 'leagues' | 'bezirk'>, team: Team): string {
  return poolLeagueName(team) ?? leagueById(state, team.leagueId)?.name ?? 'unbekannte Liga'
}

/** Zweite Mannschaften, Jugendteams und europäische Vereine dürfen nicht teilnehmen */
export function cupEligible(team: Team): boolean {
  return !team.reserve && !team.youthOf && !team.country
}

/**
 * Teilnehmer aller drei Pokale. Jeder Verein spielt höchstens einen Pokal:
 * - DFB-Pokal: 1. und 2. Bundesliga, die vier stärksten der 3. Liga, der eigene
 *   Verein ab der 3. Liga, der Landespokalsieger, der beste Regionalligist des
 *   eigenen Verbands, aufgefüllt mit Regionalligisten anderer Verbände
 * - Landespokal: Vereine des Verbands von der 3. Liga bis zur Oberliga (bei
 *   kleinen Verbänden auch die Spitze der 6. Klasse) und der Kreispokalsieger
 * - Kreis- bzw. Bezirkspokal: Vereine von der 6. bis zur untersten Klasse
 */
export function cupEntrants(state: GameState): Record<CupKind, string[]> {
  const teams = state.teams.filter(cupEligible)
  const level = new Map(teams.map((t) => [t.id, cupLevel(state, t)]))
  const rating = new Map(teams.map((t) => [t.id, teamRating(state, t.id)]))
  const lv = (t: Team) => level.get(t.id) ?? 11
  const byStrength = (a: Team, b: Team) => lv(a) - lv(b) || rating.get(b.id)! - rating.get(a.id)! || a.id.localeCompare(b.id)
  const at = (l: number) => teams.filter((t) => lv(t) === l).sort(byStrength)
  const taken = new Set<string>()
  const add = (list: string[], id: string | undefined) => {
    if (!id || taken.has(id) || !level.has(id)) return
    taken.add(id)
    list.push(id)
  }
  const user = teams.find((t) => t.id === state.userTeamId)
  const verband = regionById(state.bezirk).verband

  const dfb: string[] = []
  for (const t of [...at(1), ...at(2)]) add(dfb, t.id)
  if (user && lv(user) <= 3) add(dfb, user.id)
  for (const t of at(3).slice(0, 4)) add(dfb, t.id)
  add(dfb, state.cupWinners.toto)
  add(dfb, at(4).find((t) => t.verband === verband && !taken.has(t.id))?.id)
  const external = teams.filter((t) => t.leagueId === POOL_EXTERN).sort(byStrength)
  for (const t of [...external, ...at(3), ...at(4)]) {
    if (dfb.length >= CUP_SIZE.dfb) break
    add(dfb, t.id)
  }

  const toto: string[] = []
  if (user && user.verband === verband && lv(user) <= 5) add(toto, user.id)
  add(toto, state.cupWinners.bezirk)
  // der eigene Verein spielt aus der 6. Klasse im Kreispokal
  for (const t of teams.filter((t) => t.verband === verband && lv(t) >= 3 && lv(t) <= 6 && t.id !== user?.id).sort(byStrength)) {
    if (toto.length >= CUP_SIZE.toto) break
    add(toto, t.id)
  }

  const bezirk: string[] = []
  if (user) add(bezirk, user.id)
  const rest = teams.filter((t) => lv(t) >= 6 && lv(t) <= 10 && !taken.has(t.id)).sort(byStrength)
  const total = rest.length + bezirk.length
  const size = total >= CUP_SIZE.bezirk ? CUP_SIZE.bezirk : CUP_SIZE.bezirk / 2
  // die Spitze der Landesliga spielt nicht mit, damit auch kleine Vereine eine Chance haben
  for (const t of rest.slice(Math.max(0, total - size))) add(bezirk, t.id)

  const byId = new Map(teams.map((t) => [t.id, t]))
  // auf eine Zweierpotenz kürzen: die schwächsten fliegen raus, nie der eigene Verein
  const fit = (list: string[]) => {
    let n = 1
    while (n * 2 <= list.length) n *= 2
    if (list.length === n) return list
    const weakest = list
      .filter((id) => id !== state.userTeamId)
      .map((id) => byId.get(id)!)
      .sort(byStrength)
      .slice(n - list.length)
    const drop = new Set(weakest.map((t) => t.id))
    return list.filter((id) => !drop.has(id))
  }
  return { dfb: fit(dfb), toto: fit(toto), bezirk: fit(bezirk) }
}

/**
 * Auslosung einer Runde. Erste Runde im DFB-Pokal mit zwei Töpfen (Profis gegen
 * Amateure), im Kreispokal regional nach Spielklasse; danach frei. Der
 * klassentiefere Verein hat Heimrecht, das DFB-Pokal-Finale ist in Berlin.
 */
export function drawRound(state: GameState, cup: Cup, roundIndex: number, teamIds: string[], rng: Rng): CupTie[] {
  const team = (id: string) => teamById(state, id)
  const lv = (id: string) => cupLevel(state, team(id))
  let order: string[]
  if (roundIndex === 0 && cup.kind === 'dfb') {
    const sorted = teamIds.slice().sort((a, b) => lv(a) - lv(b) || teamRating(state, b) - teamRating(state, a))
    const half = sorted.length / 2
    const potA = rng.shuffle(sorted.slice(0, half))
    const potB = rng.shuffle(sorted.slice(half))
    order = potA.flatMap((id, i) => [id, potB[i]])
  } else if (roundIndex === 0 && cup.kind === 'bezirk') {
    const key = new Map(teamIds.map((id) => [id, lv(id) + rng.random() * 1.6]))
    order = teamIds.slice().sort((a, b) => key.get(a)! - key.get(b)!)
  } else {
    order = rng.shuffle(teamIds)
  }
  const final = roundIndex === cup.rounds.length - 1
  const ties: CupTie[] = []
  for (let i = 0; i + 1 < order.length; i += 2) {
    let [homeId, awayId] = [order[i], order[i + 1]]
    const neutral = final && cup.kind === 'dfb'
    if (!neutral && lv(awayId) > lv(homeId)) [homeId, awayId] = [awayId, homeId]
    ties.push({ id: `${cup.kind}${roundIndex + 1}-${i / 2 + 1}`, homeId, awayId, ...(neutral ? { neutral: true } : {}) })
  }
  return ties
}

/** Pokale der neuen Saison: Teilnehmer bestimmen und die 1. Runde auslosen */
export function createCups(state: GameState, rng: Rng): void {
  const entrants = cupEntrants(state)
  const rounds = userLeague(state).matchdays.length
  state.cups = []
  for (const kind of CUP_ORDER) {
    const ids = entrants[kind]
    if (ids.length < 2) continue
    const n = Math.round(Math.log2(ids.length))
    const dates = cupSchedule(rounds, n)
    const cup: Cup = {
      kind,
      name: cupName(state, kind),
      rounds: roundNames(n).map((name, i): CupRound => ({ name, at: dates[i], ties: [] })),
      current: 0,
    }
    cup.rounds[0].ties = drawRound(state, cup, 0, ids, rng)
    state.cups.push(cup)
  }
}

// ---------------------------------------------------------------- Abfragen

export function involves(tie: Pick<CupTie, 'homeId' | 'awayId'>, teamId: string): boolean {
  return tie.homeId === teamId || tie.awayId === teamId
}

/** Pokal, in dem ein Verein in dieser Saison antritt */
export function cupOf(state: Pick<GameState, 'cups'>, teamId: string): Cup | undefined {
  return state.cups.find((c) => c.rounds[0].ties.some((t) => involves(t, teamId)))
}

/** Pokalrunden, die vor dem nächsten Liga-Spieltag fällig sind */
export function dueCups(state: Pick<GameState, 'cups' | 'season'>): Cup[] {
  return state.cups.filter((c) => c.current < c.rounds.length && c.rounds[c.current].at <= state.season.played)
}

export interface CupFixture {
  cup: Cup
  round: CupRound
  tie: CupTie
}

/** Nächstes Pokalspiel des eigenen Vereins (falls noch im Wettbewerb) */
export function nextCupTie(state: Pick<GameState, 'cups' | 'userTeamId'>): CupFixture | undefined {
  const cup = cupOf(state, state.userTeamId)
  if (!cup || cup.current >= cup.rounds.length) return undefined
  const round = cup.rounds[cup.current]
  const tie = round.ties.find((t) => involves(t, state.userTeamId) && !t.result)
  return tie ? { cup, round, tie } : undefined
}

/** Pokalspiel des eigenen Vereins, das jetzt (vor dem nächsten Liga-Spieltag) ansteht */
export function dueCupTie(state: Pick<GameState, 'cups' | 'userTeamId' | 'season'>): CupFixture | undefined {
  const next = nextCupTie(state)
  return next && next.round.at <= state.season.played ? next : undefined
}

export type NextFixture = { kind: 'liga'; match: Match } | ({ kind: 'pokal' } & CupFixture) | ({ kind: 'europa' } & EuroFixture)

/** Das nächste Spiel des eigenen Vereins: zuerst ein fälliges Pokalspiel, dann der Europapokal, sonst die Liga */
export function nextFixture(state: GameState): NextFixture | undefined {
  const cup = dueCupTie(state)
  if (cup) return { kind: 'pokal', ...cup }
  const euro = dueEuroMatch(state)
  if (euro) return { kind: 'europa', ...euro }
  const match = nextMatchFor(state, state.userTeamId)
  return match ? { kind: 'liga', match } : undefined
}

/** Abschneiden des eigenen Vereins, z. B. "DFB-Pokal: Achtelfinale" oder "Westfalenpokal: Sieger" */
export function cupResultText(state: Pick<GameState, 'cups' | 'userTeamId'>, teamId = state.userTeamId): string | undefined {
  const cup = cupOf(state, teamId)
  if (!cup) return undefined
  if (cup.winnerId === teamId) return `${cup.name}: Sieger`
  let reached = cup.rounds[0].name
  for (const r of cup.rounds) if (r.ties.some((t) => involves(t, teamId))) reached = r.name
  return `${cup.name}: ${reached}`
}

/** Meldung zur Auslosung des nächsten eigenen Pokalspiels */
export function cupDrawNews(state: GameState): string | undefined {
  const next = nextCupTie(state)
  if (!next) {
    const user = teamById(state, state.userTeamId)
    return user.reserve && !cupOf(state, user.id) ? `Als zweite Mannschaft ist ${user.name} in keinem Pokal startberechtigt.` : undefined
  }
  const { cup, round, tie } = next
  const home = tie.homeId === state.userTeamId
  const opp = teamById(state, home ? tie.awayId : tie.homeId)
  const where = tie.neutral ? `in Berlin` : home ? 'zu Hause' : 'auswärts'
  return `Auslosung ${cup.name}: ${inRound(round.name).replace(/^im /, 'Im ').replace(/^in der /, 'In der ')} geht es ${where} gegen ${opp.name}.`
}

/** Lesbare Bilanz aus cupResultText, z. B. "DFB-Pokal: Aus im Achtelfinale" */
export function describeCupResult(text: string): string {
  const i = text.lastIndexOf(': ')
  const name = text.slice(0, i)
  const round = text.slice(i + 2)
  if (round === 'Sieger') return `${name} gewonnen!`
  if (round === 'Finale') return `${name}: im Finale unterlegen`
  return `${name}: Aus ${inRound(round)}`
}

/** Ergebnis als Text, z. B. "2:2 n. V., 4:3 i. E." */
export function resultText(r: MatchResult): string {
  const base = `${r.homeGoals}:${r.awayGoals}`
  if (r.penalties) return `${base} n. V., ${r.penalties[0]}:${r.penalties[1]} i. E.`
  return r.extraTime ? `${base} n. V.` : base
}

// ---------------------------------------------------------------- Spiele

/** Leihkader für einen Gegner ohne ausgespielten Kader (deterministisch je Paarung) */
export function guestSquad(state: GameState, tie: CupTie, teamId: string): Player[] {
  const rng = createRng(matchSeed(state, tie) ^ 0x2545f491)
  let n = 0
  const ids: IdSource = { next: (prefix) => `g${tie.id}-${prefix}${n++}` }
  const country = teamById(state, teamId).country
  const names = namePool(country)
  return generateSquad(rng, ids, teamId, teamRating(state, teamId), country && names ? { country: { code: country, names } } : { level: 1 })
}

export interface CupMatch {
  match: MatchState
  /** Spieler der Leihkader (für Namen im Ticker) */
  guests: Record<string, Player>
}

export interface CupMatchOptions {
  /** K.-o.-Spiel mit Verlängerung und Elfmeterschießen (Standard: ja) */
  knockout?: boolean
  /** Rückspiel: Tore aus dem Hinspiel aus Sicht dieser Partie */
  aggregate?: [number, number]
}

/** Bereitet ein Pokalspiel (auch Europapokal) mit der Match-Engine vor */
export function createCupMatch(state: GameState, tie: CupTie, userAutoSubs = false, opts: CupMatchOptions = {}): CupMatch {
  const seed = matchSeed(state, tie)
  const rng = createRng(seed ^ 0x5bd1e995)
  const guests: Record<string, Player> = {}
  const side = (teamId: string, oppId: string, isHome: boolean) => {
    if (squadOf(state, teamId).length >= 11) return buildMatchSide(state, teamId, oppId, isHome, rng)
    const squad = guestSquad(state, tie, teamId)
    for (const p of squad) guests[p.id] = p
    return buildMatchSide(state, teamId, oppId, isHome, rng, squad)
  }
  const home = side(tie.homeId, tie.awayId, !tie.neutral)
  const away = side(tie.awayId, tie.homeId, false)
  const managing = !state.gameOver
  const match = createMatch(home, away, seed, {
    knockout: opts.knockout ?? true,
    neutral: tie.neutral,
    ...(opts.aggregate ? { aggregate: opts.aggregate } : {}),
    autoSubsHome: !(managing && tie.homeId === state.userTeamId) || userAutoSubs,
    autoSubsAway: !(managing && tie.awayId === state.userTeamId) || userAutoSubs,
  })
  return { match, guests }
}

/** Schnellsimulation einer Pokalpartie mit Verlängerung und Elfmeterschießen */
export function quickTie(state: Pick<GameState, 'players' | 'teams'>, tie: CupTie, rng: Rng): MatchResult {
  const rh = teamRating(state, tie.homeId)
  const ra = teamRating(state, tie.awayId)
  const [h, a] = quickScore(rng, rh, ra, tie.neutral)
  const result: MatchResult = { homeGoals: h, awayGoals: a }
  if (h === a) {
    const [eh, ea] = quickScore(rng, rh, ra, tie.neutral, 1 / 3)
    result.homeGoals += eh
    result.awayGoals += ea
    result.extraTime = true
    if (result.homeGoals === result.awayGoals) result.penalties = penaltyShootout(rng, rh, ra)
  }
  const homeWins = result.penalties ? result.penalties[0] > result.penalties[1] : result.homeGoals > result.awayGoals
  result.winnerId = homeWins ? tie.homeId : tie.awayId
  return result
}

/**
 * Fertiges K.-o.-Spiel des eigenen Vereins übernehmen (Pokal und Europapokal):
 * Ergebnis mit Noten, Kraft, Verletzungen und Form. Karten zählen nur im
 * Wettbewerb und verfallen hier.
 */
export function settleUserKnockout(state: GameState, tie: CupTie, ms: MatchState, attendance: number, rng: Rng): FullResult {
  const res = toResult(ms, attendance)
  tie.result = {
    homeGoals: res.homeGoals,
    awayGoals: res.awayGoals,
    ...(res.extraTime ? { extraTime: true } : {}),
    ...(res.penalties ? { penalties: res.penalties } : {}),
    ...(res.winnerId ? { winnerId: res.winnerId } : {}),
    events: res.events,
    stats: res.stats,
    attendance,
    grades: matchGrades(ms),
  }
  // Kraft nach dem Spiel; bis zum Ligaspiel bleibt nur eine kurze Erholung
  applyMatchFitness(state, ms)
  recoverLeague(state, MIDWEEK_RECOVERY)
  applyCards(state, res.events.filter((e) => e.type === 'injury'), rng)
  const sides = [
    { teamId: tie.homeId, played: res.played[0] },
    { teamId: tie.awayId, played: res.played[1] },
  ]
  for (const s of sides) {
    const own = s.teamId === tie.homeId ? res.homeGoals : res.awayGoals
    const other = s.teamId === tie.homeId ? res.awayGoals : res.homeGoals
    // K.-o.: Weiterkommen zählt als Sieg, Ausscheiden nach Remis (Elfmeterschießen) als Unentschieden
    const outcome = res.winnerId === s.teamId ? 'S' : res.winnerId ? (own === other ? 'U' : 'N') : own > other ? 'S' : own < other ? 'N' : 'U'
    for (const id of s.played) {
      const p = state.players[id]
      if (!p) continue
      const goals = res.events.filter((e) => e.type === 'goal' && e.playerId === id).length
      const assists = res.events.filter((e) => e.type === 'goal' && e.assistId === id).length
      const red = res.events.some((e) => (e.type === 'red' || e.type === 'secondYellow') && e.playerId === id)
      p.form = updateForm(p.form, outcome, goals, assists, red, rng)
    }
  }
  return res
}

/** Pokalspiel des eigenen Vereins übernehmen: Ergebnis, Geld, Verletzungen, Form, Vorstand */
function playUserTie(state: GameState, cup: Cup, ri: number, tie: CupTie, done: MatchState | undefined, rng: Rng): void {
  const ms = done?.finished ? done : runToEnd(createCupMatch(state, tie, true).match)
  const home = teamById(state, tie.homeId)
  const away = teamById(state, tie.awayId)
  const attendance = tie.neutral ? FINAL_ATTENDANCE : attendanceFor(state, home, away, rng)
  const res = settleUserKnockout(state, tie, ms, attendance, rng)
  const userId = state.userTeamId
  const user = teamById(state, userId)
  const round = cup.rounds[ri]
  const n = cup.rounds.length
  const won = res.winnerId === userId
  const opp = tie.homeId === userId ? away : home

  // Geld
  book(state, userId, cupPrize(cup.kind, ri, n), 'pokal', `${cup.name}, ${round.name}`)
  if (tie.homeId === userId && !tie.neutral) {
    const level = cupLevel(state, user)
    book(state, userId, Math.round(attendance * gatePrice(state, userId, level)), 'zuschauer', `${attendance.toLocaleString('de-DE')} Zuschauer im ${cup.name} gegen ${opp.shortName}`)
  }
  if (won && ri === n - 1) book(state, userId, CUP_PRIZES[cup.kind].winner, 'pokal', `${cup.name}: Siegprämie`)

  if (state.gameOver) return
  const atHome = tie.homeId === userId
  recordUserMatch(state, {
    own: atHome ? res.homeGoals : res.awayGoals,
    opp: atHome ? res.awayGoals : res.homeGoals,
    opponentId: opp.id,
    comp: cup.name,
    league: false,
    home: atHome && !tie.neutral,
    side: atHome ? 'home' : 'away',
    events: res.events,
    attendance: atHome && !tie.neutral ? attendance : undefined,
    penalties: res.penalties ? (atHome ? res.penalties : [res.penalties[1], res.penalties[0]]) : undefined,
    giantKill: won && cupLevel(state, opp) <= cupLevel(state, user) - 3,
    cupWin: won && ri === n - 1,
  })
  const lower = cupLevel(state, opp) > cupLevel(state, user)
  if (won) state.boardConfidence = Math.min(100, state.boardConfidence + 2)
  else if (lower) state.boardConfidence = Math.max(0, state.boardConfidence - 4)
  fansAfterCup(state, { comp: cup.name, opponent: opp.shortName, won, final: ri === n - 1, lowerOpponent: lower })
  const result = resultText(res)
  const score = `${home.shortName} – ${away.shortName} ${result}${result.endsWith('.') ? '' : '.'}`
  const text = won
    ? ri === n - 1
      ? `${score} ${user.name} gewinnt den ${cup.name}!`
      : `${score} ${user.shortName} steht ${inRound(cup.rounds[ri + 1].name)}.`
    : `${score} ${user.shortName} ist ausgeschieden${lower ? ' – eine bittere Pokalpleite' : ''}.`
  state.news.push(newsItem(state, `${cup.name}, ${round.name}: ${text}`, 'info'))
}

/** Spielt die fällige Runde eines Pokals und lost die nächste aus. true = eigenes Spiel war dabei */
export function playCupRound(state: GameState, cup: Cup, finished: Record<string, MatchState>, rng: Rng): boolean {
  const ri = cup.current
  const round = cup.rounds[ri]
  let userPlayed = false
  for (const tie of round.ties) {
    if (tie.result) continue
    if (involves(tie, state.userTeamId)) {
      playUserTie(state, cup, ri, tie, finished[tie.id], rng)
      userPlayed = true
    } else {
      tie.result = quickTie(state, tie, rng)
    }
  }
  cup.current++
  const winners = round.ties.map((t) => t.result!.winnerId!)
  if (cup.current < cup.rounds.length) {
    cup.rounds[cup.current].ties = drawRound(state, cup, cup.current, winners, rng)
    const text = cupDrawNews(state)
    if (text && !state.gameOver && winners.includes(state.userTeamId)) state.news.push(newsItem(state, text, 'info'))
  } else {
    cup.winnerId = winners[0]
    const own = cupOf(state, state.userTeamId) === cup
    if (cup.winnerId !== state.userTeamId && (own || cup.kind === 'dfb')) {
      state.news.push(newsItem(state, `${teamById(state, cup.winnerId).name} gewinnt den ${cup.name}.`, 'info'))
    }
  }
  return userPlayed
}

/**
 * Spielt alle fälligen Pokalrunden. Gibt true zurück, wenn der eigene Verein
 * gespielt hat – dann ist der Schritt damit beendet (der Liga-Spieltag folgt danach).
 */
export function playDueCups(state: GameState, finished: Record<string, MatchState>, rng: Rng): boolean {
  let userPlayed = false
  for (const cup of dueCups(state)) {
    while (cup.current < cup.rounds.length && cup.rounds[cup.current].at <= state.season.played) {
      userPlayed = playCupRound(state, cup, finished, rng) || userPlayed
    }
  }
  return userPlayed
}

/** Restliche Runden zum Saisonende ausspielen (Sicherheitsnetz) */
export function finishCups(state: GameState, rng: Rng): void {
  for (const cup of state.cups) while (cup.current < cup.rounds.length) playCupRound(state, cup, {}, rng)
}

/** Sieger der abgelaufenen Saison merken (Startplätze für die nächste) */
export function rememberCupWinners(state: GameState): void {
  const winners: GameState['cupWinners'] = {}
  for (const c of state.cups) if (c.winnerId && state.teams.some((t) => t.id === c.winnerId)) winners[c.kind] = c.winnerId
  state.cupWinners = winners
}

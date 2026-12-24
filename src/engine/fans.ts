// Fans des eigenen Vereins: Stimmung 0–100 aus Ergebnissen, Eintrittspreisen,
// Transfers und Saisonbilanz. Sie wirkt auf die Zuschauerzahlen und das
// Vertrauen des Vorstands; sehr schlechte Stimmung führt zum Fanprotest.
import type { FanState, GameState, Player, SeasonSummary } from '../types'
import { book } from './finance'
import { averageGrade } from './grades'
import { careerAtClub } from './museum'
import { newsItem, playerName, squadOf, teamById, userLeague } from './query'
import type { TransferResult } from './transfers'
import { formatMoney, roundMoney } from './value'
import { teamRating } from './world'
import { youthIdsOf } from './youth'
import { derbyMoodFactor, derbyOf } from './rivals'

export const FAN_NEUTRAL = 60
export const PROTEST_START = 25
export const PROTEST_END = 35
export const FAN_DAY_GAIN = 8
export const FAVORITE_SALE = -15
export const FAVORITE_FREE = -8
const LOG_SIZE = 8
/** Wirkung der Preisstufe (Fanpreis … Teuer) je Heimspiel */
export const TICKET_MOOD = [1, 0.5, 0, -0.6, -1.2] as const

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
const round1 = (x: number) => Math.round(x * 10) / 10

export function fansOf(state: Pick<GameState, 'fans'>): FanState {
  return state.fans ?? { mood: FAN_NEUTRAL, protest: false, log: [] }
}

function ensure(state: GameState): FanState {
  return (state.fans ??= { mood: FAN_NEUTRAL, protest: false, log: [] })
}

export interface FanLevel {
  label: string
  tone: 'win' | 'mut' | 'draw' | 'loss'
}

export function fanLevel(mood: number): FanLevel {
  if (mood >= 80) return { label: 'begeistert', tone: 'win' }
  if (mood >= 60) return { label: 'zufrieden', tone: 'win' }
  if (mood >= 40) return { label: 'gespalten', tone: 'mut' }
  if (mood >= PROTEST_START) return { label: 'unzufrieden', tone: 'draw' }
  return { label: 'wütend', tone: 'loss' }
}

/** Protest beginnt unter 25 und endet erst ab 35 */
function checkProtest(state: GameState): void {
  const f = ensure(state)
  const team = teamById(state, state.userTeamId)
  if (!f.protest && f.mood < PROTEST_START) {
    f.protest = true
    state.news.push(newsItem(state, `Fanprotest bei ${team.name}: Plakate gegen Vereinsführung und Trainer, die Kurve bleibt halb leer. Der Vorstand wird nervös.`, 'vorstand'))
  } else if (f.protest && f.mood >= PROTEST_END) {
    f.protest = false
    state.news.push(newsItem(state, `Die Fans von ${team.name} haben sich beruhigt – der Protest ist vorbei.`, 'info'))
  }
}

/** Stimmung ändern und den Grund festhalten */
export function shiftFans(state: GameState, delta: number, text: string): void {
  if (state.gameOver) return
  const d = round1(delta)
  if (d === 0) return
  const f = ensure(state)
  f.mood = round1(clamp(f.mood + d, 0, 100))
  f.log.unshift({ season: state.season.number, matchday: state.season.played, delta: d, text })
  if (f.log.length > LOG_SIZE) f.log.length = LOG_SIZE
  checkProtest(state)
}

/** Faktor auf die Zuschauernachfrage bei Heimspielen des eigenen Vereins (Stimmung 60 = 1) */
export function fanCrowdFactor(state: Pick<GameState, 'fans' | 'userTeamId' | 'gameOver'>, teamId: string): number {
  if (teamId !== state.userTeamId || state.gameOver) return 1
  const f = fansOf(state)
  return (1 + (f.mood - FAN_NEUTRAL) * 0.004) * (f.protest ? 0.92 : 1)
}

/** Wirkung auf das Vorstandsvertrauen je Ligaspieltag (Punkte) */
export function fanBoardDelta(f: Pick<FanState, 'mood' | 'protest'>): number {
  return ((f.mood - FAN_NEUTRAL) / 40) * 0.5 - (f.protest ? 1 : 0)
}

/** Stimmungswechsel durch ein Ligaspiel (ohne Preiswirkung) */
export function matchMood(own: number, opp: number, ownRating: number, oppRating: number): number {
  const surprise = clamp((oppRating - ownRating) / 5, -2, 2)
  const diff = own - opp
  let delta = diff > 0 ? 3 + Math.max(0, surprise) : diff < 0 ? -3 + Math.min(0, surprise) : surprise / 2
  if (Math.abs(diff) >= 3) delta += Math.sign(diff)
  return delta
}

/** Nach einem eigenen Ligaspiel: Ergebnis, Preise, Rückkehr zur Mitte, Vorstand */
export function fansAfterLeagueMatch(state: GameState, m: { own: number; opp: number; opponentId: string; home: boolean }): void {
  if (state.gameOver) return
  const opp = teamById(state, m.opponentId)
  const derby = derbyOf(state, state.userTeamId, m.opponentId)
  let delta = matchMood(m.own, m.opp, teamRating(state, state.userTeamId), teamRating(state, m.opponentId)) * derbyMoodFactor(derby)
  const price = m.home ? (TICKET_MOOD[state.ticket] ?? 0) : 0
  delta += price
  const word = (derby ? 'Derby' : '') + (m.own > m.opp ? (derby ? 'sieg' : 'Sieg') : m.own < m.opp ? (derby ? 'niederlage' : 'Niederlage') : derby ? '-Remis' : 'Remis')
  const note = price > 0 ? ' · günstige Karten' : price < 0 ? ' · teure Karten' : ''
  shiftFans(state, delta, `${word} ${m.home ? 'gegen' : 'bei'} ${opp.shortName} (${m.own}:${m.opp})${note}`)
  const f = ensure(state)
  f.mood = round1(f.mood + (FAN_NEUTRAL - f.mood) * 0.04)
  // Vorstandsvertrauen bleibt ganzzahlig: Bruchteile sammeln sich an
  const carry = (f.carry ?? 0) + fanBoardDelta(f)
  const whole = Math.trunc(carry)
  f.carry = round1(carry - whole)
  if (whole !== 0) state.boardConfidence = clamp(state.boardConfidence + whole, 0, 100)
  checkProtest(state)
  recordMood(state, state.season.played + 1)
}

/** Stimmung für den Verlauf festhalten (ersetzt einen Punkt desselben Spieltags, behält zwei Saisons) */
export function recordMood(state: GameState, matchday: number): void {
  if (state.gameOver) return
  const f = ensure(state)
  const season = state.season.number
  const kept = (f.trend ?? []).filter((p) => p.season >= season - 1 && !(p.season === season && p.matchday === matchday))
  f.trend = [...kept, { season, matchday, mood: f.mood }]
}

/** Nach einem Pokal- oder Europapokalspiel (bei Hin- und Rückspiel nach dem Weiterkommen) */
export function fansAfterCup(state: GameState, r: { comp: string; opponent: string; won: boolean; final: boolean; lowerOpponent: boolean; euro?: boolean }): void {
  if (r.won) {
    if (r.final) shiftFans(state, r.euro ? 10 : 6, `${r.comp} gewonnen!`)
    else shiftFans(state, 2, `${r.comp}: weiter gegen ${r.opponent}`)
  } else if (r.lowerOpponent) shiftFans(state, -4, `${r.comp}: Blamage gegen ${r.opponent}`)
  else shiftFans(state, -1, `${r.comp}: Aus gegen ${r.opponent}`)
}

export interface ClubRecord {
  /** Ligaeinsätze und -tore für den eigenen Verein, laufende Saison eingeschlossen */
  apps: number
  goals: number
  /** abgeschlossene Saisons mit Einsätzen */
  seasons: number
  /** aus der eigenen U19 */
  homegrown: boolean
}

export function clubRecord(state: Pick<GameState, 'userTeamId'>, p: Player): ClubRecord {
  const club = careerAtClub(p, state.userTeamId)
  return {
    apps: (club?.apps ?? 0) + p.stats.apps,
    goals: (club?.goals ?? 0) + p.stats.goals,
    seasons: club ? club.to - club.from + 1 : 0,
    homegrown: p.homegrown === state.userTeamId || (p.career ?? []).some((l) => youthIdsOf(state.userTeamId).includes(l[1])),
  }
}

/** Beliebtheit eines eigenen Spielers bei den Fans (null = zu kurz im Verein) */
export function popularity(state: Pick<GameState, 'userTeamId'>, p: Player): number | null {
  const { apps, goals, seasons, homegrown } = clubRecord(state, p)
  if (apps < (homegrown ? 5 : 15)) return null
  const avg = (p.stats.graded ?? 0) >= 5 ? averageGrade(p.stats) : null
  const attacker = p.position === 'ST' || p.position === 'FL' || p.position === 'OM'
  return apps + goals * (attacker ? 2 : 3) + seasons * 6 + (homegrown ? 15 : 0) + (avg !== null ? (3.5 - avg) * 8 : 0) + p.strength * 0.2
}

/** Publikumsliebling: der beliebteste Spieler im Kader */
export function fanFavorite(state: Pick<GameState, 'players' | 'userTeamId'>): Player | null {
  let best: Player | null = null
  let bestScore = -Infinity
  for (const p of squadOf(state, state.userTeamId)) {
    const s = popularity(state, p)
    if (s === null) continue
    if (s > bestScore || (s === bestScore && best && p.id < best.id)) {
      best = p
      bestScore = s
    }
  }
  return best
}

/** Stimmung bei Zu- und Abgängen des eigenen Vereins (vor dem Wechsel aufrufen) */
export function fansOnTransfer(state: GameState, p: Player, fromId: string | null, toId: string | null): void {
  const user = state.userTeamId
  if (state.gameOver || fromId === toId) return
  if (fromId === user) {
    const fav = fanFavorite(state)
    if (fav?.id === p.id) {
      shiftFans(state, FAVORITE_SALE, `Publikumsliebling ${playerName(p)} verlässt den Verein`)
      return
    }
    const rank = squadOf(state, user).filter((x) => x.strength > p.strength).length
    if (rank < 3) shiftFans(state, -4, `Leistungsträger ${playerName(p)} abgegeben`)
  } else if (toId === user) {
    const strengths = squadOf(state, user)
      .map((x) => x.strength)
      .sort((a, b) => b - a)
    if (strengths.length === 0 || p.strength > strengths[0]) shiftFans(state, 4, `Star-Transfer: ${playerName(p)}`)
    else if (p.strength >= (strengths[2] ?? 0)) shiftFans(state, 2, `Verstärkung: ${playerName(p)}`)
  }
}

/** Saisonbilanz zum Saisonwechsel, danach Sommerpause (glättet zur Mitte) */
export function fansAfterSeason(state: GameState, h: SeasonSummary): void {
  if (h.dismissed) return
  if (h.place === 1) shiftFans(state, 8, `Meisterschaft in der ${h.league}`)
  if (h.move === 'auf') shiftFans(state, 10, `Aufstieg aus der ${h.league}`)
  else if (h.move === 'ab') shiftFans(state, -12, `Abstieg aus der ${h.league}`)
  else if (h.place !== 1) shiftFans(state, h.objectiveMet ? 3 : -4, h.objectiveMet ? 'Saisonziel erreicht' : 'Saisonziel verfehlt')
  const f = ensure(state)
  f.mood = round1(f.mood + (FAN_NEUTRAL - f.mood) * 0.3)
  f.carry = 0
  checkProtest(state)
}

// ---------------------------------------------------------------- Fantag

/** Halbserie, z. B. "3-1" für die Hinrunde der 3. Saison */
export function fanDayKey(state: GameState): string {
  const rounds = userLeague(state).matchdays.length
  return `${state.season.number}-${state.season.played < rounds / 2 ? 1 : 2}`
}

/** Kosten eines Fantags: 1,5 % der Wirtschaftskraft, mindestens 1.000 € */
export function fanDayCost(state: GameState): number {
  return Math.max(1000, roundMoney(teamById(state, state.userTeamId).economy * 0.015))
}

export function fanDayBlocker(state: GameState): string | null {
  if (state.gameOver) return 'Ohne Verein gibt es keinen Fantag.'
  if (state.seasonEnded) return 'Der nächste Fantag ist in der neuen Saison möglich.'
  if (fansOf(state).fanDay === fanDayKey(state)) return 'In dieser Halbserie gab es schon einen Fantag.'
  if (teamById(state, state.userTeamId).balance < fanDayCost(state)) return 'Dafür reicht der Kontostand nicht.'
  return null
}

/** Fantag mit Autogrammstunde und Freibier: kostet Geld, hebt die Stimmung */
export function holdFanDay(prev: GameState): TransferResult {
  const blocker = fanDayBlocker(prev)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const cost = fanDayCost(state)
  book(state, state.userTeamId, -cost, 'fans', 'Fantag')
  ensure(state).fanDay = fanDayKey(state)
  shiftFans(state, FAN_DAY_GAIN, 'Fantag mit Autogrammstunde')
  return { state, outcome: 'angenommen', message: `Fantag für ${formatMoney(cost)}: Die Fans feiern mit der Mannschaft.` }
}

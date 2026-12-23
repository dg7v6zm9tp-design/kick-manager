// Nationalspieler und Länderspielpausen. Neue Spieler bekommen ihre
// Nationalität beim Erzeugen (origin.ts); in alten Spielständen ist sie fest
// aus der ID abgeleitet (nur deutschsprachige Länder). Viermal pro Saison ist
// Länderspielpause: Gute Spieler werden für die A-Nationalmannschaft, die U21
// oder die U19 ihres Landes nominiert. Wer
// spielt, gewinnt an Marktwert, kommt aber müde und manchmal verletzt zurück.
// Alle anderen Profis bekommen zwei Wochen Pause. In geraden Jahren folgt auf die
// Saison eine WM oder EM.
import type { GameState, IntlLevel, Player } from '../types'
import { changeMorale } from './morale'
import { repairLineup } from './lineup'
import { newsItem, playerName, squadOf, teamById, userLeague, winterBreak } from './query'
import { createRng, hashSeed, type Rng } from './rng'
import { youthIdsOf } from './youth'
import { playerValue } from './value'

export { CAP_BONUS, CAP_BONUS_MAX, intlBonus, YOUTH_BONUS, YOUTH_BONUS_MAX } from './value'

export type NationId =
  | 'GER' | 'AUT' | 'SUI' | 'LUX' | 'LIE' | 'NED' | 'BEL' | 'FRA' | 'ESP' | 'POR' | 'ITA' | 'ENG'
  | 'DEN' | 'SWE' | 'NOR' | 'POL' | 'CZE' | 'HUN' | 'CRO' | 'SRB' | 'BIH' | 'KOS' | 'ALB' | 'GRE'
  | 'TUR' | 'UKR' | 'ROU' | 'BRA' | 'USA' | 'JPN' | 'KOR' | 'GHA' | 'NGA' | 'SEN' | 'CIV' | 'CMR'
  | 'MAR'

/** Kontinentalverband (für die EM: nur UEFA) */
export type Confed = 'UEFA' | 'CAF' | 'AFC' | 'CONMEBOL' | 'CONCACAF'

export interface Nation {
  id: NationId
  name: string
  /** Anteil an alten Spielständen ohne gespeicherte Nationalität (in Prozent) */
  share: number
  /** Mindeststärke für die A-Nationalmannschaft */
  a: number
  /** U21 (bis 21 Jahre): Mindeststärke */
  u21: number
  /** U19 (bis 19 Jahre): Mindeststärke oder Mindestpotenzial */
  u19: number
  u19Potential: number
  confed: Confed
}

/** Land mit üblichen Junioren-Schwellen (U21 15, U19 22 Punkte unter dem A-Team) */
function nation(id: NationId, name: string, a: number, confed: Confed = 'UEFA'): Nation {
  return { id, name, share: 0, a, u21: a - 15, u19: a - 22, u19Potential: a + 4, confed }
}

export const NATIONS: Nation[] = [
  { id: 'GER', name: 'Deutschland', share: 82, a: 80, u21: 65, u19: 58, u19Potential: 84, confed: 'UEFA' },
  { id: 'AUT', name: 'Österreich', share: 9, a: 72, u21: 58, u19: 52, u19Potential: 77, confed: 'UEFA' },
  { id: 'SUI', name: 'Schweiz', share: 6, a: 73, u21: 59, u19: 53, u19Potential: 78, confed: 'UEFA' },
  { id: 'LUX', name: 'Luxemburg', share: 2, a: 55, u21: 45, u19: 40, u19Potential: 62, confed: 'UEFA' },
  { id: 'LIE', name: 'Liechtenstein', share: 1, a: 43, u21: 35, u19: 31, u19Potential: 50, confed: 'UEFA' },
  nation('FRA', 'Frankreich', 83),
  nation('ESP', 'Spanien', 82),
  nation('ENG', 'England', 82),
  nation('BRA', 'Brasilien', 83, 'CONMEBOL'),
  nation('POR', 'Portugal', 81),
  nation('NED', 'Niederlande', 79),
  nation('ITA', 'Italien', 79),
  nation('BEL', 'Belgien', 78),
  nation('CRO', 'Kroatien', 76),
  nation('DEN', 'Dänemark', 75),
  nation('MAR', 'Marokko', 75, 'CAF'),
  nation('JPN', 'Japan', 74, 'AFC'),
  nation('SEN', 'Senegal', 74, 'CAF'),
  nation('TUR', 'Türkei', 72),
  nation('NOR', 'Norwegen', 72),
  nation('KOR', 'Südkorea', 72, 'AFC'),
  nation('NGA', 'Nigeria', 72, 'CAF'),
  nation('CIV', 'Elfenbeinküste', 72, 'CAF'),
  nation('USA', 'USA', 71, 'CONCACAF'),
  nation('SRB', 'Serbien', 71),
  nation('POL', 'Polen', 71),
  nation('SWE', 'Schweden', 71),
  nation('CZE', 'Tschechien', 70),
  nation('UKR', 'Ukraine', 70),
  nation('HUN', 'Ungarn', 69),
  nation('CMR', 'Kamerun', 69, 'CAF'),
  nation('GHA', 'Ghana', 69, 'CAF'),
  nation('GRE', 'Griechenland', 68),
  nation('ROU', 'Rumänien', 67),
  nation('BIH', 'Bosnien-Herzegowina', 65),
  nation('ALB', 'Albanien', 64),
  nation('KOS', 'Kosovo', 62),
]

const BY_ID = new Map<string, Nation>(NATIONS.map((n) => [n.id, n]))

export function nationById(id: string): Nation | undefined {
  return BY_ID.get(id)
}

/** Höchstzahl Nominierter je Land und Mannschaft */
export const SQUAD_LIMIT: Record<IntlLevel, number> = { A: 23, U21: 23, U19: 20 }
/** Höchstzahl Junioren-Nationalspieler je Verein (die übrigen Vereine haben keine Spielerdaten) */
export const CLUB_LIMIT: Record<IntlLevel, number> = { A: 99, U21: 4, U19: 3 }
export const INTL_LABEL: Record<IntlLevel, string> = { A: 'A-Nationalmannschaft', U21: 'U21', U19: 'U19' }
/** Länderspielpausen als Anteil der Saison (September, Oktober, November, März) */
export const BREAK_SHARES = [0.1, 0.24, 0.36, 0.76]
/** Spiele je Länderspielpause */
export const BREAK_GAMES = 2
/** Verletzungsrisiko je Länderspiel */
export const INTL_INJURY = 0.025
/** Kraft nach der Pause: 100 − je Einsatz so viel (plus Zufall) */
export const INTL_DRAIN = 9

/**
 * Nationalität: neue Spieler haben sie gespeichert; alte Spielstände
 * leiten sie fest aus der ID ab (nur deutschsprachige Länder).
 */
export function nationOf(p: Pick<Player, 'id' | 'nation'>): Nation {
  if (p.nation) return BY_ID.get(p.nation) ?? NATIONS[0]
  let roll = hashSeed(`nation:${p.id}`) % 100
  for (const n of NATIONS) {
    if (roll < n.share) return n
    roll -= n.share
  }
  return NATIONS[0]
}

/** Für welche Auswahl der Spieler in Frage kommt (oder null) */
export function eligibleLevel(p: Pick<Player, 'id' | 'age' | 'strength' | 'potential'>): IntlLevel | null {
  const n = nationOf(p)
  if (p.strength >= n.a) return 'A'
  if (p.age <= 21 && p.strength >= n.u21) return 'U21'
  if (p.age <= 19 && (p.strength >= n.u19 || p.potential >= n.u19Potential)) return 'U19'
  return null
}

/** Länderspielpausen nach diesen Spieltagen der eigenen Liga (nie zur Winterpause) */
export function breakRounds(state: Pick<GameState, 'leagues' | 'teams' | 'userTeamId'>): number[] {
  const rounds = userLeague(state).matchdays.length
  const wb = winterBreak(state)
  const out: number[] = []
  for (const share of BREAK_SHARES) {
    let r = Math.max(1, Math.round(rounds * share))
    if (r === wb) r--
    if (r < rounds && !out.includes(r)) out.push(r)
  }
  return out
}

/** Nächste Länderspielpause nach diesem Spieltag (oder null) */
export function nextBreak(state: GameState): number | null {
  return breakRounds(state).find((r) => r > state.season.played) ?? null
}

/** Spieler, die an Länderspielpausen teilnehmen können: eigene Liga und eigene U19 */
function pool(state: GameState): Player[] {
  const ids = new Set([...userLeague(state).teamIds, ...youthIdsOf(state.userTeamId)])
  return Object.values(state.players).filter((p) => p.teamId !== null && ids.has(p.teamId) && p.injuredMatches === 0)
}

export interface CallUp {
  playerId: string
  nation: NationId
  level: IntlLevel
}

/** Nominierungen: je Land und Auswahl die Stärksten, höchstens SQUAD_LIMIT */
export function callUps(state: GameState): CallUp[] {
  const groups = new Map<string, Player[]>()
  for (const p of pool(state)) {
    const level = eligibleLevel(p)
    if (!level) continue
    const key = `${nationOf(p).id}:${level}`
    groups.set(key, [...(groups.get(key) ?? []), p])
  }
  const out: CallUp[] = []
  const perClub = new Map<string, number>()
  for (const [key, list] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const [nation, level] = key.split(':') as [NationId, IntlLevel]
    let n = 0
    for (const p of list.sort((a, b) => b.strength - a.strength || b.potential - a.potential || a.id.localeCompare(b.id))) {
      if (n >= SQUAD_LIMIT[level]) break
      const club = `${p.teamId}:${level}`
      if ((perClub.get(club) ?? 0) >= CLUB_LIMIT[level]) continue
      perClub.set(club, (perClub.get(club) ?? 0) + 1)
      out.push({ playerId: p.id, nation, level })
      n++
    }
  }
  return out.sort((a, b) => a.playerId.localeCompare(b.playerId))
}

/** Einsatzchance je Länderspiel: Je klarer über der Schwelle, desto eher spielt er */
function playChance(p: Player, level: IntlLevel): number {
  const n = nationOf(p)
  const bar = level === 'A' ? n.a : level === 'U21' ? n.u21 : n.u19
  return Math.min(0.9, 0.45 + Math.max(0, p.strength - bar) * 0.06)
}

function goalChance(p: Player): number {
  return p.position === 'ST' ? 0.22 : p.position === 'OM' || p.position === 'FL' ? 0.12 : p.position === 'ZM' ? 0.05 : 0.02
}

export interface BreakReport {
  playerId: string
  level: IntlLevel
  apps: number
  goals: number
  injured: number
  /** erste Nominierung für die A-Nationalmannschaft */
  debut: boolean
}

/** Ein Spieler bei der Nationalmannschaft: Einsätze, Tore, Müdigkeit, Verletzung */
function playFor(p: Player, level: IntlLevel, games: number, rng: Rng, season: number): BreakReport {
  const intl = (p.intl ??= { caps: 0, goals: 0, youth: 0 })
  const debut = level === 'A' && !intl.calls
  if (level === 'A') intl.calls = (intl.calls ?? 0) + 1
  let apps = 0
  let goals = 0
  let injured = 0
  for (let i = 0; i < games && injured === 0; i++) {
    if (!rng.chance(playChance(p, level))) continue
    apps++
    if (rng.chance(goalChance(p))) goals++
    if (rng.chance(INTL_INJURY)) injured = rng.int(1, 4)
  }
  if (level === 'A') {
    intl.caps += apps
    intl.goals += goals
  } else intl.youth += apps
  intl.last = { season, level }
  if (apps > 0) p.fitness = Math.min(p.fitness ?? 100, 100 - apps * INTL_DRAIN - rng.int(0, 6))
  if (injured > 0) p.injuredMatches = Math.max(p.injuredMatches, injured)
  p.marketValue = playerValue(p)
  return { playerId: p.id, level, apps, goals, injured, debut }
}

function reportText(state: GameState, r: BreakReport): string {
  const p = state.players[r.playerId]
  const nation = nationOf(p).name
  const team = r.level === 'A' ? nation : `${nation} ${r.level}`
  const games = r.apps === 0 ? 'ohne Einsatz' : r.apps === 1 ? '1 Einsatz' : `${r.apps} Einsätze`
  const goals = r.goals > 0 ? `, ${r.goals} ${r.goals === 1 ? 'Tor' : 'Tore'}` : ''
  const injury = r.injured > 0 ? ` – kehrt verletzt zurück (${r.injured} ${r.injured === 1 ? 'Spiel' : 'Spiele'})` : ''
  return `${playerName(p)} (${team}${r.debut ? ', erste Nominierung' : ''}): ${games}${goals}${injury}`
}

const LEVEL_ORDER: IntlLevel[] = ['A', 'U21', 'U19']

/** „3 Spieler (2 A, 1 U21)“ */
function countText(reports: BreakReport[]): string {
  const parts = LEVEL_ORDER.map((l) => [l, reports.filter((r) => r.level === l).length] as const)
    .filter(([, n]) => n > 0)
    .map(([l, n]) => `${n} ${l === 'A' ? 'A-Team' : l}`)
  return `${reports.length} Spieler (${parts.join(', ')})`
}

/** Meldungstext: Besonderes zuerst (Debüt, Tore, Verletzung), höchstens sechs Spieler einzeln */
function listText(state: GameState, reports: BreakReport[]): string {
  const weight = (r: BreakReport) => (r.injured > 0 ? 0 : r.debut ? 1 : r.goals > 0 ? 2 : 3 + LEVEL_ORDER.indexOf(r.level))
  const sorted = [...reports].sort((a, b) => weight(a) - weight(b) || b.goals - a.goals || b.apps - a.apps)
  const shown = sorted.slice(0, 6).map((r) => reportText(state, r))
  const more = reports.length - shown.length
  return shown.join(' · ') + (more > 0 ? ` · ${more} weitere` : '')
}

/**
 * Länderspielpause nach dem gerade gespielten Spieltag (verändert state).
 * Eigener Zufall je Pause, damit der Spielverlauf sonst gleich bleibt.
 */
/** Zähler für Erfolge: A-Nominierungen eigener Spieler (verändert state) */
function noteCallUps(state: GameState, reports: BreakReport[]): void {
  const a = reports.filter((r) => r.level === 'A' && state.players[r.playerId].teamId === state.userTeamId)
  const s = state.stats
  s.intlCalls = (s.intlCalls ?? 0) + a.length
  s.maxIntlCalls = Math.max(s.maxIntlCalls ?? 0, a.length)
  s.homegrownIntl = (s.homegrownIntl ?? 0) + a.filter((r) => state.players[r.playerId].homegrown === state.userTeamId).length
}

export function internationalBreak(state: GameState): BreakReport[] {
  const rng = createRng(`${state.seed}:intl:${state.season.number}:${state.season.played}`)
  const called = callUps(state)
  const calledIds = new Set(called.map((c) => c.playerId))
  const youthIds = youthIdsOf(state.userTeamId)
  const reports: BreakReport[] = []
  for (const c of called) {
    const p = state.players[c.playerId]
    const r = playFor(p, c.level, BREAK_GAMES, rng, state.season.number)
    reports.push(r)
    if (p.teamId === state.userTeamId) changeMorale(state, p, r.debut ? 6 : 3)
  }
  // Wer nicht reist, hat zwei Wochen Pause – bei den Profis mit Erholung
  const pro = userLeague(state).level <= 3
  for (const p of Object.values(state.players)) {
    if (calledIds.has(p.id) || p.teamId === null) continue
    if (!userLeague(state).teamIds.includes(p.teamId) && !youthIds.includes(p.teamId)) continue
    if (pro) delete p.fitness
    if (p.injuredMatches > 1) p.injuredMatches--
  }
  // Verletzt zurück: Aufstellung des eigenen Vereins reparieren
  if (reports.some((r) => r.injured > 0 && state.players[r.playerId].teamId === state.userTeamId)) {
    const user = teamById(state, state.userTeamId)
    user.lineup = repairLineup(user.lineup, user.tactics.formation, squadOf(state, user.id))
  }
  const own = reports.filter((r) => {
    const teamId = state.players[r.playerId].teamId
    return teamId === state.userTeamId || (teamId !== null && youthIds.includes(teamId))
  })
  if (!state.gameOver) noteCallUps(state, reports)
  if (!state.gameOver) {
    const intro = `Länderspielpause nach dem ${state.season.played}. Spieltag`
    const rest = pro ? ' Die übrigen Spieler haben sich erholt.' : ''
    if (own.length === 0) {
      state.news.push(newsItem(state, `${intro}: Keiner deiner Spieler ist nominiert.${pro ? ' Die Mannschaft erholt sich.' : ''}`, 'info'))
    } else {
      state.news.push(newsItem(state, `${intro}: ${countText(own)} unterwegs. ${listText(state, own)}.${rest}`, 'info'))
    }
  }
  return reports
}

export function isBreakRound(state: GameState): boolean {
  return breakRounds(state).includes(state.season.played)
}

// ---------------------------------------------------------------- Turniere im Sommer

/** WM oder EM im Sommer nach der Saison (gerade Jahre), sonst null */
export function summerTournament(state: Pick<GameState, 'season'>): string | null {
  const year = Number(state.season.label.slice(0, 4)) + 1
  if (!Number.isFinite(year) || year % 2 !== 0) return null
  return year % 4 === 2 ? `WM ${year}` : `EM ${year}`
}

/** WM: alle Länder ab dieser A-Schwelle (48 Teilnehmer); EM: europäische ab dieser */
export const WM_MIN = 69
export const EM_MIN = 64

/** Fährt dieses Land zum Turnier? Die kleinen spielen in der Zeit Testspiele. */
export function qualified(n: Nation, tournament: string): boolean {
  return tournament.startsWith('WM') ? n.a >= WM_MIN : n.confed === 'UEFA' && n.a >= EM_MIN
}

/**
 * Saisonende: A-Nationalspieler fahren zur WM bzw. EM (verändert state).
 * Ihre Länderspiele zählen sofort, müde sind sie erst zur neuen Saison.
 */
export function playTournament(state: GameState): BreakReport[] {
  const name = summerTournament(state)
  if (!name) return []
  const rng = createRng(`${state.seed}:turnier:${state.season.number}`)
  const reports: BreakReport[] = []
  for (const c of callUps(state)) {
    if (c.level !== 'A' || !qualified(nationById(c.nation)!, name)) continue
    const p = state.players[c.playerId]
    const games = rng.int(3, 7)
    const r = playFor(p, 'A', games, rng, state.season.number)
    delete p.fitness
    p.intl!.tournament = state.season.number
    reports.push(r)
  }
  const own = reports.filter((r) => state.players[r.playerId].teamId === state.userTeamId)
  if (!state.gameOver) state.stats.tournamentPlayers = (state.stats.tournamentPlayers ?? 0) + own.length
  if (own.length > 0 && !state.gameOver) {
    state.news.push(newsItem(state, `${name}: ${listText(state, own)}. Die Turnierfahrer starten müde in die Vorbereitung.`, 'info'))
  }
  return reports
}

/** Frische zum Saisonstart nach einem Turnier im Sommer */
export const TOURNAMENT_FITNESS = 82

/** Neue Saison: Turnierfahrer starten müde (verändert state) */
export function tournamentFatigue(state: GameState, lastSeason: number): void {
  for (const p of Object.values(state.players)) {
    if (p.intl?.tournament === lastSeason) p.fitness = Math.min(p.fitness ?? 100, TOURNAMENT_FITNESS)
  }
}

/** Kurztext für die Spieleransicht */
export function intlText(state: Pick<GameState, 'season'>, p: Player): string | null {
  const i = p.intl
  if (!i) return null
  const parts: string[] = []
  if (i.caps > 0) parts.push(`${i.caps} A-Länderspiele${i.goals > 0 ? `, ${i.goals} Tore` : ''}`)
  if (i.youth > 0) parts.push(`${i.youth} Junioren-Länderspiele`)
  const current = i.last && i.last.season === state.season.number ? `zuletzt nominiert: ${INTL_LABEL[i.last.level]}` : null
  if (current) parts.unshift(current)
  return parts.length > 0 ? parts.join(' · ') : null
}

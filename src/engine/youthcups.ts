// Wettbewerbe der eigenen Jugend: Junioren-Pokal der U19 (16 Teams, vier
// Runden über die Saison verteilt), Endrunde um die Meisterschaft für die
// ersten zwei der U19- und U17-Liga (acht Teams, direkt nach dem letzten
// Spieltag), Junioren-Meisterpokal für die U19 von Vereinen im Meisterpokal
// und den deutschen A-Junioren-Meister (16 Teams). Gegner sind Jugendteams
// anderer Vereine, die nur als Name und Stärke existieren. Dazu der
// Jugendticker: die neuesten Spiele der eigenen Jahrgänge auf einen Blick.
import type { GameState, MatchEvent, Team, YouthCup, YouthCupKind, YouthCupMatch, YouthCupTeam, YouthGroup } from '../types'
import { hasDept } from './academy'
import { euroOf, euroPool } from './euro'
import { leagueOf, teamById, userLeague } from './query'
import { penaltyShootout, quickScore } from './quicksim'
import { createRng, type Rng } from './rng'
import { leagueTable } from './table'
import { levelMean, regionById, teamRating } from './world'
import { verbandById } from '../data/verbaende'
import { clubBaseName, VIDEO_BONUS, YOUTH_GROUPS, youthIdOf, youthLeague, youthMatch, youthRatingFor, youthTeam } from './youth'
import { staffLevel, youthCoachBonus } from './staff'

export const POKAL_AT = [0.2, 0.4, 0.6, 0.8]
export const EURO_AT = [0.25, 0.45, 0.65, 0.85]
export const EURO_NAME = 'Junioren-Meisterpokal'
/** Endrunde: die ersten zwei der Jugendliga */
export const ENDRUNDE_PLACES = 2
const NAMES_16 = ['Achtelfinale', 'Viertelfinale', 'Halbfinale', 'Finale']
const NAMES_8 = ['Viertelfinale', 'Halbfinale', 'Finale']

export function pokalName(level: number): string {
  return level <= 2 ? 'DFB-Junioren-Vereinspokal' : 'A-Junioren-Verbandspokal'
}

/** Name der Endrunde: deutsche Meisterschaft (1./2. Liga), Verbandsmeisterschaft oder Kreismeisterschaft */
export function championshipName(level: number, verband: string, group: YouthGroup): string {
  const letter = group === 'U19' ? 'A' : group === 'U17' ? 'B' : 'C'
  if (level <= 2) return `Deutsche ${letter}-Junioren-Meisterschaft`
  if (level <= 6) return `${letter}-Junioren-Meisterschaft ${verbandById(verband).name}`
  return `${letter}-Junioren-Kreismeisterschaft`
}

export function isNational(cup: Pick<YouthCup, 'name'>): boolean {
  return cup.name.startsWith('Deutsche ')
}

/** Wettbewerbe der laufenden Saison */
export function seasonCups(state: Pick<GameState, 'youthCups' | 'season'>, season = state.season.number): YouthCup[] {
  return (state.youthCups ?? []).filter((c) => c.season === season)
}

function ownTeam(state: GameState, group: YouthGroup): YouthCupTeam {
  const t = youthTeam(state, group)!
  return { id: t.id, name: t.name, short: t.shortName, rating: t.rating, own: true }
}

function virtual(club: Pick<Team, 'id' | 'name' | 'shortName'>, group: YouthGroup, rating: number): YouthCupTeam {
  return { id: `yc-${group}-${club.id}`, name: `${clubBaseName(club.name)} ${group}`, short: clubBaseName(club.shortName), rating: Math.round(rating) }
}

/**
 * Gegner aus dem Inland: Vereine benachbarter Spielklassen (für die Endrunde
 * der 1. und 2. Liga beide Profiligen), jeder Ort nur einmal.
 */
function domestic(state: GameState, rng: Rng, n: number, group: YouthGroup, levels: [number, number], bonus: number): YouthCupTeam[] {
  const own = teamById(state, state.userTeamId)
  const seen = new Set([clubBaseName(own.shortName)])
  const out: YouthCupTeam[] = []
  const all = state.teams.filter((t) => !t.youthOf && !t.reserve && !t.country && t.id !== own.id)
  for (let widen = 0; widen <= 6 && out.length < n; widen++) {
    const lo = Math.max(1, levels[0] - widen)
    const hi = levels[1] + widen
    for (const t of rng.shuffle(all)) {
      if (out.length >= n) break
      const l = leagueOf(state, t.id)
      if (!l || l.kind === 'jugend' || l.level < lo || l.level > hi) continue
      const base = clubBaseName(t.shortName)
      if (seen.has(base)) continue
      seen.add(base)
      out.push(virtual(t, group, youthRatingFor(levelMean(l.level), group) + (t.reputation - 50) * 0.04 + bonus + rng.normal(0, 2)))
    }
  }
  return out
}

/** Gegner im Junioren-Meisterpokal: die Vereine des Meisterpokals (sonst die stärksten Europas) */
function european(state: GameState, rng: Rng, n: number): YouthCupTeam[] {
  const comp = (state.euro ?? []).find((c) => c.kind === 'meister')
  const ids = comp ? comp.teamIds : euroPool(state).sort((a, b) => b.rating - a.rating).slice(0, 36).map((t) => t.id)
  const teams = ids.filter((id) => id !== state.userTeamId).map((id) => state.teams.find((t) => t.id === id)).filter((t): t is Team => !!t)
  return rng
    .shuffle(teams)
    .slice(0, n)
    .map((t) => virtual(t, 'U19', youthRatingFor(t.rating, 'U19') + rng.normal(0, 2)))
}

/** Spieltage (der eigenen Liga), nach denen die Runden gespielt werden */
function schedule(state: GameState, shares: number[]): number[] {
  const rounds = userLeague(state).matchdays.length
  const at: number[] = []
  for (const s of shares) {
    let d = Math.max(1, Math.min(rounds - 1, Math.round(rounds * s)))
    while (at.includes(d) && d < rounds - 1) d++
    at.push(d)
  }
  return at
}

function makeCup(state: GameState, kind: YouthCupKind, group: YouthGroup, name: string, teams: YouthCupTeam[], at: number[]): YouthCup {
  const names = teams.length > 8 ? NAMES_16 : NAMES_8
  return {
    id: `yc${state.nextId++}`,
    kind,
    season: state.season.number,
    group,
    name,
    teams,
    rounds: names.map((n, i) => ({ name: n, at: at[i] ?? at[at.length - 1], matches: [] })),
    current: 0,
  }
}

function draw(cup: YouthCup, alive: string[], rng: Rng): void {
  const order = rng.shuffle(alive)
  const round = cup.rounds[cup.current]
  round.matches = []
  for (let i = 0; i + 1 < order.length; i += 2) round.matches.push({ a: order[i], b: order[i + 1] })
}

/** Hat die eigene U19 in der Vorsaison die deutsche Meisterschaft gewonnen? */
function nationalChampion(state: GameState): boolean {
  const own = youthIdOf(state.userTeamId, 'U19')
  return seasonCups(state, state.season.number - 1).some((c) => c.kind === 'endrunde' && c.group === 'U19' && isNational(c) && c.winnerId === own)
}

/** Darf die eigene U19 im Junioren-Meisterpokal spielen? */
export function euroQualified(state: GameState): boolean {
  return euroOf(state, state.userTeamId)?.kind === 'meister' || nationalChampion(state)
}

/**
 * Saisonstart (nach Jugendligen und Europapokal): Junioren-Pokal und
 * gegebenenfalls Junioren-Meisterpokal anlegen und die erste Runde auslosen.
 * Alte Wettbewerbe (vor der Vorsaison) fallen weg. Verändert state.
 */
export function createYouthCups(state: GameState): string[] {
  const season = state.season.number
  // nur die eigenen Wettbewerbe der Vorsaison bleiben (nach einem Vereinswechsel keine)
  const ownIds = new Set(YOUTH_GROUPS.map((g) => youthIdOf(state.userTeamId, g)))
  state.youthCups = (state.youthCups ?? []).filter((c) => c.season >= season - 1 && c.teams.some((t) => t.own && ownIds.has(t.id)))
  if (state.gameOver || !youthTeam(state, 'U19')) return []
  const rng = createRng(`jugendwettbewerbe:${state.seed}:${season}:${state.userTeamId}`)
  const level = userLeague(state).level
  const news: string[] = []
  const pokal = makeCup(state, 'pokal', 'U19', pokalName(level), [ownTeam(state, 'U19'), ...domestic(state, rng, 15, 'U19', [level, level + 1], 0)], schedule(state, POKAL_AT))
  if (pokal.teams.length >= 8) {
    if (pokal.teams.length < 16) pokal.teams = pokal.teams.slice(0, 8)
    pokal.rounds = pokal.rounds.slice(pokal.rounds.length - Math.log2(pokal.teams.length))
    draw(pokal, pokal.teams.map((t) => t.id), rng)
    state.youthCups.push(pokal)
    news.push(`${pokal.name}: Die U19 trifft ${pokal.rounds[0].name === 'Achtelfinale' ? 'im Achtelfinale' : 'zum Auftakt'} auf ${opponentName(pokal, pokal.rounds[0].matches)}.`)
  }
  if (euroQualified(state)) {
    const euro = makeCup(state, 'europa', 'U19', EURO_NAME, [ownTeam(state, 'U19'), ...european(state, rng, 15)], schedule(state, EURO_AT))
    if (euro.teams.length === 16) {
      draw(euro, euro.teams.map((t) => t.id), rng)
      state.youthCups.push(euro)
      news.push(`${EURO_NAME}: Die U19 spielt gegen Europas beste Talente – im Achtelfinale wartet ${opponentName(euro, euro.rounds[0].matches)}.`)
    }
  }
  return news
}

function teamOf(cup: YouthCup, id: string): YouthCupTeam | undefined {
  return cup.teams.find((t) => t.id === id)
}

function opponentName(cup: YouthCup, matches: YouthCupMatch[]): string {
  const own = cup.teams.find((t) => t.own)?.id
  const m = matches.find((x) => x.a === own || x.b === own)
  if (!m) return '–'
  return teamOf(cup, m.a === own ? m.b : m.a)?.name ?? '–'
}

/** Stärke eines Teams im Wettbewerb: das eigene aus dem Kader (mit Videoanalyse etwas besser) */
function ratingIn(state: GameState, cup: YouthCup, id: string): number {
  const t = teamOf(cup, id)
  if (!t?.own) return t?.rating ?? 30
  return teamRating(state, id) + (hasDept(state, 'video') ? VIDEO_BONUS : 0) + youthCoachBonus(staffLevel(state, 'jugend'))
}

export function winnerOf(m: YouthCupMatch): string | undefined {
  if (m.ga === undefined || m.gb === undefined) return undefined
  if (m.ga !== m.gb) return m.ga > m.gb ? m.a : m.b
  if (m.pens) return m.pens[0] > m.pens[1] ? m.a : m.b
  return undefined
}

/** Eine Runde spielen und die nächste auslosen; Meldungen für das eigene Team (verändert state) */
function playRound(state: GameState, cup: YouthCup): string[] {
  const rng = createRng(`jugendpokal:${state.seed}:${cup.season}:${cup.id}:${cup.current}`)
  const round = cup.rounds[cup.current]
  const final = cup.current === cup.rounds.length - 1
  const news: string[] = []
  const winners: string[] = []
  for (const m of round.matches) {
    const ra = ratingIn(state, cup, m.a)
    const rb = ratingIn(state, cup, m.b)
    const [ga, gb] = quickScore(rng, ra, rb, final)
    m.ga = ga
    m.gb = gb
    if (ga === gb) m.pens = penaltyShootout(rng, ra, rb)
    const ownA = !!teamOf(cup, m.a)?.own
    const ownB = !!teamOf(cup, m.b)?.own
    if (ownA || ownB) {
      // Torschützen ohne Einfluss auf die Ligastatistik der Jugend
      m.events = youthMatch(state, ownA ? m.a : m.b, ownA, ga, gb, rng, false)
      news.push(cupNews(state, cup, round.name, m, ownA))
    }
    winners.push(winnerOf(m)!)
  }
  cup.current++
  if (cup.current < cup.rounds.length) draw(cup, winners, rng)
  else {
    cup.winnerId = winners[0]
    if (teamOf(cup, cup.winnerId)?.own) {
      const s = state.stats
      if (cup.kind === 'pokal') s.youthCupWins = (s.youthCupWins ?? 0) + 1
      else if (cup.kind === 'europa') s.youthEuro = (s.youthEuro ?? 0) + 1
      else s.youthChampion = (s.youthChampion ?? 0) + 1
      news.push(`Titel für die Akademie: Die ${cup.group} gewinnt ${cup.kind === 'pokal' ? 'den' : cup.kind === 'europa' ? 'den' : 'die'} ${cup.name}!`)
    }
  }
  return news
}

function resultText(m: YouthCupMatch, ownFirst: boolean): string {
  const [x, y] = ownFirst ? [m.ga!, m.gb!] : [m.gb!, m.ga!]
  const pens = m.pens ? (ownFirst ? m.pens : [m.pens[1], m.pens[0]]) : null
  return `${x}:${y}${pens ? ` (i. E. ${pens[0]}:${pens[1]})` : ''}`
}

function cupNews(state: GameState, cup: YouthCup, roundName: string, m: YouthCupMatch, ownA: boolean): string {
  const opp = teamOf(cup, ownA ? m.b : m.a)!
  const won = winnerOf(m) === (ownA ? m.a : m.b)
  const scorers = scorerText(state, m.events ?? [], ownA)
  const res = resultText(m, ownA)
  const verdict = won ? (cup.current === cup.rounds.length - 1 ? 'Finale gewonnen' : 'weiter') : `ausgeschieden ${roundName === 'Finale' ? 'im Finale' : `im ${roundName}`}`
  return `${cup.group} · ${cup.name}, ${roundName}: ${res} gegen ${opp.name} – ${verdict}.${scorers ? ` Tore: ${scorers}.` : ''}`
}

/** „Müller 2, Schmidt“ */
export function scorerText(state: Pick<GameState, 'players'>, events: MatchEvent[], home: boolean): string {
  const counts = new Map<string, number>()
  for (const e of events) {
    if (e.type !== 'goal' || !e.playerId || (e.side === 'home') !== home) continue
    counts.set(e.playerId, (counts.get(e.playerId) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([id, n]) => {
      const p = state.players[id]
      return p ? `${p.lastName}${n > 1 ? ` ${n}` : ''}` : null
    })
    .filter((x): x is string => !!x)
    .join(', ')
}

/** Nach jedem Spieltag: fällige Runden spielen (bis `upTo`, Standard: gespielte Spieltage). Verändert state. */
export function playYouthCups(state: GameState, upTo = state.season.played): string[] {
  if (state.gameOver) return []
  const news: string[] = []
  for (const cup of seasonCups(state)) {
    if (cup.kind === 'endrunde') continue
    while (cup.current < cup.rounds.length && cup.rounds[cup.current].at <= upTo) news.push(...playRound(state, cup))
  }
  return news
}

/**
 * Saisonende (Jugendligen fertig): Die ersten zwei der U19- und der U17-Liga
 * spielen die Endrunde um die Meisterschaft. Verändert state.
 */
export function playEndrunde(state: GameState): string[] {
  if (state.gameOver) return []
  const news: string[] = []
  const level = userLeague(state).level
  const verband = regionById(state.bezirk).verband
  for (const group of YOUTH_GROUPS) {
    if (group === 'U15') continue
    const league = youthLeague(state, group)
    if (!league || league.played < league.matchdays.length) continue
    const own = youthIdOf(state.userTeamId, group)
    const place = leagueTable(state, league).findIndex((r) => r.teamId === own) + 1
    if (place < 1 || place > ENDRUNDE_PLACES) continue
    const rng = createRng(`endrunde:${state.seed}:${state.season.number}:${group}`)
    const levels: [number, number] = level <= 2 ? [1, 2] : [level, level]
    const name = championshipName(level, verband, group)
    const cup = makeCup(state, 'endrunde', group, name, [ownTeam(state, group), ...domestic(state, rng, 7, group, levels, 3)], [])
    if (cup.teams.length < 8) continue
    for (const r of cup.rounds) r.at = league.matchdays.length
    draw(cup, cup.teams.map((t) => t.id), rng)
    ;(state.youthCups ??= []).push(cup)
    news.push(`${group}: Als ${place === 1 ? 'Meister' : 'Zweiter'} der ${league.name} spielt die ${group} die Endrunde um die ${name}.`)
    while (cup.current < cup.rounds.length) news.push(...playRound(state, cup))
  }
  return news
}

// ---------------------------------------------------------------- Stand im Wettbewerb

export interface CupStatus {
  /** z. B. „Sieger“, „im Halbfinale“, „Aus im Viertelfinale“ */
  text: string
  out: boolean
  won: boolean
  /** nächster Gegner und Spieltag (falls noch im Wettbewerb) */
  next?: { opponent: string; at: number; round: string }
}

export function cupStatus(cup: YouthCup): CupStatus {
  const own = cup.teams.find((t) => t.own)?.id
  if (cup.winnerId && cup.winnerId === own) return { text: 'Sieger', out: false, won: true }
  for (let i = 0; i < cup.current; i++) {
    const m = cup.rounds[i].matches.find((x) => x.a === own || x.b === own)
    if (m && winnerOf(m) !== own) return { text: cup.rounds[i].name === 'Finale' ? 'Finalist' : `Aus im ${cup.rounds[i].name}`, out: true, won: false }
  }
  if (cup.current >= cup.rounds.length) return { text: 'beendet', out: true, won: false }
  const round = cup.rounds[cup.current]
  const m = round.matches.find((x) => x.a === own || x.b === own)
  const opp = m ? teamOf(cup, m.a === own ? m.b : m.a) : undefined
  return {
    text: round.name === 'Finale' ? 'im Finale' : `im ${round.name}`,
    out: false,
    won: false,
    ...(opp ? { next: { opponent: opp.name, at: round.at, round: round.name } } : {}),
  }
}

/** Ruf der Akademie: Titel und weite Wege in den Wettbewerben dieser Saison */
export function cupReputation(state: GameState): { n: number; why: string }[] {
  const out: { n: number; why: string }[] = []
  for (const cup of seasonCups(state)) {
    const st = cupStatus(cup)
    if (cup.kind === 'endrunde' && st.won) out.push({ n: isNational(cup) ? (cup.group === 'U19' ? 6 : 4) : cup.group === 'U19' ? 3 : 2, why: `${cup.group} gewinnt die ${cup.name}` })
    if (cup.kind === 'pokal' && st.won) out.push({ n: 3, why: `${cup.group} gewinnt den ${cup.name}` })
    if (cup.kind === 'europa') {
      if (st.won) out.push({ n: 8, why: `${cup.group} gewinnt den ${cup.name}` })
      else if (st.text === 'Finalist' || st.text === 'Aus im Halbfinale') out.push({ n: 3, why: `${cup.group} im ${cup.name} weit gekommen` })
    }
  }
  return out
}

// ---------------------------------------------------------------- Jugendticker

export interface TickerLine {
  group: YouthGroup
  /** Liga- oder Wettbewerbsname */
  comp: string
  opponent: string
  home: boolean
  goalsFor: number
  goalsAgainst: number
  pens?: [number, number]
  scorers: string
  /** an diesem Spieltag gespielt */
  fresh: boolean
}

/**
 * Jugendticker: das letzte Spiel jedes Jahrgangs (Liga) und die
 * Pokalspiele dieses Spieltags. `fresh` markiert, was gerade gespielt wurde.
 */
export function youthTicker(state: GameState): TickerLine[] {
  const lines: TickerLine[] = []
  if (state.gameOver) return lines
  const own = userLeague(state)
  const rounds = own.matchdays.length
  const played = own.played
  for (const group of YOUTH_GROUPS) {
    const l = youthLeague(state, group)
    if (!l || l.played === 0) continue
    const id = youthIdOf(state.userTeamId, group)
    const m = l.matchdays[l.played - 1].find((x) => x.homeId === id || x.awayId === id)
    if (!m?.result) continue
    const home = m.homeId === id
    const before = played <= 0 ? 0 : Math.round(((played - 1) * l.matchdays.length) / rounds)
    const opp = state.teams.find((t) => t.id === (home ? m.awayId : m.homeId))
    lines.push({
      group,
      comp: l.name,
      opponent: opp?.name ?? '–',
      home,
      goalsFor: home ? m.result.homeGoals : m.result.awayGoals,
      goalsAgainst: home ? m.result.awayGoals : m.result.homeGoals,
      scorers: scorerText(state, m.result.events ?? [], home),
      fresh: before < l.played,
    })
  }
  for (const cup of seasonCups(state)) {
    if (cup.kind === 'endrunde') continue
    for (const r of cup.rounds) {
      if (r.at !== played) continue
      for (const m of r.matches) {
        const ownA = !!teamOf(cup, m.a)?.own
        if (!ownA && !teamOf(cup, m.b)?.own) continue
        if (m.ga === undefined) continue
        lines.push({
          group: cup.group,
          comp: `${cup.name}, ${r.name}`,
          opponent: teamOf(cup, ownA ? m.b : m.a)?.name ?? '–',
          home: ownA,
          goalsFor: ownA ? m.ga : m.gb!,
          goalsAgainst: ownA ? m.gb! : m.ga,
          ...(m.pens ? { pens: (ownA ? m.pens : [m.pens[1], m.pens[0]]) as [number, number] } : {}),
          scorers: scorerText(state, m.events ?? [], ownA),
          fresh: true,
        })
      }
    }
  }
  return lines
}

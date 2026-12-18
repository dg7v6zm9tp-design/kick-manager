// Europapokal: Meisterpokal, Europapokal und Konferenzpokal mit je 36 Vereinen.
// Ligaphase mit 8 Spielen (je zwei Gegner aus jedem der vier Töpfe, vier Heim-
// und vier Auswärtsspiele), danach Play-offs der Plätze 9–24, Achtel-, Viertel-
// und Halbfinale mit Hin- und Rückspiel und ein Finale auf neutralem Platz.
// Deutsche Startplätze kommen aus der Bundesliga-Tabelle und dem DFB-Pokal.
// Das Spiel des eigenen Vereins läuft über die Match-Engine, alles andere per
// Schnellsimulation.
import { EURO_CLUBS, GERMAN_2025, type EuroClubSeed } from '../data/europe'
import type { CupTie, EuroComp, EuroKind, EuroTie, GameState, MatchResult, TableRow, Team } from '../types'
import { createCupMatch, cupLevel, involves, resultText, settleUserKnockout, type CupMatch } from './cup'
import { book, gatePrice } from './finance'
import { clamp, generateCrest } from './generator'
import { quickMatchFatigue } from './fitness'
import { runToEnd, type MatchState } from './match'
import { leagueById, newsItem, teamById } from './query'
import { penaltyShootout, quickScore } from './quicksim'
import { createRng, hashSeed, type Rng } from './rng'
import { fansAfterCup, shiftFans } from './fans'
import { attendanceFor } from './season'
import { recordUserMatch } from './stats'
import { leagueTable } from './table'
import { budgetFor, teamRating } from './world'

export const EURO_ORDER: EuroKind[] = ['meister', 'europa', 'konferenz']
export const EURO_NAMES: Record<EuroKind, string> = { meister: 'Meisterpokal', europa: 'Europapokal', konferenz: 'Konferenzpokal' }
/** Kürzel für IDs */
const KEY: Record<EuroKind, string> = { meister: 'mp', europa: 'ep', konferenz: 'kp' }
/** Liga-ID der europäischen Vereine (außerhalb des Ligensystems) */
export const POOL_EUROPA = 'europa'

export const EURO_SIZE = 36
export const LEAGUE_DAYS = 8
/** Plätze 1–8 direkt im Achtelfinale, 9–24 in den Play-offs */
export const DIRECT = 8
export const PLAYOFF_LAST = 24
/** Deutsche Startplätze über die Bundesliga (Europapokal: Platz 5 und der DFB-Pokal-Sieger) */
export const GERMAN_SLOTS: Record<EuroKind, number> = { meister: 4, europa: 2, konferenz: 1 }

export const KO_NAMES = ['Play-offs', 'Achtelfinale', 'Viertelfinale', 'Halbfinale', 'Finale']
const FINAL = KO_NAMES.length - 1

export interface EuroDate {
  name: string
  short: string
  /** -1 = Ligaphase, sonst Index der K.-o.-Runde */
  ko: number
  /** Ligaphase: Spieltag 0–7; K.-o.: 0 = Hinspiel, 1 = Rückspiel */
  leg: number
}

export const EURO_DATES: EuroDate[] = [
  ...Array.from({ length: LEAGUE_DAYS }, (_, i) => ({ name: `Ligaphase, ${i + 1}. Spieltag`, short: `${i + 1}.`, ko: -1, leg: i })),
  { name: 'Play-offs, Hinspiel', short: 'PO 1', ko: 0, leg: 0 },
  { name: 'Play-offs, Rückspiel', short: 'PO 2', ko: 0, leg: 1 },
  { name: 'Achtelfinale, Hinspiel', short: 'AF 1', ko: 1, leg: 0 },
  { name: 'Achtelfinale, Rückspiel', short: 'AF 2', ko: 1, leg: 1 },
  { name: 'Viertelfinale, Hinspiel', short: 'VF 1', ko: 2, leg: 0 },
  { name: 'Viertelfinale, Rückspiel', short: 'VF 2', ko: 2, leg: 1 },
  { name: 'Halbfinale, Hinspiel', short: 'HF 1', ko: 3, leg: 0 },
  { name: 'Halbfinale, Rückspiel', short: 'HF 2', ko: 3, leg: 1 },
  { name: 'Finale', short: 'Finale', ko: FINAL, leg: 0 },
]

/** Termine bei 34 Bundesliga-Spieltagen (Ligaphase bis Januar, Finale vor dem letzten Spieltag) */
const AT_34 = [3, 5, 7, 9, 12, 14, 18, 19, 22, 23, 25, 26, 28, 29, 31, 32, 33]

/** Termine passend zur Zahl der Spieltage der eigenen Liga */
export function euroSchedule(rounds: number): number[] {
  return AT_34.map((a) => clamp(Math.round((a * rounds) / 34), 0, Math.max(0, rounds - 1)))
}

export interface EuroPrize {
  start: number
  win: number
  draw: number
  /** Erreichen von Play-offs, Achtel-, Viertel-, Halbfinale und Finale */
  rounds: number[]
  winner: number
}

/** Prämien angelehnt an die echten Beträge */
export const EURO_PRIZES: Record<EuroKind, EuroPrize> = {
  meister: { start: 18_620_000, win: 2_100_000, draw: 700_000, rounds: [1_000_000, 11_000_000, 12_500_000, 15_000_000, 18_500_000], winner: 6_500_000 },
  europa: { start: 4_310_000, win: 450_000, draw: 150_000, rounds: [300_000, 1_750_000, 3_000_000, 4_500_000, 7_000_000], winner: 6_000_000 },
  konferenz: { start: 3_170_000, win: 400_000, draw: 133_000, rounds: [200_000, 800_000, 1_300_000, 2_500_000, 4_000_000], winner: 3_000_000 },
}

/** Zuschauer beim Finale (neutraler Ort) */
export const FINAL_CROWD: Record<EuroKind, number> = { meister: 64_000, europa: 50_000, konferenz: 40_000 }
/** Europapokalabende ziehen mehr Zuschauer, die Karten sind teurer */
export const EURO_DEMAND = 1.4
export const EURO_TICKET = 1.5

// ---------------------------------------------------------------- Vereine

/** Europäische Vereine (außerhalb des Ligensystems) */
export function euroPool(state: Pick<GameState, 'teams'>): Team[] {
  return state.teams.filter((t) => t.leagueId === POOL_EUROPA)
}

function seedOf(team: Team): EuroClubSeed | undefined {
  return EURO_CLUBS.find((c) => c.name === team.name)
}

function euroTeam(seed: EuroClubSeed, id: string, rng: Rng): Team {
  const salaryBudget = budgetFor(seed.rating)
  return {
    id,
    name: seed.name,
    shortName: seed.short,
    abbr: seed.abbr,
    colors: { primary: seed.colors[0], secondary: seed.colors[1] },
    crest: generateCrest(rng),
    reputation: clamp(seed.rating + 5, 1, 99),
    tactics: { formation: '4-3-3', style: 'ausgewogen', pressing: 'mittel' },
    lineup: [],
    balance: salaryBudget,
    salaryBudget,
    stadium: { name: seed.stadium, capacity: seed.capacity },
    leagueId: POOL_EUROPA,
    rating: seed.rating,
    reserve: false,
    country: seed.country,
  }
}

/** Legt die europäischen Vereine an, falls sie fehlen (auch für alte Spielstände) */
export function ensureEuroPool(state: GameState): void {
  if (state.teams.some((t) => t.leagueId === POOL_EUROPA)) return
  const rng = createRng(hashSeed(`${state.seed}:europa`))
  for (const seed of EURO_CLUBS) state.teams.push(euroTeam(seed, `t${state.nextId++}`, rng))
}

/** Stärke der europäischen Vereine schwankt von Saison zu Saison um ihren Grundwert */
export function driftEuroRatings(state: GameState, rng: Rng): void {
  for (const team of euroPool(state)) {
    const base = seedOf(team)?.rating ?? team.rating
    team.rating = clamp(Math.round(base + (team.rating - base) * 0.5 + rng.normal(0, 2)), 40, 92)
    team.salaryBudget = budgetFor(team.rating)
    team.balance = team.salaryBudget
  }
}

/** Länderkürzel eines Vereins (deutsche Vereine: GER) */
export function countryOf(state: Pick<GameState, 'teams'>, teamId: string): string {
  return state.teams.find((t) => t.id === teamId)?.country ?? 'GER'
}

// ---------------------------------------------------------------- Startplätze

export type EuroEntrants = Record<EuroKind, string[]>

/** Deutsche Teilnehmer der ersten Saison (echte Starter 2025/26) */
export function firstSeasonEntrants(state: Pick<GameState, 'teams' | 'leagues'>): EuroEntrants {
  const bl = state.leagues.find((l) => l.kind === 'liga' && l.level === 1)
  const ids = (shorts: string[]) =>
    shorts.map((s) => state.teams.find((t) => t.shortName === s && bl?.teamIds.includes(t.id))?.id).filter((id): id is string => !!id)
  return { meister: ids(GERMAN_2025[1]), europa: ids(GERMAN_2025[2]), konferenz: ids(GERMAN_2025[3]) }
}

/**
 * Deutsche Teilnehmer der nächsten Saison aus der Abschlusstabelle der Bundesliga
 * (vor Auf- und Abstieg aufrufen): Platz 1–4 Meisterpokal, Platz 5 und der
 * DFB-Pokal-Sieger Europapokal (ist er schon dabei, rückt der Nächste nach),
 * der nächste Platz Konferenzpokal.
 */
export function germanEntrants(state: GameState): EuroEntrants {
  const out: EuroEntrants = { meister: [], europa: [], konferenz: [] }
  const bl = state.leagues.find((l) => l.kind === 'liga' && l.level === 1)
  if (!bl) return out
  const ok = (id: string | undefined) => {
    const t = id ? state.teams.find((x) => x.id === id) : undefined
    return !!t && !t.reserve && !t.youthOf && !t.country
  }
  const table = leagueTable(state, bl)
    .map((r) => r.teamId)
    .filter(ok)
  const taken = new Set<string>()
  const next = () => {
    const id = table.find((x) => !taken.has(x))
    if (id) taken.add(id)
    return id
  }
  const push = (k: EuroKind, id: string | undefined) => {
    if (id) out[k].push(id)
  }
  for (let i = 0; i < GERMAN_SLOTS.meister; i++) push('meister', next())
  push('europa', next())
  const dfb = state.cups.find((c) => c.kind === 'dfb')?.winnerId
  if (dfb && ok(dfb) && !taken.has(dfb)) {
    taken.add(dfb)
    out.europa.push(dfb)
  } else push('europa', next())
  push('konferenz', next())
  return out
}

// ---------------------------------------------------------------- Auslosung

type Pair = [string, string]

/** Paarungen der Töpfe an den sechs Topf-gegen-Topf-Spieltagen */
const POT_PAIRINGS = [
  [
    [0, 1],
    [2, 3],
  ],
  [
    [0, 2],
    [1, 3],
  ],
  [
    [0, 3],
    [1, 2],
  ],
]

/**
 * Spieltage der Ligaphase aus vier Töpfen zu je neun Vereinen: je zwei Gegner
 * aus jedem Topf, vier Heim- und vier Auswärtsspiele, an jedem Spieltag spielt
 * jeder Verein genau einmal. `shifts` legt je Topfpaar (sechs Stück) die zwei
 * Verschiebungen fest. null, wenn eine Paarung doppelt vorkäme.
 */
export function buildLeagueDays(pots: string[][], shifts: [number, number][]): Pair[][] | null {
  const days: Pair[][] = []
  let n = 0
  // Topf gegen Topf: zwei Spieltage je Paarung von Töpfen
  for (const pairing of POT_PAIRINGS) {
    const first: Pair[] = []
    const second: Pair[] = []
    for (const [x, y] of pairing) {
      const [s1, s2] = shifts[n++]
      for (let i = 0; i < 9; i++) {
        first.push([pots[x][i], pots[y][(i + s1) % 9]])
        second.push([pots[y][(i + s2) % 9], pots[x][i]])
      }
    }
    days.push(first, second)
  }
  // Gegner aus dem eigenen Topf: Kreis c0–c8, je Spieltag vier Spiele, der
  // Übrige spielt gegen den Übrigen eines Nachbartopfs
  const a: Pair[] = []
  const b: Pair[] = []
  pots.forEach((c, p) => {
    const forward = p % 2 === 0
    const edge = (k: number): Pair => (forward ? [c[k], c[k + 1]] : [c[k + 1], c[k]])
    for (const k of [0, 2, 4, 6]) a.push(edge(k))
    for (const k of [1, 3, 5, 7]) b.push(edge(k))
  })
  for (const [x, y] of [
    [0, 1],
    [2, 3],
  ]) {
    a.push([pots[x][8], pots[y][8]])
    b.push([pots[y][0], pots[x][0]])
  }
  days.push(a, b)
  const seen = new Set<string>()
  for (const day of days) {
    for (const [h, w] of day) {
      const key = h < w ? `${h}|${w}` : `${w}|${h}`
      if (seen.has(key)) return null
      seen.add(key)
    }
  }
  return days
}

function randomShifts(rng: Rng): [number, number][] {
  return Array.from({ length: 6 }, (): [number, number] => {
    const s1 = rng.int(0, 8)
    return [s1, (s1 + rng.int(1, 8)) % 9]
  })
}

/**
 * Lost die Ligaphase aus (Töpfe nach Stärke) und vermeidet Duelle von Vereinen
 * desselben Landes: zufällige Startauslosungen, dann Tausch innerhalb der Töpfe,
 * solange es nicht schlechter wird.
 */
export function drawLeaguePhase(state: Pick<GameState, 'teams' | 'players'>, kind: EuroKind, teamIds: string[], rng: Rng): CupTie[][] {
  const sorted = [...teamIds].sort((x, y) => teamRating(state, y) - teamRating(state, x) || x.localeCompare(y))
  const country = new Map(teamIds.map((id) => [id, countryOf(state, id)]))
  const clashes = (days: Pair[][]) => {
    let n = 0
    for (const day of days) for (const [h, w] of day) if (country.get(h) === country.get(w)) n++
    return n
  }
  let best: Pair[][] | null = null
  let bestClash = Infinity
  for (let attempt = 0; attempt < 20 && bestClash > 0; attempt++) {
    const pots = [0, 1, 2, 3].map((k) => rng.shuffle(sorted.slice(k * 9, k * 9 + 9)))
    const shifts = randomShifts(rng)
    let days = buildLeagueDays(pots, shifts)
    if (!days) continue
    let clash = clashes(days)
    for (let step = 0; step < 300 && clash > 0; step++) {
      const pot = pots[rng.int(0, 3)]
      const i = rng.int(0, 8)
      const j = rng.int(0, 8)
      if (i === j) continue
      ;[pot[i], pot[j]] = [pot[j], pot[i]]
      const next = buildLeagueDays(pots, shifts)
      const c = next ? clashes(next) : Infinity
      if (next && c <= clash) {
        days = next
        clash = c
      } else [pot[i], pot[j]] = [pot[j], pot[i]]
    }
    if (clash < bestClash) {
      best = days
      bestClash = clash
    }
  }
  if (!best) throw new Error('Ligaphase konnte nicht ausgelost werden')
  return rng.shuffle(best).map((day, d) => day.map(([homeId, awayId], i) => ({ id: `${KEY[kind]}${d + 1}-${i + 1}`, homeId, awayId })))
}

/** Startplätze je Land und Wettbewerb wie in der Saison 2025/26 */
function countryQuota(): Record<EuroKind, Map<string, number>> {
  const quota: Record<EuroKind, Map<string, number>> = { meister: new Map(), europa: new Map(), konferenz: new Map() }
  for (const c of EURO_CLUBS) {
    if (!c.tier) continue
    const m = quota[EURO_ORDER[c.tier - 1]]
    m.set(c.country, (m.get(c.country) ?? 0) + 1)
  }
  return quota
}

/** Tabelle der Ligaphase */
export function euroTable(state: Pick<GameState, 'teams'>, comp: EuroComp): TableRow[] {
  return leagueTable(state, { teamIds: comp.teamIds, matchdays: comp.league })
}

/**
 * Lost eine K.-o.-Runde aus. Play-offs: Plätze 9–16 gegen 17–24 (9/10 gegen
 * 23/24 usw.), Achtelfinale: Plätze 1–8 gegen die Play-off-Sieger (1/2 gegen die
 * Sieger aus 15/16 gegen 17/18 usw.), danach frei. Der in der Ligaphase besser
 * platzierte Verein hat im Rückspiel Heimrecht; das Finale ist auf neutralem Platz.
 */
export function drawKnockout(state: Pick<GameState, 'teams'>, comp: EuroComp, r: number, rng: Rng): EuroTie[] {
  const order = euroTable(state, comp).map((row) => row.teamId)
  const rank = new Map(order.map((id, i) => [id, i]))
  const pairs: Pair[] = []
  if (r === 0) {
    for (let g = 0; g < 4; g++) {
      const others = rng.shuffle([order[22 - 2 * g], order[23 - 2 * g]])
      pairs.push([order[8 + 2 * g], others[0]], [order[9 + 2 * g], others[1]])
    }
  } else if (r === 1) {
    const po = comp.ko[0]
    for (let k = 0; k < 4; k++) {
      const g = 3 - k
      const winners = rng.shuffle([po[2 * g].winnerId!, po[2 * g + 1].winnerId!])
      pairs.push([order[2 * k], winners[0]], [order[2 * k + 1], winners[1]])
    }
  } else {
    const drawn = rng.shuffle(comp.ko[r - 1].map((t) => t.winnerId!))
    for (let i = 0; i + 1 < drawn.length; i += 2) {
      const [x, y] = [drawn[i], drawn[i + 1]]
      pairs.push(rank.get(x)! <= rank.get(y)! ? [x, y] : [y, x])
    }
  }
  return pairs.map(([seedId, otherId], i): EuroTie => {
    const id = `${KEY[comp.kind]}k${r + 1}-${i + 1}`
    const legs: CupTie[] =
      r === FINAL
        ? [{ id: `${id}-1`, homeId: seedId, awayId: otherId, neutral: true }]
        : [
            { id: `${id}-1`, homeId: otherId, awayId: seedId },
            { id: `${id}-2`, homeId: seedId, awayId: otherId },
          ]
    return { id, seedId, otherId, legs }
  })
}

/** Neue Wettbewerbe: Titelverteidiger, deutsche Starter, aufgefüllt mit europäischen Vereinen */
export function createEuro(state: GameState, german: EuroEntrants, rng: Rng): string[] {
  const holders: Partial<Record<EuroKind, string>> = {}
  for (const c of state.euro) if (c.winnerId) holders[c.kind] = c.winnerId
  state.euroWinners = holders
  ensureEuroPool(state)
  const exists = new Set(state.teams.map((t) => t.id))
  const lists: EuroEntrants = { meister: [], europa: [], konferenz: [] }
  const used = new Set<string>()
  const add = (k: EuroKind, id: string | undefined) => {
    if (!id || used.has(id) || !exists.has(id) || lists[k].length >= EURO_SIZE) return
    used.add(id)
    lists[k].push(id)
  }
  // Titelverteidiger: Sieger von Meister- und Europapokal spielen im Meisterpokal, der Konferenzpokal-Sieger im Europapokal
  add('meister', holders.meister)
  add('meister', holders.europa)
  add('europa', holders.konferenz)
  for (const k of EURO_ORDER) for (const id of german[k]) add(k, id)
  // Europäische Vereine nach Länderkontingenten (wie 2025/26), innerhalb eines Landes nach Stärke
  const foreign = euroPool(state)
  const tierOf = new Map(EURO_CLUBS.map((c) => [c.name, c.tier || 4]))
  const ranked =
    state.season.number === 1
      ? [...foreign].sort((x, y) => tierOf.get(x.name)! - tierOf.get(y.name)! || y.rating - x.rating)
      : foreign
          .map((t) => ({ t, key: t.rating + rng.normal(0, 3) }))
          .sort((x, y) => y.key - x.key)
          .map((x) => x.t)
  const quota = countryQuota()
  for (const k of EURO_ORDER) {
    const taken = new Map<string, number>()
    for (const t of ranked) {
      const c = t.country!
      if (used.has(t.id) || (taken.get(c) ?? 0) >= (quota[k].get(c) ?? 0)) continue
      taken.set(c, (taken.get(c) ?? 0) + 1)
      add(k, t.id)
    }
    // restliche Plätze ohne Kontingent auffüllen
    for (const t of ranked) add(k, t.id)
  }

  const rounds = leagueById(state, teamById(state, state.userTeamId).leagueId)?.matchdays.length ?? 34
  const at = euroSchedule(rounds)
  state.euro = []
  const news: string[] = []
  for (const kind of EURO_ORDER) {
    const teamIds = lists[kind]
    if (teamIds.length < EURO_SIZE) continue
    const comp: EuroComp = { kind, name: EURO_NAMES[kind], teamIds, league: drawLeaguePhase(state, kind, teamIds, rng), ko: [], at: [...at], current: 0 }
    state.euro.push(comp)
    for (const id of teamIds) book(state, id, EURO_PRIZES[kind].start, 'europa', `${comp.name}: Startprämie`)
    if (teamIds.includes(state.userTeamId)) {
      const opponents = comp.league.map((day) => {
        const m = day.find((t) => involves(t, state.userTeamId))!
        const home = m.homeId === state.userTeamId
        return `${teamById(state, home ? m.awayId : m.homeId).shortName} (${home ? 'H' : 'A'})`
      })
      news.push(`${comp.name}: Die Ligaphase ist ausgelost – deine Gegner: ${opponents.join(', ')}.`)
    }
  }
  return news
}

// ---------------------------------------------------------------- Abfragen

/** Spiele eines Termins */
export function euroMatchesAt(comp: EuroComp, i: number): CupTie[] {
  const d = EURO_DATES[i]
  if (!d) return []
  if (d.ko < 0) return comp.league[d.leg] ?? []
  return (comp.ko[d.ko] ?? []).map((t) => t.legs[d.leg]).filter((m): m is CupTie => !!m)
}

/** Entscheidungsspiel eines Duells (Rückspiel oder Finale) */
export function isDecider(i: number): boolean {
  const d = EURO_DATES[i]
  return !!d && d.ko >= 0 && (d.leg === 1 || d.ko === FINAL)
}

/** Duell, zu dem ein Spiel gehört */
export function tieOf(comp: EuroComp, matchId: string): EuroTie | undefined {
  for (const round of comp.ko) for (const t of round) if (t.legs.some((l) => l.id === matchId)) return t
  return undefined
}

/** Rückspiel: Tore aus dem Hinspiel aus Sicht des Rückspiels [Heim, Gast] */
export function aggregateFor(comp: EuroComp, matchId: string): [number, number] | undefined {
  const tie = tieOf(comp, matchId)
  if (!tie || tie.legs.length < 2 || tie.legs[1].id !== matchId) return undefined
  const first = tie.legs[0].result
  return first ? [first.awayGoals, first.homeGoals] : [0, 0]
}

/** Wettbewerb, in dem ein Verein in dieser Saison antritt */
export function euroOf(state: Pick<GameState, 'euro'>, teamId: string): EuroComp | undefined {
  return state.euro.find((c) => c.teamIds.includes(teamId))
}

export interface EuroFixture {
  comp: EuroComp
  /** Index in EURO_DATES */
  index: number
  tie: CupTie
  /** Rückspiel: Hinspieltore aus Sicht dieser Partie */
  aggregate?: [number, number]
  knockout: boolean
}

/** Nächstes Europapokalspiel des eigenen Vereins (falls bekannt) */
export function nextEuroMatch(state: Pick<GameState, 'euro' | 'userTeamId'>): EuroFixture | undefined {
  const comp = euroOf(state, state.userTeamId)
  if (!comp) return undefined
  for (let i = comp.current; i < EURO_DATES.length; i++) {
    const matches = euroMatchesAt(comp, i)
    if (matches.length === 0) return undefined
    const tie = matches.find((m) => involves(m, state.userTeamId) && !m.result)
    if (tie) return { comp, index: i, tie, aggregate: aggregateFor(comp, tie.id), knockout: isDecider(i) }
  }
  return undefined
}

/** Europapokalspiel des eigenen Vereins, das jetzt (vor dem nächsten Liga-Spieltag) ansteht */
export function dueEuroMatch(state: Pick<GameState, 'euro' | 'userTeamId' | 'season'>): EuroFixture | undefined {
  const next = nextEuroMatch(state)
  return next && next.index === next.comp.current && next.comp.at[next.index] <= state.season.played ? next : undefined
}

/** Bereitet ein Europapokalspiel mit der Match-Engine vor */
export function createEuroMatch(state: GameState, fx: EuroFixture, userAutoSubs = false): CupMatch {
  return createCupMatch(state, fx.tie, userAutoSubs, { knockout: fx.knockout, ...(fx.aggregate ? { aggregate: fx.aggregate } : {}) })
}

/** Erreichte Runde eines Vereins, z. B. "Meisterpokal: Viertelfinale" oder "Europapokal: Ligaphase (Platz 27)" */
export function euroResultText(state: Pick<GameState, 'euro' | 'userTeamId' | 'teams'>, teamId = state.userTeamId): string | undefined {
  const comp = euroOf(state, teamId)
  if (!comp) return undefined
  if (comp.winnerId === teamId) return `${comp.name}: Sieger`
  let reached = -1
  comp.ko.forEach((round, r) => {
    if (round.some((t) => t.seedId === teamId || t.otherId === teamId)) reached = r
  })
  if (reached >= 0) return `${comp.name}: ${KO_NAMES[reached]}`
  if (comp.current >= LEAGUE_DAYS) {
    const place = euroTable(state, comp).findIndex((r) => r.teamId === teamId) + 1
    return `${comp.name}: Ligaphase (Platz ${place})`
  }
  return `${comp.name}: Ligaphase`
}

/** Lesbare Bilanz aus euroResultText, z. B. "Meisterpokal: Aus im Viertelfinale" */
export function describeEuroResult(text: string): string {
  const i = text.lastIndexOf(': ')
  const name = text.slice(0, i)
  const stage = text.slice(i + 2)
  if (stage === 'Sieger') return `${name} gewonnen!`
  if (stage === 'Finale') return `${name}: im Finale unterlegen`
  if (stage.startsWith('Ligaphase')) return `${name}: Aus in der ${stage}`
  return `${name}: Aus ${stage === 'Play-offs' ? 'in den Play-offs' : `im ${stage}`}`
}

/** Ergebnis eines Rückspiels mit Gesamtstand, z. B. "2:1 (Gesamt 3:3), 4:2 i. E." */
export function legText(r: MatchResult, aggregate?: [number, number]): string {
  if (!aggregate) return resultText(r)
  const base = `${r.homeGoals}:${r.awayGoals}${r.extraTime ? ' n. V.' : ''}`
  const total = ` (Gesamt ${r.homeGoals + aggregate[0]}:${r.awayGoals + aggregate[1]})`
  return r.penalties ? `${base}${total}, ${r.penalties[0]}:${r.penalties[1]} i. E.` : `${base}${total}`
}

// ---------------------------------------------------------------- Spiele

/** Schnellsimulation; K.-o.-Entscheidungen mit Verlängerung und Elfmeterschießen nach Gesamtstand */
export function quickEuro(state: Pick<GameState, 'players' | 'teams'>, m: CupTie, knockout: boolean, aggregate: [number, number] | undefined, rng: Rng): MatchResult {
  const rh = teamRating(state, m.homeId)
  const ra = teamRating(state, m.awayId)
  const [h, a] = quickScore(rng, rh, ra, m.neutral)
  const res: MatchResult = { homeGoals: h, awayGoals: a }
  if (!knockout) return res
  const agg = aggregate ?? [0, 0]
  if (res.homeGoals + agg[0] === res.awayGoals + agg[1]) {
    const [eh, ea] = quickScore(rng, rh, ra, m.neutral, 1 / 3)
    res.homeGoals += eh
    res.awayGoals += ea
    res.extraTime = true
    if (res.homeGoals + agg[0] === res.awayGoals + agg[1]) res.penalties = penaltyShootout(rng, rh, ra)
  }
  const homeWins = res.penalties ? res.penalties[0] > res.penalties[1] : res.homeGoals + agg[0] > res.awayGoals + agg[1]
  res.winnerId = homeWins ? m.homeId : m.awayId
  return res
}

/** Zuschauer bei einem Heimspiel eines Vereins ohne Zuschauermodell */
function crowd(team: Team, rng: Rng): number {
  return Math.round((team.stadium.capacity * clamp(0.82 + rng.normal(0, 0.08), 0.55, 1)) / 10) * 10
}

/** Spiel des eigenen Vereins übernehmen: Ergebnis, Geld, Kraft, Form, Bilanz, Meldung */
function playUserEuro(state: GameState, comp: EuroComp, i: number, m: CupTie, done: MatchState | undefined, rng: Rng): void {
  const fx: EuroFixture = { comp, index: i, tie: m, aggregate: aggregateFor(comp, m.id), knockout: isDecider(i) }
  const ms = done?.finished ? done : runToEnd(createEuroMatch(state, fx, true).match)
  const userId = state.userTeamId
  const home = teamById(state, m.homeId)
  const away = teamById(state, m.awayId)
  const atHome = m.homeId === userId
  const attendance = m.neutral ? FINAL_CROWD[comp.kind] : atHome ? attendanceFor(state, home, away, rng, EURO_DEMAND) : crowd(home, rng)
  const res = settleUserKnockout(state, m, ms, attendance, rng)
  const user = teamById(state, userId)
  const opp = atHome ? away : home
  if (atHome && !m.neutral) {
    const price = gatePrice(state, userId, cupLevel(state, user)) * EURO_TICKET
    book(state, userId, Math.round(attendance * price), 'zuschauer', `${attendance.toLocaleString('de-DE')} Zuschauer im ${comp.name} gegen ${opp.shortName}`)
  }
  if (state.gameOver) return
  const final = EURO_DATES[i].ko === FINAL
  const won = res.winnerId === userId
  recordUserMatch(state, {
    own: atHome ? res.homeGoals : res.awayGoals,
    opp: atHome ? res.awayGoals : res.homeGoals,
    opponentId: opp.id,
    comp: comp.name,
    league: false,
    home: atHome && !m.neutral,
    side: atHome ? 'home' : 'away',
    events: res.events,
    attendance: atHome && !m.neutral ? attendance : undefined,
    penalties: res.penalties ? (atHome ? res.penalties : [res.penalties[1], res.penalties[0]]) : undefined,
    cupWin: final && won,
  })
  state.stats.euroMatches++
  if (final && won) {
    state.stats.euroTitles++
    if (comp.kind === 'meister') state.stats.meisterTitles++
  }
  const ownGoals = atHome ? res.homeGoals : res.awayGoals
  const oppGoals = atHome ? res.awayGoals : res.homeGoals
  if (won || (!fx.knockout && ownGoals > oppGoals)) state.boardConfidence = Math.min(100, state.boardConfidence + (final ? 6 : 2))
  if (fx.knockout) fansAfterCup(state, { comp: comp.name, opponent: opp.shortName, won, final, lowerOpponent: false, euro: true })
  else if (ownGoals !== oppGoals) {
    const win = ownGoals > oppGoals
    shiftFans(state, win ? 2 : -1, `${comp.name}: ${win ? 'Sieg' : 'Niederlage'} ${atHome ? 'gegen' : 'bei'} ${opp.shortName} (${ownGoals}:${oppGoals})`)
  }
  const result = legText(res, fx.aggregate)
  const score = `${home.shortName} – ${away.shortName} ${result}${result.endsWith('.') ? '' : '.'}`
  let text = score
  if (fx.knockout) {
    const d = EURO_DATES[i]
    text = won
      ? final
        ? `${score} ${user.name} gewinnt den ${comp.name}!`
        : `${score} ${user.shortName} steht ${d.ko + 1 === FINAL ? 'im Finale' : `im ${KO_NAMES[d.ko + 1]}`}.`
      : `${score} ${user.shortName} ist ausgeschieden.`
  }
  state.news.push(newsItem(state, `${comp.name}, ${EURO_DATES[i].name}: ${text}`, 'info'))
}

/** Spielt den fälligen Termin eines Wettbewerbs und lost danach aus. true = eigenes Spiel war dabei */
export function playEuroDate(state: GameState, comp: EuroComp, finished: Record<string, MatchState>, rng: Rng): boolean {
  const i = comp.current
  const d = EURO_DATES[i]
  const prize = EURO_PRIZES[comp.kind]
  const knockout = isDecider(i)
  let userPlayed = false
  for (const m of euroMatchesAt(comp, i)) {
    if (m.result) continue
    if (involves(m, state.userTeamId)) {
      playUserEuro(state, comp, i, m, finished[m.id], rng)
      userPlayed = true
    } else {
      m.result = quickEuro(state, m, knockout, knockout ? aggregateFor(comp, m.id) : undefined, rng)
      // KI-Vereine der eigenen Liga spüren die Belastung unter der Woche
      for (const id of [m.homeId, m.awayId]) quickMatchFatigue(state, id)
    }
    // Ligaphase: Sieg- und Remisprämien
    if (d.ko < 0) {
      const r = m.result!
      if (r.homeGoals === r.awayGoals) {
        for (const id of [m.homeId, m.awayId]) book(state, id, prize.draw, 'europa', `${comp.name}: Unentschieden`)
      } else {
        book(state, r.homeGoals > r.awayGoals ? m.homeId : m.awayId, prize.win, 'europa', `${comp.name}: Sieg in der Ligaphase`)
      }
    }
  }
  if (knockout) for (const t of comp.ko[d.ko]) t.winnerId = t.legs[t.legs.length - 1].result?.winnerId
  comp.current++

  const userId = state.userTeamId
  const managing = !state.gameOver && comp.teamIds.includes(userId)
  const draw = (r: number) => {
    comp.ko[r] = drawKnockout(state, comp, r, rng)
    for (const t of comp.ko[r]) for (const id of [t.seedId, t.otherId]) book(state, id, prize.rounds[r], 'europa', `${comp.name}: ${KO_NAMES[r]} erreicht`)
    const own = comp.ko[r].find((t) => t.seedId === userId || t.otherId === userId)
    if (managing && own) {
      const opp = teamById(state, own.seedId === userId ? own.otherId : own.seedId)
      const where = r === FINAL ? 'auf neutralem Platz' : own.seedId === userId ? '– Rückspiel zu Hause' : '– Hinspiel zu Hause'
      state.news.push(newsItem(state, `Auslosung ${comp.name}: ${r === 0 ? 'In den Play-offs' : `Im ${KO_NAMES[r]}`} geht es gegen ${opp.name} ${where}.`, 'info'))
    }
  }
  if (i === LEAGUE_DAYS - 1) {
    if (managing) {
      const place = euroTable(state, comp).findIndex((r) => r.teamId === userId) + 1
      const text =
        place <= DIRECT
          ? `Platz ${place} – ${teamById(state, userId).shortName} steht direkt im Achtelfinale.`
          : place <= PLAYOFF_LAST
            ? `Platz ${place} – weiter geht es in den Play-offs.`
            : `Platz ${place} – das Aus nach der Ligaphase.`
      state.news.push(newsItem(state, `${comp.name}, Ligaphase beendet: ${text}`, 'info'))
    }
    draw(0)
  } else if (knockout && d.ko < FINAL) {
    draw(d.ko + 1)
  } else if (knockout && d.ko === FINAL) {
    const winner = comp.ko[FINAL][0].winnerId!
    comp.winnerId = winner
    book(state, winner, prize.winner, 'europa', `${comp.name}: Siegprämie`)
    const team = teamById(state, winner)
    team.reputation = clamp(team.reputation + 3, 1, 99)
    if (winner !== userId && !team.country) state.news.push(newsItem(state, `${team.name} gewinnt den ${comp.name}!`, 'info'))
    else if (winner !== userId && comp.teamIds.includes(userId)) state.news.push(newsItem(state, `${team.name} gewinnt den ${comp.name}.`, 'info'))
  }
  return userPlayed
}

/**
 * Spielt alle fälligen Europapokal-Termine. Ein eigenes Spiel ist ein eigener
 * Schritt: danach ist Schluss (true), der Rest folgt beim nächsten Schritt.
 */
export function playDueEuro(state: GameState, finished: Record<string, MatchState>, rng: Rng): boolean {
  for (const comp of state.euro) {
    while (comp.current < EURO_DATES.length && comp.at[comp.current] <= state.season.played) {
      if (playEuroDate(state, comp, finished, rng)) return true
    }
  }
  return false
}

/** Restliche Termine zum Saisonende ausspielen (Sicherheitsnetz) */
export function finishEuro(state: GameState, rng: Rng): void {
  for (const comp of state.euro) while (comp.current < EURO_DATES.length) playEuroDate(state, comp, {}, rng)
}

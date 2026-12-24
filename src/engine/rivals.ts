// Derbys und Rivalitäten. Feste Rivalen ergeben sich aus
//  1. bekannten Derbys echter Vereine (src/data/derbies.ts),
//  2. derselben Stadt im Vereinsnamen (Stadtderby),
//  3. benachbarten Orten der Region bei Amateurvereinen (Lokalderby),
//  4. demselben Landesverband in den Profiligen (Landesderby, schwach).
// Derbys bringen mehr Zuschauer, stärkere Fanreaktionen, Vorstandspunkte und
// eine eigene Bilanz. Keine Zufallszahlen.
import { DERBIES } from '../data/derbies'
import { VERBAENDE } from '../data/verbaende'
import type { DerbyRecord, GameState, Team } from '../types'
import { leagueById, newsItem, teamById } from './query'
import { regionById } from '../data/regions'

export type DerbyKind = 'klassiker' | 'stadt' | 'nachbar' | 'land'

export interface Derby {
  name: string
  /** 1 = Landesderby, 2 = Lokalderby, 3 = großes Derby */
  intensity: 1 | 2 | 3
  kind: DerbyKind
}

export const INTENSITY_LABEL: Record<Derby['intensity'], string> = { 1: 'leichte Rivalität', 2: 'Rivale', 3: 'Erzrivale' }
/** Zuschauernachfrage je Stufe */
export const DERBY_CROWD = 0.1
/** Fanreaktion je Stufe (zusätzlicher Anteil) */
export const DERBY_MOOD = 0.4
/** Abstand in der Ortsliste, bis zu dem Amateurvereine Nachbarn sind */
export const NEIGHBOUR_RANGE = 2
/** höchste Spielklasse (Zahl), in der Landesderbys zählen */
export const LAND_MAX_LEVEL = 3

const KNOWN = new Map<string, string>()
for (const [a, b, name] of DERBIES) {
  KNOWN.set(`${a}|${b}`, name)
  KNOWN.set(`${b}|${a}`, name)
}

const SUFFIX = / (II|III|IV)$/
const baseName = (s: string) => s.replace(SUFFIX, '')

/** Wörter im Vereinsnamen, die keine Stadt sind */
const NOT_CITY = new Set(
  [
    'Borussia', 'Eintracht', 'Fortuna', 'Kickers', 'Union', 'Alemannia', 'Arminia', 'Hertha', 'Preußen', 'Preussen', 'Dynamo', 'Energie',
    'Hansa', 'Viktoria', 'Victoria', 'Germania', 'Sportfreunde', 'Werder', 'Bayern', 'Schwaben', 'Wacker', 'Concordia', 'Teutonia', 'Olympia',
    'Sportclub', 'Chemie', 'Lokomotive', 'Inter', 'Türkgücü', 'Holstein', 'Kilia', 'Phönix', 'Tasmania', 'Cosmos', 'Stadt', 'United',
    'Sport', 'Verein', 'Club', 'Jahn', 'Rapid', 'Grün-Weiß', 'Spielvereinigung', 'Turnerschaft', 'Rasenballsport', 'Tennis', 'Borussen',
  ].map((w) => w.toLowerCase()),
)

interface CityWord {
  word: string
  key: string
}

const cityCache = new Map<string, CityWord[]>()

/** Mögliche Stadtnamen im Vereinsnamen ("Stuttgarter" → "stuttgart") */
export function cityWords(name: string): CityWord[] {
  const hit = cityCache.get(name)
  if (hit) return hit
  const out: CityWord[] = []
  for (const w of baseName(name).split(/\s+/)) {
    if (!/^[A-ZÄÖÜ][a-zäöüß]{3,}$/.test(w)) continue
    const lower = w.toLowerCase()
    if (NOT_CITY.has(lower)) continue
    const key = lower.endsWith('er') && lower.length >= 6 ? lower.slice(0, -2) : lower
    out.push({ word: w, key })
  }
  cityCache.set(name, out)
  return out
}

/** Gleiche Stadt: gleich oder Adjektivform ("brem" ~ "bremen") */
function sameCity(a: string, b: string): boolean {
  if (a === b) return true
  const [s, l] = a.length <= b.length ? [a, b] : [b, a]
  return s.length >= 4 && l.startsWith(s) && l.length - s.length <= 2
}

/** Gemeinsame Stadt zweier Vereinsnamen, z. B. "München" */
export function sharedCity(a: string, b: string): string | null {
  for (const x of cityWords(a)) {
    for (const y of cityWords(b)) {
      if (!sameCity(x.key, y.key)) continue
      // die Form ohne Adjektivendung bevorzugen
      const pick = [x.word, y.word].find((w) => !w.endsWith('er')) ?? x.word.slice(0, -2)
      return pick
    }
  }
  return null
}

const placeCache = new Map<string, Map<string, number>>()

function placeIndex(bezirk: string): Map<string, number> {
  let m = placeCache.get(bezirk)
  if (!m) {
    m = new Map()
    const region = regionById(bezirk)
    region.places.forEach((p, i) => m!.set(p, i))
    placeCache.set(bezirk, m)
  }
  return m
}

function levelOf(state: Pick<GameState, 'leagues'>, t: Team): number {
  return leagueById(state, t.leagueId)?.level ?? 99
}

const sameClub = (a: Team, b: Team) => baseName(a.name) === baseName(b.name) || baseName(a.shortName) === baseName(b.shortName)

/** Derby zwischen zwei Vereinen (oder null) */
export function derbyBetween(state: Pick<GameState, 'leagues' | 'bezirk'>, a: Team, b: Team): Derby | null {
  if (a.id === b.id || a.country || b.country || a.youthOf || b.youthOf) return null
  if (sameClub(a, b)) return null
  const known = !a.reserve && !b.reserve ? KNOWN.get(`${a.shortName}|${b.shortName}`) : undefined
  if (known) return { name: known, intensity: 3, kind: 'klassiker' }
  const city = sharedCity(a.name, b.name)
  if (city) {
    // Zweite Mannschaften: nur ein kleines Derby
    if (a.reserve || b.reserve) return { name: `Kleines Stadtderby ${city}`, intensity: 1, kind: 'stadt' }
    return { name: `Stadtderby ${city}`, intensity: 3, kind: 'stadt' }
  }
  const places = placeIndex(state.bezirk)
  const ia = places.get(baseName(a.shortName))
  const ib = places.get(baseName(b.shortName))
  if (ia !== undefined && ib !== undefined && Math.abs(ia - ib) <= NEIGHBOUR_RANGE) {
    return { name: 'Lokalderby', intensity: 2, kind: 'nachbar' }
  }
  if (!a.reserve && !b.reserve && a.verband && a.verband === b.verband && levelOf(state, a) <= LAND_MAX_LEVEL && levelOf(state, b) <= LAND_MAX_LEVEL) {
    const v = VERBAENDE.find((x) => x.id === a.verband)
    return { name: `${v?.name ?? 'Landes'}-Derby`, intensity: 1, kind: 'land' }
  }
  return null
}

export function derbyOf(state: GameState, aId: string, bId: string): Derby | null {
  const a = state.teams.find((t) => t.id === aId)
  const b = state.teams.find((t) => t.id === bId)
  return a && b ? derbyBetween(state, a, b) : null
}

/** Faktor auf die Zuschauernachfrage */
export function derbyCrowd(state: GameState, homeId: string, awayId: string): number {
  const d = derbyOf(state, homeId, awayId)
  return d ? 1 + DERBY_CROWD * d.intensity : 1
}

export interface Rival {
  team: Team
  derby: Derby
  /** spielt in derselben Liga wie der Verein */
  sameLeague: boolean
}

/** Rivalen eines Vereins: zuerst die stärksten und die aus der eigenen Liga */
export function rivalsOf(state: GameState, teamId = state.userTeamId, limit = 8): Rival[] {
  const me = teamById(state, teamId)
  const out: Rival[] = []
  for (const t of state.teams) {
    const derby = derbyBetween(state, me, t)
    if (derby) out.push({ team: t, derby, sameLeague: t.leagueId === me.leagueId })
  }
  out.sort((x, y) => y.derby.intensity - x.derby.intensity || Number(y.sameLeague) - Number(x.sameLeague) || y.team.reputation - x.team.reputation)
  return out.slice(0, limit)
}

// ---------------------------------------------------------------- Bilanz

const recordKey = (own: string, opp: string) => `${own}:${opp}`

export function derbyRecord(state: Pick<GameState, 'derbies'>, own: string, opp: string): DerbyRecord | undefined {
  return state.derbies?.[recordKey(own, opp)]
}

/** Derbybilanz des eigenen Vereins, häufigste Gegner zuerst */
export function derbyRecords(state: GameState): { opponent: Team; record: DerbyRecord }[] {
  const prefix = `${state.userTeamId}:`
  return Object.entries(state.derbies ?? {})
    .filter(([k]) => k.startsWith(prefix))
    .map(([k, record]) => ({ opponent: teamById(state, k.slice(prefix.length)), record }))
    .sort((a, b) => b.record.played - a.record.played)
}

export function recordText(r: Pick<DerbyRecord, 'won' | 'drawn' | 'lost'>): string {
  return `${r.won} S · ${r.drawn} U · ${r.lost} N`
}

export interface DerbyResult {
  own: number
  opp: number
  opponentId: string
  home: boolean
  comp: string
  league: boolean
}

/**
 * Nach einem eigenen Pflichtspiel: Ist es ein Derby, Bilanz, Statistik,
 * Vorstand und Meldung fortschreiben (verändert state).
 */
export function recordDerby(state: GameState, m: DerbyResult): Derby | null {
  const derby = derbyOf(state, state.userTeamId, m.opponentId)
  if (!derby) return null
  const key = recordKey(state.userTeamId, m.opponentId)
  const all = (state.derbies ??= {})
  const r = (all[key] ??= { name: derby.name, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 })
  r.name = derby.name
  r.played++
  r.goalsFor += m.own
  r.goalsAgainst += m.opp
  const opp = teamById(state, m.opponentId)
  const s = state.stats
  s.derbies = (s.derbies ?? 0) + 1
  let text: string
  if (m.own > m.opp) {
    r.won++
    s.derbyWins = (s.derbyWins ?? 0) + 1
    r.unbeaten = (r.unbeaten ?? 0) + 1
    state.boardConfidence = Math.min(100, state.boardConfidence + derby.intensity)
    text = `Derbysieg! ${derby.name} gegen ${opp.shortName} gewonnen (${m.own}:${m.opp}).`
    if (m.league) {
      const sw = r.seasonWins && r.seasonWins.season === state.season.number ? r.seasonWins : { season: state.season.number, home: false, away: false }
      if (m.home) sw.home = true
      else sw.away = true
      r.seasonWins = sw
      if (sw.home && sw.away && !sw.double) {
        sw.double = true
        s.derbyDoubles = (s.derbyDoubles ?? 0) + 1
        text += ` Beide Derbys der Saison gewonnen – die Stadt gehört euch.`
      }
    }
  } else if (m.own < m.opp) {
    r.lost++
    r.unbeaten = 0
    state.boardConfidence = Math.max(0, state.boardConfidence - derby.intensity)
    text = `Derbyniederlage: ${derby.name} gegen ${opp.shortName} verloren (${m.own}:${m.opp}). Die Fans sind bedient.`
  } else {
    r.drawn++
    r.unbeaten = (r.unbeaten ?? 0) + 1
    text = `${derby.name} gegen ${opp.shortName} endet ${m.own}:${m.opp}.`
  }
  s.bestDerbyRun = Math.max(s.bestDerbyRun ?? 0, r.unbeaten ?? 0)
  r.last = { season: state.season.number, own: m.own, opp: m.opp, home: m.home, comp: m.comp }
  state.news.push(newsItem(state, `${text} Derbybilanz: ${recordText(r)}.`, 'info'))
  return derby
}

/** Zusätzlicher Faktor für die Fanreaktion auf ein Derby */
export function derbyMoodFactor(derby: Derby | null): number {
  return derby ? 1 + DERBY_MOOD * derby.intensity : 1
}

/**
 * Vorbericht: Steht am nächsten Ligaspieltag ein Derby an, eine Meldung
 * (einmal je Spiel; verändert state).
 */
export function announceDerby(state: GameState): string | null {
  if (state.gameOver || state.seasonEnded) return null
  const league = state.leagues.find((l) => l.teamIds.includes(state.userTeamId) && l.kind === 'liga')
  const md = league?.matchdays[league.played]
  const match = md?.find((m) => m.homeId === state.userTeamId || m.awayId === state.userTeamId)
  if (!match) return null
  const oppId = match.homeId === state.userTeamId ? match.awayId : match.homeId
  const derby = derbyOf(state, state.userTeamId, oppId)
  if (!derby || derby.intensity < 2) return null
  const tag = `${state.season.number}:${match.id}`
  if (state.derbyAnnounced === tag) return null
  state.derbyAnnounced = tag
  const opp = teamById(state, oppId)
  const r = derbyRecord(state, state.userTeamId, oppId)
  const where = match.homeId === state.userTeamId ? 'vor eigenem Publikum' : 'auswärts'
  const text = `Derbyzeit: Am nächsten Spieltag steigt das ${derby.name} gegen ${opp.shortName} ${where}. Mehr Zuschauer, und die Fans erwarten einen Sieg.${r ? ` Bisherige Bilanz: ${recordText(r)}.` : ''}`
  state.news.push(newsItem(state, text, 'info'))
  return text
}

// Trainerprofil: Ruf aus der Karriere und Lebenslauf der Stationen. Der eigene Ruf
// wird aus den Saisonbilanzen berechnet; die erfundenen Trainer der anderen Vereine
// und die Rangliste stehen in src/engine/coaches.ts.
import type { GameState, SeasonSummary } from '../types'
import { leagueById } from './query'
import { LOWEST_LEVEL } from './world'

/** Grundruf der Spielklasse, in der man arbeitet (Index = Stufe 1–10) */
export const REP_BASE = [0, 46, 38, 31, 25, 20, 15, 11, 7, 4, 2] as const

/** Gewicht älterer Saisons: jede Saison zurück × 0,8 */
export const REP_DECAY = 0.8

/**
 * Höchster Ruf je Spielklasse (Index = Stufe): Als Amateurtrainer bleibt man
 * höchstens „angesehen“, an die Spitze kommt man erst ab der 3. Liga. Maßgeblich
 * ist die höchste Klasse, die man bisher trainiert hat.
 */
export const REP_CEILING = [100, 100, 75, 62, 52, 45, 40, 35, 30, 26, 22] as const

export function repCeiling(level: number): number {
  return REP_CEILING[clampLevel(level)]
}

/** Ab diesem Wert wird der Ruf gestaucht, damit nicht jeder Serienmeister bei 100 landet */
export const REP_SOFT = 70

/** Roher Ruf → 0–100 mit Stauchung über 70 und der Grenze der Klasse */
export function repValue(raw: number, ceiling = 100): number {
  const soft = raw > REP_SOFT ? REP_SOFT + (100 - REP_SOFT) * (1 - Math.exp(-(raw - REP_SOFT) / (100 - REP_SOFT))) : raw
  return Math.round(clamp(soft, 0, ceiling))
}

export const REP_LEVELS: { min: number; label: string }[] = [
  { min: 85, label: 'Trainerlegende' },
  { min: 70, label: 'Toptrainer' },
  { min: 55, label: 'Renommiert' },
  { min: 40, label: 'Angesehen' },
  { min: 25, label: 'Regional bekannt' },
  { min: 12, label: 'Lokale Größe' },
  { min: 0, label: 'Unbekannt' },
]

export function repLabel(value: number): string {
  return REP_LEVELS.find((l) => value >= l.min)!.label
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const clampLevel = (level: number) => clamp(Math.round(level), 1, LOWEST_LEVEL)
const won = (text: string | undefined) => !!text?.endsWith(': Sieger')

/** Gewicht einer Saison in der Bundesliga und in der untersten Klasse */
export const LEVEL_FACTOR_TOP = 2.5
export const LEVEL_FACTOR_BOTTOM = 0.18

/** Höhere Klassen zählen viel mehr: unterste Klasse ×0,18, Bundesliga ×2,5 (geometrisch dazwischen) */
export function levelFactor(level: number): number {
  const steps = LOWEST_LEVEL - 1
  const q = (LEVEL_FACTOR_TOP / LEVEL_FACTOR_BOTTOM) ** (1 / steps)
  return LEVEL_FACTOR_TOP / q ** (clampLevel(level) - 1)
}

export interface RepItem {
  text: string
  points: number
}

/** Europapokal-Sieg je Wettbewerb */
const EURO_WIN: Record<string, number> = { Meisterpokal: 20, Europapokal: 14, Konferenzpokal: 10 }

/** Beitrag einer abgeschlossenen Saison zum Ruf (ohne Alterung) */
export function seasonRep(h: Pick<SeasonSummary, 'level' | 'place' | 'move' | 'objectiveMet' | 'league' | 'cup' | 'euro' | 'dismissed' | 'dismissedAt'>): RepItem[] {
  const f = levelFactor(h.level)
  if (h.dismissed) return [{ text: h.dismissedAt ? 'Entlassung während der Saison' : 'Entlassung', points: -(2 + 3 * f) }]
  const items: RepItem[] = []
  if (h.place === 1) items.push({ text: `Meister ${h.league}`, points: 6 * f })
  if (h.move === 'auf') items.push({ text: 'Aufstieg', points: 5 * f })
  else if (h.move === 'ab') items.push({ text: 'Abstieg', points: -4 * f })
  if (h.place !== 1 && h.move !== 'auf') items.push(h.objectiveMet ? { text: 'Saisonziel erreicht', points: 2 * f } : { text: 'Saisonziel verfehlt', points: -2 * f })
  if (won(h.cup)) items.push({ text: h.cup!.replace(': Sieger', '-Sieger'), points: h.cup!.startsWith('DFB-Pokal') ? 10 : 2.5 * f })
  if (h.euro) {
    const comp = h.euro.split(':')[0]
    if (won(h.euro)) items.push({ text: h.euro.replace(': Sieger', '-Sieger'), points: EURO_WIN[comp] ?? 14 })
    else if (!h.euro.includes('Ligaphase')) items.push({ text: h.euro, points: 3 })
    else items.push({ text: h.euro, points: 1 })
  }
  return items
}

/** Titel einer Saison (Meisterschaft, Pokal, Europapokal) */
export function seasonTitles(h: Pick<SeasonSummary, 'place' | 'cup' | 'euro' | 'dismissed'>): number {
  if (h.dismissed) return 0
  return (h.place === 1 ? 1 : 0) + (won(h.cup) ? 1 : 0) + (won(h.euro) ? 1 : 0)
}

export interface Reputation {
  value: number
  label: string
  /** Grundruf durch die aktuelle Spielklasse */
  base: RepItem
  /** Beiträge der Saisons, neueste zuerst (bereits gealtert) */
  seasons: { label: string; items: RepItem[]; total: number }[]
  /** Grenze der höchsten bisher trainierten Klasse */
  ceiling: number
  /** höchste bisher trainierte Klasse */
  peak: number
  /** Ruf ohne Grenze (gerundet), um zu zeigen, ob die Grenze greift */
  uncapped: number
}

/** Spielklasse des Arbeitsplatzes (ohne Verein: die der letzten Saison) */
export function currentLevel(state: Pick<GameState, 'leagues' | 'teams' | 'userTeamId' | 'history'>): number {
  const team = state.teams.find((t) => t.id === state.userTeamId)
  const league = team ? leagueById(state, team.leagueId) : undefined
  if (league && league.kind === 'liga') return league.level
  return state.history[state.history.length - 1]?.level ?? LOWEST_LEVEL
}

/** Ruf 0–100: Grundruf der Klasse plus gealterte Beiträge aller abgeschlossenen Saisons */
export function reputation(state: Pick<GameState, 'leagues' | 'teams' | 'userTeamId' | 'history'>): Reputation {
  const level = currentLevel(state)
  const base: RepItem = { text: `Arbeitsplatz in Stufe ${level}`, points: REP_BASE[level] ?? 2 }
  const n = state.history.length
  const seasons = state.history
    .map((h, i) => {
      const w = REP_DECAY ** (n - 1 - i)
      const items = seasonRep(h).map((x) => ({ text: x.text, points: x.points * w }))
      return { label: h.label, items, total: items.reduce((s, x) => s + x.points, 0) }
    })
    .reverse()
  const peak = Math.min(level, ...state.history.map((h) => h.level))
  const ceiling = repCeiling(peak)
  const raw = base.points + seasons.reduce((s, x) => s + x.total, 0)
  const value = repValue(raw, ceiling)
  return { value, label: repLabel(value), base, seasons, ceiling, peak, uncapped: repValue(raw) }
}

/**
 * Wie viele Klassen über der eigenen sich Vereine nach einer guten Saison melden:
 * eine immer, zwei oder drei, wenn der Ruf über dem Grundruf dieser Klasse liegt.
 */
export function jobReach(rep: number, level: number): number {
  let reach = 1
  for (let k = 2; k <= 3; k++) {
    const target = level - k
    if (target >= 1 && rep >= REP_BASE[target] + 3) reach = k
  }
  return reach
}

/** Zusätzliches Angebot, wenn der Ruf deutlich über der eigenen Klasse liegt */
export function bonusOffers(rep: number, level: number): number {
  return rep >= REP_BASE[level] + 12 ? 1 : 0
}

// ---------------------------------------------------------------- Lebenslauf

export interface Station {
  teamId: string
  name: string
  from: string
  to: string
  seasons: number
  /** gespielte Ligen, älteste zuerst */
  leagues: string[]
  titles: string[]
  promotions: number
  relegations: number
  dismissed: boolean
  /** laufende Station */
  current: boolean
  bestPlace: number | null
}

/** Stationen des Trainers, neueste zuerst; die laufende Saison zählt zur aktuellen Station */
export function careerStations(state: Pick<GameState, 'history' | 'teams' | 'leagues' | 'userTeamId' | 'season' | 'seasonEnded' | 'gameOver'>): Station[] {
  const out: Station[] = []
  const nameOf = (id: string, fallback: string) => state.teams.find((t) => t.id === id)?.name ?? fallback
  for (const h of state.history) {
    let st = out[out.length - 1]
    if (!st || st.teamId !== h.teamId || st.dismissed) {
      st = { teamId: h.teamId, name: nameOf(h.teamId, h.league), from: h.label, to: h.label, seasons: 0, leagues: [], titles: [], promotions: 0, relegations: 0, dismissed: false, current: false, bestPlace: null }
      out.push(st)
    }
    st.to = h.label
    st.seasons++
    if (!st.leagues.includes(h.league)) st.leagues.push(h.league)
    if (!h.dismissed) {
      if (h.place === 1) st.titles.push(`Meister ${h.league} ${h.label}`)
      if (won(h.cup)) st.titles.push(`${h.cup!.replace(': Sieger', '')} ${h.label}`)
      if (won(h.euro)) st.titles.push(`${h.euro!.replace(': Sieger', '')} ${h.label}`)
      if (h.move === 'auf') st.promotions++
      if (h.move === 'ab') st.relegations++
      st.bestPlace = st.bestPlace === null ? h.place : Math.min(st.bestPlace, h.place)
    }
    if (h.dismissed) st.dismissed = true
  }
  // laufende Saison (noch nicht in der Bilanz)
  const team = state.teams.find((t) => t.id === state.userTeamId)
  if (team && !state.gameOver && !state.seasonEnded) {
    const league = leagueById(state, team.leagueId)
    let st = out[out.length - 1]
    if (!st || st.teamId !== team.id || st.dismissed) {
      st = { teamId: team.id, name: team.name, from: state.season.label, to: state.season.label, seasons: 0, leagues: [], titles: [], promotions: 0, relegations: 0, dismissed: false, current: true, bestPlace: null }
      out.push(st)
    }
    st.to = state.season.label
    st.seasons++
    st.current = true
    if (league && !st.leagues.includes(league.name)) st.leagues.push(league.name)
  } else if (team && state.seasonEnded && !state.gameOver) {
    const last = out[out.length - 1]
    if (last && last.teamId === team.id && !last.dismissed) last.current = true
  }
  return out.reverse()
}

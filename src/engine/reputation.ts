// Trainerprofil: Ruf aus der Karriere, Lebenslauf der Stationen und eine Rangliste
// mit erfundenen Trainern der anderen Vereine. Alles wird aus dem Spielstand
// berechnet (Saisonbilanzen, Ligen), nichts davon wird gespeichert.
import { FIRST_NAMES, LAST_NAMES } from '../data/names'
import type { GameState, SeasonSummary, Team } from '../types'
import { leagueById, teamById } from './query'
import { createRng } from './rng'
import { LOWEST_LEVEL, levelMean } from './world'

/** Grundruf der Spielklasse, in der man arbeitet (Index = Stufe 1–10) */
export const REP_BASE = [0, 46, 38, 31, 25, 20, 15, 11, 7, 4, 2] as const

/** Gewicht älterer Saisons: jede Saison zurück × 0,85 */
export const REP_DECAY = 0.85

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
const won = (text: string | undefined) => !!text?.endsWith(': Sieger')

/** Höhere Klassen zählen mehr: A-Klasse ×1, Bundesliga ×2,08 */
export function levelFactor(level: number): number {
  return 1 + (LOWEST_LEVEL - level) * 0.12
}

export interface RepItem {
  text: string
  points: number
}

/** Beitrag einer abgeschlossenen Saison zum Ruf (ohne Alterung) */
export function seasonRep(h: SeasonSummary): RepItem[] {
  if (h.dismissed) return [{ text: h.dismissedAt ? 'Entlassung während der Saison' : 'Entlassung', points: -6 }]
  const f = levelFactor(h.level)
  const items: RepItem[] = []
  if (h.place === 1) items.push({ text: `Meister ${h.league}`, points: 6 * f })
  if (h.move === 'auf') items.push({ text: 'Aufstieg', points: 5 * f })
  else if (h.move === 'ab') items.push({ text: 'Abstieg', points: -4 * f })
  if (h.place !== 1 && h.move !== 'auf') items.push(h.objectiveMet ? { text: 'Saisonziel erreicht', points: 2 * f } : { text: 'Saisonziel verfehlt', points: -2 * f })
  if (won(h.cup)) items.push({ text: h.cup!.replace(': Sieger', '-Sieger'), points: h.cup!.startsWith('DFB-Pokal') ? 8 : 2.5 * f })
  if (h.euro) {
    if (won(h.euro)) items.push({ text: h.euro.replace(': Sieger', '-Sieger'), points: 15 })
    else if (!h.euro.includes('Ligaphase')) items.push({ text: h.euro, points: 3 })
    else items.push({ text: h.euro, points: 1 })
  }
  return items
}

export interface Reputation {
  value: number
  label: string
  /** Grundruf durch die aktuelle Spielklasse */
  base: RepItem
  /** Beiträge der Saisons, neueste zuerst (bereits gealtert) */
  seasons: { label: string; items: RepItem[]; total: number }[]
}

/** Spielklasse des Arbeitsplatzes (ohne Verein: die der letzten Saison) */
function currentLevel(state: Pick<GameState, 'leagues' | 'teams' | 'userTeamId' | 'history'>): number {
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
  const value = Math.round(clamp(base.points + seasons.reduce((s, x) => s + x.total, 0), 0, 100))
  return { value, label: repLabel(value), base, seasons }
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

// ---------------------------------------------------------------- Rangliste

export interface Coach {
  teamId: string
  name: string
  age: number
  rep: number
  /** der Spieler selbst */
  you?: boolean
}

/** Erfundener Trainer eines Vereins: Name und Alter fest je Verein, Ruf nach Klasse und Stärke */
export function aiCoach(team: Pick<Team, 'id' | 'rating'>, level: number): Coach {
  const rng = createRng(`coach:${team.id}`)
  const name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`
  const age = rng.int(34, 67)
  const rep = clamp(Math.round(REP_BASE[level] + (team.rating - levelMean(level)) * 0.5 + rng.normal(0, 4) + (age - 45) * 0.15), 0, 95)
  return { teamId: team.id, name, age, rep }
}

/** Alle Trainer der deutschen Ligen nach Ruf, der eigene Verein mit dir als Trainer */
export function coachRanking(state: Pick<GameState, 'leagues' | 'teams' | 'userTeamId' | 'history' | 'managerName' | 'gameOver'>): Coach[] {
  const level = new Map(state.leagues.filter((l) => l.kind === 'liga').map((l) => [l.id, l.level]))
  const you = reputation(state)
  const out: Coach[] = []
  for (const t of state.teams) {
    if (t.youthOf || t.country) continue
    const lv = level.get(t.leagueId)
    if (lv === undefined) continue
    if (t.id === state.userTeamId && !state.gameOver) continue
    out.push(aiCoach(t, lv))
  }
  out.push({ teamId: state.gameOver ? '' : state.userTeamId, name: state.managerName, age: 0, rep: you.value, you: true })
  // bei Gleichstand steht der Spieler vorn
  return out.sort((a, b) => b.rep - a.rep || (a.you ? -1 : b.you ? 1 : a.name.localeCompare(b.name)))
}

/** Ausschnitt der Rangliste: die Besten und die Plätze um dich herum */
export function rankingExcerpt(list: Coach[], top = 10, around = 2): { rank: number; coach: Coach }[] {
  const idx = list.findIndex((c) => c.you)
  const keep = new Set<number>()
  for (let i = 0; i < Math.min(top, list.length); i++) keep.add(i)
  for (let i = Math.max(0, idx - around); i <= Math.min(list.length - 1, idx + around); i++) keep.add(i)
  return [...keep].sort((a, b) => a - b).map((i) => ({ rank: i + 1, coach: list[i] }))
}

/** Verein zu einem Ranglisteneintrag (ohne Verein: undefined) */
export function coachTeam(state: Pick<GameState, 'teams'>, c: Coach): Team | undefined {
  return c.teamId ? teamById(state, c.teamId) : undefined
}

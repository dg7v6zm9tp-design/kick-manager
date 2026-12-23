// Jugendakademie: Die Ausbaustufe des Vereins bestimmt, wie viele Talente
// (13–18 Jahre, Jahrgänge U15, U17, U19) im Nachwuchs Platz haben, wie viele
// Kandidaten zum Sichtungstag kommen und wie schnell sie sich entwickeln. Ausbau kostet einmalig, jede Stufe hat
// einen jährlichen Unterhalt. Beides skaliert mit der Wirtschaftskraft.
import type { AcademyDept, GameState, Team } from '../types'
import { book } from './finance'
import { leagueById, teamById } from './query'
import type { Rng } from './rng'
import { formatMoney, roundMoney } from './value'

export interface AcademyLevel {
  name: string
  /** grammatisches Geschlecht des Namens (für „die/das“, „zur/zum“) */
  feminine: boolean
  /** Plätze für Talente in allen drei Jahrgängen */
  capacity: number
  /** Kandidaten beim Sichtungstag (ohne Jugendscouting) */
  candidates: number
  /** einmalige Baukosten als Anteil der Wirtschaftskraft */
  build: number
  /** Unterhalt je Saison als Anteil der Wirtschaftskraft */
  upkeep: number
  /** zusätzliche Stärkepunkte je Saison für Talente (Bruchteil = Chance auf einen weiteren) */
  growth: number
}

export const ACADEMY_LEVELS: AcademyLevel[] = [
  { name: 'Jugendabteilung', feminine: true, capacity: 36, candidates: 6, build: 0, upkeep: 0, growth: 0 },
  { name: 'Nachwuchszentrum', feminine: false, capacity: 45, candidates: 9, build: 0.05, upkeep: 0.005, growth: 0.4 },
  { name: 'Leistungszentrum', feminine: false, capacity: 54, candidates: 12, build: 0.1, upkeep: 0.01, growth: 0.8 },
  { name: 'Nachwuchsleistungszentrum', feminine: false, capacity: 64, candidates: 16, build: 0.18, upkeep: 0.02, growth: 1.2 },
  { name: 'Jugendakademie', feminine: true, capacity: 75, candidates: 20, build: 0.3, upkeep: 0.03, growth: 1.6 },
]
export const MAX_ACADEMY = ACADEMY_LEVELS.length - 1

/** „die Jugendakademie“ / „das Leistungszentrum“ */
export function theAcademy(l: AcademyLevel): string {
  return `${l.feminine ? 'die' : 'das'} ${l.name}`
}

/** „zur Jugendakademie“ / „zum Leistungszentrum“ */
export function toAcademy(l: AcademyLevel): string {
  return `${l.feminine ? 'zur' : 'zum'} ${l.name}`
}

/** „der Jugendakademie“ / „des Leistungszentrums“ */
export function ofAcademy(l: AcademyLevel): string {
  return l.feminine ? `der ${l.name}` : `des ${l.name}s`
}

/** Mindestbetrag für einen Ausbau (kleine Vereine) */
export const MIN_BUILD_COST = 2_000

/** Ausbaustufe, die ein Verein der Spielklasse mitbringt */
export function defaultAcademy(level: number): number {
  if (level <= 2) return 3
  if (level === 3) return 2
  if (level === 4) return 1
  return 0
}

/** Ausbaustufe der Jugendakademie eines Vereins (Standard nach Spielklasse, solange nichts festgelegt ist) */
export function academyLevel(state: Pick<GameState, 'teams' | 'leagues' | 'userTeamId'>, teamId = state.userTeamId): number {
  const team = teamById(state, teamId)
  if (team.academy !== undefined) return Math.max(0, Math.min(MAX_ACADEMY, team.academy))
  return defaultAcademy(leagueById(state, team.leagueId)?.level ?? 10)
}

export function academyCapacity(level: number): number {
  return ACADEMY_LEVELS[Math.max(0, Math.min(MAX_ACADEMY, level))].capacity
}

/** Kosten für den Ausbau auf Stufe `to` */
export function academyBuildCost(team: Team, to: number): number {
  const def = ACADEMY_LEVELS[to]
  if (!def || def.build === 0) return 0
  return Math.max(MIN_BUILD_COST, roundMoney(team.economy * def.build))
}

/** Unterhalt je Saison auf Stufe `level` */
export function academyUpkeep(team: Team, level: number): number {
  const def = ACADEMY_LEVELS[level]
  if (!def || def.upkeep === 0) return 0
  return roundMoney(team.economy * def.upkeep)
}

/** Zusätzliche Entwicklung eines Talents in einer Saison (ganze Stärkepunkte) */
export function academyGrowth(level: number, rng: Rng): number {
  const g = ACADEMY_LEVELS[level]?.growth ?? 0
  const whole = Math.floor(g)
  const frac = g - whole
  return whole + (frac > 0 && rng.chance(frac) ? 1 : 0)
}

/** Zu Saisonbeginn: Unterhalt der Akademie und ihrer Abteilungen buchen. Gibt eine Meldung zurück, wenn das Geld nicht reicht. */
export function payAcademyUpkeep(state: GameState): string | null {
  const team = teamById(state, state.userTeamId)
  const level = academyLevel(state)
  const cost = academyUpkeep(team, level)
  const def = ACADEMY_LEVELS[level]
  let short = false
  if (cost > 0) short = -book(state, team.id, -cost, 'akademie', `Unterhalt ${ofAcademy(def)}`, 0) < cost
  const depts = activeDepts(state)
  const deptCost = depts.reduce((sum, d) => sum + deptUpkeep(team, d), 0)
  if (deptCost > 0) {
    const names = depts.map((d) => deptDef(d).name).join(', ')
    short = -book(state, team.id, -deptCost, 'akademie', `Unterhalt Abteilungen (${names})`, 0) < deptCost || short
  }
  return short ? `Der Unterhalt ${ofAcademy(def)} ist nur teilweise bezahlt – das Konto ist leer.` : null
}

// ---------------------------------------------------------------- Abteilungen

export interface DeptDef {
  id: AcademyDept
  name: string
  /** nötige Ausbaustufe der Akademie */
  minLevel: number
  /** einmalige Baukosten und Unterhalt je Saison als Anteil der Wirtschaftskraft */
  build: number
  upkeep: number
  /** Wirkung in einem Satz */
  effect: string
}

export const DEPTS: DeptDef[] = [
  { id: 'athletik', name: 'Athletikzentrum', minLevel: 0, build: 0.02, upkeep: 0.003, effect: 'Alle Talente legen je Saison im Schnitt 0,3 Stärke mehr zu.' },
  { id: 'torwart', name: 'Torwartschule', minLevel: 1, build: 0.015, upkeep: 0.002, effect: 'Torwarttalente legen je Saison einen Punkt mehr zu, beim Sichtungstag sind die Torhüter besser.' },
  { id: 'medizin', name: 'Sportmedizin', minLevel: 1, build: 0.03, upkeep: 0.004, effect: 'Spieler bis 21 Jahre fallen nach Verletzungen 30 % kürzer aus – auch bei den Profis.' },
  { id: 'schule', name: 'Partnerschule', minLevel: 1, build: 0.01, upkeep: 0.003, effect: 'Förderprämien 30 % günstiger; Talente mit wenig Spielzeit bleiben eher.' },
  { id: 'video', name: 'Videoanalyse', minLevel: 2, build: 0.03, upkeep: 0.004, effect: 'Genauere Potenzial-Schätzung beim Sichtungstag; die Jugendteams spielen stärker.' },
  { id: 'internat', name: 'Internat', minLevel: 2, build: 0.08, upkeep: 0.01, effect: '4 Kandidaten mehr aus ganz Deutschland, andere Vereine schnappen seltener zu.' },
]

export function deptDef(id: AcademyDept): DeptDef {
  return DEPTS.find((d) => d.id === id)!
}

export function deptBuildCost(team: Pick<Team, 'economy'>, id: AcademyDept): number {
  return Math.max(MIN_BUILD_COST, roundMoney(team.economy * deptDef(id).build))
}

export function deptUpkeep(team: Pick<Team, 'economy'>, id: AcademyDept): number {
  return Math.max(100, roundMoney(team.economy * deptDef(id).upkeep))
}

/** bis zu diesem Alter wirkt die Sportmedizin */
export const MEDIZIN_AGE = 21

/** Ausfallzeit nach einer Verletzung mit Sportmedizin (junge Spieler 30 % kürzer) */
export function medicalDuration(games: number, age: number, medizin: boolean): number {
  return medizin && age <= MEDIZIN_AGE ? Math.max(1, Math.round(games * 0.7)) : games
}

/** gebaut (auch wenn die Akademie gerade zu klein ist) */
export function hasBuiltDept(state: Pick<GameState, 'teams' | 'userTeamId'>, id: AcademyDept, teamId = state.userTeamId): boolean {
  return !!teamById(state, teamId).academyDepts?.includes(id)
}

/** gebaut und in Betrieb (Akademie groß genug) */
export function hasDept(state: Pick<GameState, 'teams' | 'leagues' | 'userTeamId'>, id: AcademyDept, teamId = state.userTeamId): boolean {
  return hasBuiltDept(state, id, teamId) && academyLevel(state, teamId) >= deptDef(id).minLevel
}

/** Abteilungen in Betrieb */
export function activeDepts(state: Pick<GameState, 'teams' | 'leagues' | 'userTeamId'>, teamId = state.userTeamId): AcademyDept[] {
  return DEPTS.map((d) => d.id).filter((id) => hasDept(state, id, teamId))
}

/** Warum eine Abteilung nicht gebaut werden kann (null = geht) */
export function deptBlocker(state: GameState, id: AcademyDept): string | null {
  if (state.gameOver) return 'Du bist ohne Verein.'
  const team = teamById(state, state.userTeamId)
  const def = deptDef(id)
  if (hasBuiltDept(state, id)) return `${def.name} gibt es schon.`
  if (academyLevel(state) < def.minLevel) return `Erst ab Stufe ${def.minLevel + 1} (${ACADEMY_LEVELS[def.minLevel].name}).`
  if (team.balance < deptBuildCost(team, id)) return `Dafür fehlt das Geld (${formatMoney(deptBuildCost(team, id))}).`
  return null
}

/** Abteilung bauen: einmalige Kosten, sofort in Betrieb */
export function buildDept(prev: GameState, id: AcademyDept): { state: GameState; outcome: 'angenommen' | 'fehler'; message: string } {
  const blocker = deptBlocker(prev, id)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const team = teamById(state, state.userTeamId)
  const cost = deptBuildCost(team, id)
  book(state, team.id, -cost, 'akademie', `Bau ${deptDef(id).name}`)
  team.academyDepts = [...(team.academyDepts ?? []), id]
  const text = `Die Akademie hat jetzt ${a(deptDef(id).name)} ${deptDef(id).name}. ${deptDef(id).effect}`
  state.news.push({ id: `n${state.nextId++}`, season: state.season.number, matchday: state.season.played, text, kind: 'info' })
  return { state, outcome: 'angenommen', message: text }
}

/** Abteilung schließen: spart den Unterhalt ab der nächsten Saison, keine Erstattung */
export function closeDept(prev: GameState, id: AcademyDept): { state: GameState; outcome: 'angenommen' | 'fehler'; message: string } {
  if (prev.gameOver || !hasBuiltDept(prev, id)) return { state: prev, outcome: 'fehler', message: 'Diese Abteilung gibt es nicht.' }
  const state = structuredClone(prev)
  const team = teamById(state, state.userTeamId)
  team.academyDepts = (team.academyDepts ?? []).filter((d) => d !== id)
  return { state, outcome: 'angenommen', message: `${deptDef(id).name} geschlossen – der Unterhalt entfällt ab der nächsten Saison.` }
}

/** unbestimmter Artikel passend zum Namen */
function a(name: string): string {
  return /(zentrum|internat)$/i.test(name) ? 'ein' : 'eine'
}

// ---------------------------------------------------------------- Ruf der Akademie

/** Ruf, den eine Akademie dieser Stufe ohne Erfolge hat */
export function baseRep(level: number): number {
  return [10, 25, 40, 55, 70][Math.max(0, Math.min(MAX_ACADEMY, level))]
}

/** Ruf der Akademie 0–100 */
export function academyRep(state: Pick<GameState, 'teams' | 'leagues' | 'userTeamId'>, teamId = state.userTeamId): number {
  return teamById(state, teamId).academyRep ?? baseRep(academyLevel(state, teamId))
}

export function repLabel(rep: number): string {
  return rep < 20 ? 'unbekannt' : rep < 40 ? 'regional bekannt' : rep < 60 ? 'angesehen' : rep < 80 ? 'renommiert' : 'eine der besten'
}

/** Ruf wirkt beim Sichtungstag: Qualität (wie Jugendscouting-Stufen), mehr Kandidaten, seltener weggeschnappt */
export function repEffects(rep: number): { quality: number; candidates: number; snatch: number } {
  return { quality: (rep - 30) / 40, candidates: Math.floor(rep / 25), snatch: 1.15 - rep * 0.006 }
}

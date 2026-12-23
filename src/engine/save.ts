// Speicherstände: Serialisierung, Prüfung und Migration (ohne Browser-APIs).
import type { GameState, TeamColors } from '../types'
import { SAVE_VERSION } from './game'
import { createSideOffers } from './sponsors'
import { NORMAL_TICKET, TICKET_LEVELS } from './finance'
import { emptyStats } from './stats'
import { isTrainingFocus } from './training'
import { POOL_OBERLIGA, realClubByName } from './world'
import { DEFAULT_WAGE_SHARE } from './etat'

export const SAVE_APP = 'kick-manager'

export interface SaveFile {
  app: typeof SAVE_APP
  version: number
  savedAt: string
  state: GameState
}

/** Kurzinfo für die Liste der Speicherstände */
export interface SaveMeta {
  club: string
  abbr: string
  colors: TeamColors
  manager: string
  seasonLabel: string
  /** Liga des eigenen Vereins */
  league?: string
  played: number
  seasonEnded: boolean
  gameOver: boolean
  savedAt: string
}

export class SaveError extends Error {}

export function saveMeta(state: GameState, savedAt: string): SaveMeta {
  const team = state.teams.find((t) => t.id === state.userTeamId)
  return {
    club: team?.name ?? '?',
    abbr: team?.abbr ?? '?',
    colors: team?.colors ?? { primary: '#2e7d4b', secondary: '#ffffff' },
    manager: state.managerName,
    seasonLabel: state.season.label,
    league: state.leagues?.find((l) => l.id === team?.leagueId)?.name,
    played: state.season.played,
    seasonEnded: state.seasonEnded,
    gameOver: state.gameOver,
    savedAt,
  }
}

export function serializeSave(state: GameState, savedAt = new Date().toISOString()): string {
  const file: SaveFile = { app: SAVE_APP, version: SAVE_VERSION, savedAt, state }
  return JSON.stringify(file)
}

/**
 * Migrationen: Schlüssel = Version, von der migriert wird.
 * Jede Funktion hebt den Zustand um genau eine Version an.
 */
const MIGRATIONS: Record<number, (s: Record<string, unknown>) => Record<string, unknown>> = {
  // Version 2 → 3: alle Landesverbände statt nur Bayern (Verband und Oberliga je Verein)
  2: (s) => {
    const teams = Array.isArray(s.teams) ? (s.teams as Record<string, unknown>[]) : []
    for (const t of teams) {
      if (t.leagueId === 'extern-by') t.leagueId = POOL_OBERLIGA
      if (!t.country && !t.youthOf) {
        if (t.bavarian) {
          t.verband = 'by'
          t.oberliga = t.half === 'Nord' ? 'by-nord' : 'by-sued'
        } else {
          const real = realClubByName(String(t.name))
          if (real) {
            t.verband = real.verband
            t.oberliga = real.oberliga
          }
        }
      }
      delete t.bavarian
      delete t.half
    }
    return s
  },
  // Version 3 → 4: Kaderetat statt Gehaltsbudget. Das Feld heißt jetzt economy
  // (Wirtschaftskraft); eine laufende Umschichtung wird sofort abgerechnet.
  3: (s) => {
    const teams = Array.isArray(s.teams) ? (s.teams as Record<string, unknown>[]) : []
    for (const t of teams) {
      if (t.economy === undefined && typeof t.salaryBudget === 'number') t.economy = t.salaryBudget
      delete t.salaryBudget
    }
    const shift = typeof s.budgetShift === 'number' ? s.budgetShift : 0
    delete s.budgetShift
    const user = teams.find((t) => t.id === s.userTeamId)
    const league = Array.isArray(s.leagues)
      ? (s.leagues as { id: string; played: number; matchdays: unknown[] }[]).find((l) => l.id === user?.leagueId)
      : undefined
    if (shift !== 0 && user && league && typeof user.balance === 'number' && !s.seasonEnded) {
      const rounds = Math.max(1, league.matchdays.length)
      const rest = Math.round(Math.abs(shift) / rounds) * Math.max(0, rounds - league.played)
      // Konto → Budget: Der Rest des Gehaltstopfs kommt zurück; Vorschuss: Der Rest wird fällig
      const amount = shift > 0 ? rest : -Math.min(rest, user.balance)
      if (amount !== 0) {
        user.balance += amount
        const season = (s.season as { number?: number } | undefined)?.number ?? 1
        const ledger = Array.isArray(s.ledger) ? (s.ledger as unknown[]) : (s.ledger = [])
        ledger.push({ season, matchday: league.played, kind: 'umbuchung', amount, text: 'Umschichtung abgerechnet (jetzt Kaderetat)' })
      }
    }
    return s
  },
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Hebt einen alten Spielstand auf die aktuelle Version und ergänzt fehlende Felder */
export function migrate(raw: Record<string, unknown>, fromVersion: number): GameState {
  let s = raw
  let v = fromVersion
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v]
    if (step) s = step(s)
    v++
  }
  // Felder, die in späteren Ständen dazukamen, bekommen Standardwerte
  const defaults: Partial<GameState> = {
    ledger: [],
    offers: [],
    negotiations: [],
    news: [],
    history: [],
    boardConfidence: 60,
    gameOver: false,
    seasonEnded: false,
    managerName: 'Trainer',
    cups: [],
    transition: null,
    jobOffers: [],
    scouting: {},
    youthScout: 0,
    wageShare: DEFAULT_WAGE_SHARE,
    training: 'ausgewogen',
    ticket: NORMAL_TICKET,
    stadiumBuild: null,
    sponsor: null,
    sponsorOffers: [],
    cupWinners: {},
    potm: [],
    allTime: {},
    achievements: {},
    press: null,
    promises: [],
    contractTalks: [],
    staff: {},
    transferLog: [],
    rumors: [],
    euro: [],
    euroWinners: {},
  }
  for (const [k, val] of Object.entries(defaults)) if (s[k] === undefined) s[k] = structuredClone(val)
  // Bilanz: fehlende Zähler ergänzen; Startklasse aus der ersten Saison
  const history = Array.isArray(s.history) ? (s.history as { level?: number }[]) : []
  const userTeam = Array.isArray(s.teams) ? (s.teams as { id: string; leagueId: string }[]).find((t) => t.id === s.userTeamId) : undefined
  const ownLevel = Array.isArray(s.leagues) ? (s.leagues as { id: string; level: number }[]).find((l) => l.id === userTeam?.leagueId)?.level : undefined
  const startLevel = history[0]?.level ?? ownLevel ?? 10
  s.stats = { ...emptyStats(startLevel), ...(isObject(s.stats) ? s.stats : {}) }
  s.version = SAVE_VERSION
  return s as unknown as GameState
}

/** Grobe Plausibilitätsprüfung, damit kaputte Dateien nicht das Spiel zerstören */
export function validateState(s: GameState): void {
  const fail = (why: string) => {
    throw new SaveError(`Der Spielstand ist beschädigt (${why}).`)
  }
  if (!Array.isArray(s.teams) || s.teams.length < 2) fail('Vereine fehlen')
  if (!isObject(s.players)) fail('Spieler fehlen')
  const user = s.teams.find((t) => t.id === s.userTeamId)
  if (!user) fail('eigener Verein fehlt')
  if (!Array.isArray(s.leagues) || s.leagues.length === 0) fail('Ligen fehlen')
  const own = s.leagues.find((l) => l.id === user!.leagueId)
  if (!own) fail('Liga des eigenen Vereins fehlt')
  for (const l of s.leagues) {
    if (!Array.isArray(l.teamIds) || !Array.isArray(l.matchdays)) fail(`Spielplan der ${l.name}`)
    if (l.teamIds.length >= 2 && l.matchdays.length !== 2 * (l.teamIds.length - 1)) fail(`Spielplan der ${l.name}`)
    if (typeof l.played !== 'number' || l.played < 0 || l.played > l.matchdays.length) fail(`Spieltag der ${l.name}`)
  }
  if (!isObject(s.season) || s.season.played !== own!.played) fail('Spieltag ungültig')
  if (typeof s.rngState !== 'number' || typeof s.nextId !== 'number') fail('Zufallszustand fehlt')
  for (const t of s.teams) {
    if (!Array.isArray(t.lineup) || (t.lineup.length !== 11 && t.lineup.length !== 0)) fail(`Aufstellung von ${t.name}`)
    if (typeof t.balance !== 'number' || t.balance < 0) fail(`Kontostand von ${t.name}`)
  }
  if (user!.lineup.length !== 11) fail('eigene Aufstellung')
  if (!isTrainingFocus(s.training)) fail('Trainingsschwerpunkt')
  if (!Number.isInteger(s.ticket) || !TICKET_LEVELS[s.ticket]) fail('Preisstufe')
  if (!Array.isArray(s.sponsorOffers)) fail('Sponsorenangebote')
  if (!isObject(s.stats) || typeof s.stats.matches !== 'number') fail('Statistik')
  if (!Array.isArray(s.potm) || !isObject(s.allTime) || !isObject(s.achievements)) fail('Statistik')
  const teamIds = new Set(s.teams.map((t) => t.id))
  if (s.stadiumBuild && !teamIds.has(s.stadiumBuild.teamId)) fail('Stadionausbau')
  if (!Array.isArray(s.cups)) fail('Pokale fehlen')
  for (const c of s.cups) {
    if (!Array.isArray(c.rounds) || c.rounds.length === 0 || typeof c.current !== 'number' || c.current > c.rounds.length) fail(`${c.name}`)
    for (const r of c.rounds) for (const t of r.ties) if (!teamIds.has(t.homeId) || !teamIds.has(t.awayId)) fail(`Paarung im ${c.name}`)
  }
}

/** Liest eine Speicherdatei (JSON-Text). Wirft SaveError mit deutscher Meldung. */
export function parseSave(text: string): { state: GameState; savedAt: string } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new SaveError('Die Datei ist kein gültiges JSON.')
  }
  if (!isObject(data) || data.app !== SAVE_APP || !isObject(data.state)) {
    throw new SaveError('Das ist kein Spielstand des Kick Managers.')
  }
  const version = typeof data.version === 'number' ? data.version : 0
  if (version > SAVE_VERSION) throw new SaveError('Der Spielstand stammt aus einer neueren Version des Spiels.')
  if (version < 2)
    throw new SaveError('Dieser Spielstand stammt aus der alten Version mit Fantasieliga und kann nicht weitergespielt werden. Bitte starte ein neues Spiel.')
  const state = migrate(structuredClone(data.state), version)
  validateState(state)
  // Ältere Spielstände: Angebote für die neuen Werbeflächen gleich bereitstellen
  if (state.sideOffers === undefined) {
    state.sideDeals = state.sideDeals ?? []
    try {
      state.sideOffers = createSideOffers(state)
    } catch {
      state.sideOffers = []
    }
  }
  return { state, savedAt: typeof data.savedAt === 'string' ? data.savedAt : '' }
}

/** Dateiname für den Export, z. B. kick-manager-waldbach-2026-27-st05.json */
export function exportFileName(state: GameState): string {
  const team = state.teams.find((t) => t.id === state.userTeamId)
  const club = (team?.shortName ?? 'verein')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
  return `kick-manager-${club}-${state.season.label.replace('/', '-')}-st${String(state.season.played).padStart(2, '0')}.json`
}

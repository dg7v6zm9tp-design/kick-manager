// Neues Spiel: Ligensystem für eine Region erzeugen, Verein wählen, Karriere starten.
import { DEFAULT_REGION } from '../data/regions'
import type { GameState, League, Team } from '../types'
import { createIdSource } from './generator'
import { createRng } from './rng'
import { openSponsorTalks } from './club'
import { createSideOffers } from './sponsors'
import { createCups, cupDrawNews } from './cup'
import { createEuro, firstSeasonEntrants } from './euro'
import { recordMood } from './fans'
import { recordDevelopment } from './development'
import { makePreview, previewNews } from './preview'
import { NORMAL_TICKET, payroll } from './finance'
import { roundMoney } from './value'
import { START_HEADROOM } from './wages'
import { setupYouth } from './youth'
import { objectiveFor } from './season'
import { emptyStats } from './stats'
import { generateIncomingOffers } from './transfers'
import { createWorld, scheduleLeagues, syncDetail } from './world'
import { assignClauses } from './clauses'
import { DEFAULT_WAGE_SHARE } from './etat'
import { createYouthCups } from './youthcups'
import { startContract } from './coachcontract'
import { ensurePrivate } from './privatelife'

export const SAVE_VERSION = 4
/** Erste Saison: 2025/26 */
export const START_YEAR = 2025

export function seasonLabel(number: number): string {
  const y = START_YEAR + number - 1
  return `${y}/${String((y + 1) % 100).padStart(2, '0')}`
}

export interface LeagueSetup {
  seed: number
  bezirk: string
  teams: Team[]
  leagues: League[]
  rngState: number
  nextId: number
}

/** Erzeugt das Ligensystem einer Region zur Vereinsauswahl. */
export function createLeagueSetup(seed: number, bezirk: string = DEFAULT_REGION): LeagueSetup {
  const rng = createRng(seed)
  const ids = createIdSource()
  const { teams, leagues } = createWorld(rng, ids, bezirk)
  return { seed, bezirk, teams, leagues, rngState: rng.getState(), nextId: ids.peek() }
}

/** Startet die Karriere mit dem gewählten Verein. */
export function startCareer(setup: LeagueSetup, userTeamId: string, managerName = 'Trainer'): GameState {
  const rng = createRng(setup.rngState)
  const team = setup.teams.find((t) => t.id === userTeamId)
  if (!team || !setup.leagues.some((l) => l.id === team.leagueId)) throw new Error('Unbekannter Verein')
  const state: GameState = {
    version: SAVE_VERSION,
    seed: setup.seed,
    rngState: 0,
    userTeamId,
    managerName,
    teams: structuredClone(setup.teams),
    players: {},
    season: { number: 1, label: seasonLabel(1), played: 0, objective: { targetPlace: 1, label: '' } },
    nextId: setup.nextId,
    ledger: [],
    offers: [],
    negotiations: [],
    news: [],
    history: [],
    boardConfidence: 60,
    gameOver: false,
    seasonEnded: false,
    bezirk: setup.bezirk,
    leagues: structuredClone(setup.leagues),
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
    stats: emptyStats(10),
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
  const ids = { next: (prefix: string) => `${prefix}${state.nextId++}` }
  scheduleLeagues(state.leagues, rng, ids)
  syncDetail(state, rng, ids)
  // Zum Start hat der eigene Verein Luft für Verstärkungen
  const own = state.teams.find((t) => t.id === userTeamId)!
  own.economy = roundMoney(payroll(state, userTeamId) * START_HEADROOM)
  assignClauses(state)
  state.season.objective = objectiveFor(state, userTeamId)
  state.stats.startLevel = state.leagues.find((l) => l.id === team.leagueId)!.level
  createCups(state, rng)
  const euroNews = createEuro(state, firstSeasonEntrants(state), rng)
  setupYouth(state, ids, (ls, r) => scheduleLeagues(ls, r, ids))
  const youthCupNews = createYouthCups(state)
  const contractNews = startContract(state)
  ensurePrivate(state)
  openSponsorTalks(state, rng)
  state.sideDeals = []
  state.sideOffers = createSideOffers(state)
  recordMood(state, 0)
  recordDevelopment(state, 0)
  state.preview = makePreview(state)
  state.rngState = rng.getState()
  const user = state.teams.find((t) => t.id === userTeamId)!
  const league = state.leagues.find((l) => l.id === user.leagueId)!
  state.news.push({
    id: `n${state.nextId++}`,
    season: 1,
    matchday: 0,
    kind: 'vorstand',
    text: `Willkommen bei ${user.name} (${league.name})! Der Vorstand erwartet: ${state.season.objective.label}.`,
  })
  const draw = cupDrawNews(state)
  if (draw) state.news.push({ id: `n${state.nextId++}`, season: 1, matchday: 0, kind: 'info', text: draw })
  for (const text of [contractNews, ...euroNews, ...youthCupNews]) state.news.push({ id: `n${state.nextId++}`, season: 1, matchday: 0, kind: 'info', text })
  state.news.push({ id: `n${state.nextId++}`, season: 1, matchday: 0, kind: 'info', text: previewNews(state, state.preview) })
  state.news.push({
    id: `n${state.nextId++}`,
    season: 1,
    matchday: 0,
    kind: 'vorstand',
    text: 'Drei Unternehmen bieten einen Vertrag als Hauptsponsor an – wähle bis zum ersten Spieltag.',
  })
  generateIncomingOffers(state)
  return state
}

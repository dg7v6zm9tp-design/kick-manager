// Jobangebote: nach einer erfolgreichen Saison von besseren Vereinen,
// nach einer Entlassung von schwächeren.
import type { GameState, JobOffer, Team } from '../types'
import { leagueById, teamById } from './query'
import type { Rng } from './rng'
import { LOWEST_LEVEL, senior, teamRating } from './world'
import { settleBuildOnLeave } from './club'
import { NORMAL_TICKET } from './finance'
import { unlockAchievements } from './achievements'
import { clearForeign } from './morale'
import { bonusOffers, jobReach, reputation } from './reputation'
import { leaveSideDeals } from './sponsors'
import { startContract } from './coachcontract'
import { leaveSecond } from './second'
import { checkScenario } from './scenarios'

export type JobReason = 'erfolg' | 'entlassen'

/** Liga, in der ein Verein nächste Saison spielt (nach Auf- und Abstieg) */
function nextLeagueId(state: GameState, team: Team): string {
  return state.transition?.moves[team.id] ?? team.leagueId
}

function levelOf(state: GameState, leagueId: string): number | null {
  const l = leagueById(state, leagueId)
  return l && l.kind === 'liga' ? l.level : null
}

/** Anzahl der Angebote je nach Saisonverlauf */
export function offerCount(state: GameState, reason: JobReason, rng: Rng): number {
  if (reason === 'entlassen') return rng.int(2, 3)
  const s = state.history[state.history.length - 1]
  if (!s) return 0
  if (s.move === 'auf' || s.place === 1) return rng.int(1, 3)
  if (s.objectiveMet && s.place <= 3) return rng.int(1, 2)
  if (s.objectiveMet) return rng.chance(0.4) ? 1 : 0
  return 0
}

/** Erzeugt Jobangebote (verändert nichts) */
export function generateJobOffers(state: GameState, reason: JobReason, rng: Rng): JobOffer[] {
  const user = teamById(state, state.userTeamId)
  const userLevel = levelOf(state, nextLeagueId(state, user)) ?? levelOf(state, user.leagueId) ?? LOWEST_LEVEL
  const userRating = teamRating(state, user.id)
  const base = offerCount(state, reason, rng)
  if (base === 0) return []
  // Ruf: mehr Angebote und Vereine aus bis zu drei Klassen höher
  const rep = reputation(state).value
  const n = Math.min(4, base + bonusOffers(rep, userLevel))
  const reach = jobReach(rep, userLevel)
  const seniorIds = new Set(senior(state).map((l) => l.id))
  const levels = new Map<string, number>()
  const candidates = state.teams.filter((t) => {
    if (t.id === user.id || t.youthOf) return false
    const lid = nextLeagueId(state, t)
    if (!seniorIds.has(lid)) return false
    const level = levelOf(state, lid)!
    levels.set(t.id, level)
    const rating = teamRating(state, t.id)
    if (reason === 'erfolg') return (level < userLevel && level >= userLevel - reach && !t.reserve) || (level === userLevel && rating > userRating + 2)
    return level >= userLevel && level <= Math.min(LOWEST_LEVEL, userLevel + 2) && rating < userRating + 3
  })
  const offers: JobOffer[] = []
  let pool = candidates
  while (offers.length < n && pool.length > 0) {
    // höhere Klassen sind stärker: der Abstand zählt dort nur halb
    const team = rng.weighted(pool, (t) => 1 / (1 + Math.abs(teamRating(state, t.id) - userRating) * ((levels.get(t.id) ?? userLevel) < userLevel ? 0.5 : 1)))
    pool = pool.filter((t) => t.id !== team.id)
    const league = leagueById(state, nextLeagueId(state, team))!
    offers.push({
      teamId: team.id,
      text:
        reason === 'erfolg'
          ? `${team.name} (${league.name}) möchte dich als neuen Trainer verpflichten.`
          : `${team.name} (${league.name}) sucht einen Trainer und bietet dir den Posten an.`,
    })
  }
  return offers
}

/**
 * Jobangebot annehmen: Der neue Verein gilt ab der nächsten Saison.
 * Nur nach Saisonende und nur für vorliegende Angebote.
 */
export function acceptJob(prev: GameState, teamId: string): GameState {
  if (!prev.seasonEnded || !prev.jobOffers.some((o) => o.teamId === teamId)) return prev
  const state = structuredClone(prev)
  const team = teamById(state, teamId)
  const league = leagueById(state, nextLeagueId(state, team))
  state.userTeamId = teamId
  state.gameOver = false
  state.jobOffers = []
  state.boardConfidence = 55
  state.ledger = []
  state.offers = []
  state.negotiations = []
  state.contractTalks = []
  state.promises = []
  // Der Trainerstab bleibt beim alten Verein
  state.staff = {}
  state.press = null
  state.scouting = {}
  state.youthScout = 0
  state.etatWarning = 0
  delete state.etatGrace
  // Anfragen für Spieler des alten Vereins sind nicht mehr deine Sache
  state.preInterest = []
  // Schulden und Lizenz gehören zum alten Verein
  delete state.debt
  delete state.license
  delete state.insolvency
  settleBuildOnLeave(state)
  state.ticket = NORMAL_TICKET
  state.sponsor = null
  state.sponsorOffers = []
  leaveSideDeals(state)
  // Die Fans des neuen Vereins kennen den Trainer noch nicht
  state.fans = undefined
  // Serien gelten nur beim selben Verein
  state.stats.winStreak = 0
  state.stats.unbeaten = 0
  // Die Moral gilt nur für die eigenen Spieler
  clearForeign(state)
  // Scoutberichte gehören zum alten Verein
  delete state.abroad
  // Die U23 gehört zum alten Verein
  const u23 = leaveSecond(state)
  state.news.push({
    id: `n${state.nextId++}`,
    season: state.season.number,
    matchday: state.season.played,
    kind: 'vorstand',
    text: `Neuer Job: Du übernimmst ${team.name}${league ? ` (${league.name})` : ''}. ${startContract(state, teamId)}${u23 ? ` ${u23}` : ''}`,
  })
  checkScenario(state)
  unlockAchievements(state)
  return state
}

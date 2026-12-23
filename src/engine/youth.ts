// Nachwuchs: Die U19 des eigenen Vereins spielt in einer eigenen Jugendliga
// (Schnellsimulation mit Torschützen). Jedes Jahr kommen neue Talente (15–16 Jahre),
// wer 19 wird, muss hochgezogen werden oder verlässt den Verein. Das
// Jugendscouting verbessert die Qualität der Neuzugänge, die Jugendakademie
// (src/engine/academy.ts) bestimmt Plätze, Zahl der Zugänge und Entwicklung.
import type { GameState, League, MatchEvent, Player, Position, Team } from '../types'
import { unlockAchievements } from './achievements'
import { ACADEMY_LEVELS, academyBuildCost, academyCapacity, academyLevel, MAX_ACADEMY, theAcademy, toAcademy } from './academy'
import { careerLine } from './stats'
import { shiftFans } from './fans'
import { book } from './finance'
import { generatePlayer, type IdSource } from './generator'
import { squadOf, teamById, userLeague } from './query'
import { quickScore, ratingsOf } from './quicksim'
import { createRng, type Rng } from './rng'
import { MAX_SQUAD, nextShirt, type TransferResult } from './transfers'
import { levelMean, regionById } from './world'
import { verbandById } from '../data/verbaende'
import { playerValue, roundMoney, salaryFor } from './value'

export const YOUTH_LEAGUE_ID = 'jugend'
export const YOUTH_LEAGUE_SIZE = 10
/** Größe des U19-Kaders zu Saisonbeginn (kleinste Akademie) */
export const YOUTH_SQUAD = 18
/** Mit 19 ist man zu alt für die U19 */
export const YOUTH_MAX_AGE = 18
/** Jahresgebühr des Jugendscoutings in Anteilen der Wirtschaftskraft (Stufe 0–3) */
export const YOUTH_SCOUT_RATES = [0, 0.01, 0.025, 0.05]
/** Stufen des Jugendscoutings; die dritte Stufe sucht im eigenen Bundesland */
export function youthScoutLabels(state: Pick<GameState, 'bezirk'>): string[] {
  return ['Kein Scouting', 'Region', verbandById(regionById(state.bezirk).verband).land, 'Deutschland']
}

const POSITIONS: Position[] = ['TW', 'TW', 'IV', 'IV', 'IV', 'AV', 'AV', 'AV', 'ZM', 'ZM', 'ZM', 'OM', 'OM', 'FL', 'FL', 'ST', 'ST', 'ST']

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
/** erster Buchstabe groß */
const cap1 = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

export function youthIdOf(teamId: string): string {
  return `y-${teamId}`
}

/** Name der Jugendliga je nach Spielklasse des Vereins */
export function youthLeagueName(level: number, verband = 'by'): string {
  if (level <= 2) return 'A-Junioren-Bundesliga'
  // in der 3. Liga spielen Vereine aus ganz Deutschland
  if (level === 3) return 'A-Junioren-Regionalliga'
  if (level === 4) return `A-Junioren-${verbandById(verband).youth}`
  if (level <= 6) return 'A-Junioren-Landesliga'
  if (level <= 8) return verband === 'by' ? 'A-Junioren-Bezirksoberliga' : 'A-Junioren-Bezirksliga'
  return 'A-Junioren-Kreisliga'
}

/** U19 des eigenen Vereins */
export function youthTeam(state: Pick<GameState, 'teams' | 'userTeamId'>): Team | undefined {
  return state.teams.find((t) => t.id === youthIdOf(state.userTeamId))
}

export function youthLeague(state: Pick<GameState, 'leagues'>): League | undefined {
  return state.leagues.find((l) => l.id === YOUTH_LEAGUE_ID)
}

/** Spieler der eigenen U19 */
export function youthSquad(state: Pick<GameState, 'players' | 'teams' | 'userTeamId'>): Player[] {
  const team = youthTeam(state)
  return team ? squadOf(state, team.id) : []
}

export function isYouthPlayer(state: Pick<GameState, 'teams'>, p: Player): boolean {
  return !!p.teamId && !!state.teams.find((t) => t.id === p.teamId)?.youthOf
}

/** Abstand der Jugend zur ersten Mannschaft: bei Profis größer als bei Amateuren */
function youthGap(base: number): number {
  return (base - 10) * 0.35 + 6
}

/** Durchschnittliche Stärke einer U19 dieser Spielklasse */
export function youthLevelStrength(level: number): number {
  const base = levelMean(level)
  return base - youthGap(base) + 7
}

/**
 * Ein Nachwuchsspieler (15–18 Jahre). Ältere sind schon stärker; das
 * Jugendscouting hebt Stärke und vor allem das Potenzial.
 */
export function createYouthPlayer(rng: Rng, ids: IdSource, teamId: string, level: number, age: number, position: Position, scout: number): Player {
  const base = levelMean(level)
  const strength = clamp(Math.round(base - youthGap(base) + (age - 15) * 3 + rng.normal(0, 4) + scout), 3, 90)
  const p = generatePlayer(rng, ids, { position, strength, age: 17, teamId, shirt: 0, level })
  p.age = age
  const talent = rng.chance(0.04 + scout * 0.02) ? rng.int(8, 15) : 0
  p.potential = clamp(p.strength + rng.int(6, 18) + (19 - age) * 2 + scout * 2 + talent, p.strength, 96)
  p.marketValue = playerValue(p)
  p.salary = 0
  p.contractYears = 3
  // Hochgezogene Talente sind besonders motiviert
  p.morale = PROMOTED_MORALE
  return p
}

/** Vereinsname ohne den Zusatz einer zweiten Mannschaft („… II“) */
export function clubBaseName(name: string): string {
  return name.replace(/\s+I{2,}$/, '')
}

/** Namen der U19: der Verein, nicht seine zweite Mannschaft; kurz ohne „U19“ (steht ja in der Jugendliga) */
function youthNames(club: Team): Pick<Team, 'name' | 'shortName'> {
  return { name: `${clubBaseName(club.name)} U19`, shortName: clubBaseName(club.shortName) }
}

/** Vereinsfarben übernehmen, Name mit U19 */
function youthCopy(club: Team, rating: number): Team {
  return {
    ...structuredClone(club),
    id: youthIdOf(club.id),
    ...youthNames(club),
    youthOf: club.id,
    reserve: false,
    rating: Math.round(rating),
    lineup: [],
    balance: 0,
    economy: 0,
    stadium: { name: `Nachwuchsplatz ${clubBaseName(club.shortName)}`, capacity: 1000 },
  }
}

/**
 * Neue Talente zu Saisonbeginn: etwa ein Viertel der Plätze (mehr mit gutem
 * Scouting), nach einem Ausbau mindestens die Hälfte der freien Plätze – nie mehr als frei sind.
 */
export function youthIntake(rng: Rng, capacity: number, current: number, scout: number): number {
  const free = Math.max(0, capacity - current)
  const base = rng.int(Math.round((capacity * 4) / 18), Math.round((capacity * 5) / 18)) + (scout >= 2 ? Math.max(1, Math.round(capacity / 18)) : 0)
  return Math.min(free, Math.max(base, Math.ceil(free / 2)))
}

export interface YouthNews {
  text: string
}

/**
 * Stellt U19 und Jugendliga für die (neue) Saison auf und plant die Spiele:
 * - neuer Verein (Karrierestart, Jobwechsel): komplette U19 aus 15- bis 18-Jährigen
 * - sonst: Zu alte Spieler gehen, 4–6 Talente kommen neu dazu
 * - Gegner: U19-Teams von Vereinen der eigenen Liga
 * Gibt Meldungen für den Spieler zurück.
 */
export function setupYouth(state: GameState, rng: Rng, ids: IdSource, schedule: (l: League[]) => void): string[] {
  const news: string[] = []
  const club = teamById(state, state.userTeamId)
  const level = userLeague(state).level
  const ownId = youthIdOf(club.id)
  let own = state.teams.find((t) => t.id === ownId)
  // Die Akademie gehört zum Verein: Stufe beim ersten Mal festhalten
  const academy = (club.academy ??= academyLevel(state))
  const capacity = academyCapacity(academy)
  const keepers = capacity >= 32 ? 3 : 2

  // fremde Jugendteams (Gegner der Vorsaison, alter Verein) samt Spielern entfernen
  const drop = new Set(state.teams.filter((t) => t.youthOf && t.id !== ownId).map((t) => t.id))
  state.teams = state.teams.filter((t) => !drop.has(t.id))
  for (const p of Object.values(state.players)) if (p.teamId && drop.has(p.teamId)) delete state.players[p.id]
  state.leagues = state.leagues.filter((l) => l.kind !== 'jugend')

  if (!own) {
    own = youthCopy(club, youthLevelStrength(level))
    state.teams.push(own)
    const size = Math.max(YOUTH_SQUAD, Math.round(capacity * 0.9))
    for (let i = 0; i < size; i++) {
      const p = createYouthPlayer(rng, ids, own.id, level, 15 + (i % 4), POSITIONS[i % POSITIONS.length], state.youthScout)
      state.players[p.id] = p
    }
  } else {
    // Vereinsdaten (Farben, Wappen) aktuell halten
    Object.assign(own, { ...youthNames(club), colors: club.colors, crest: club.crest })
    for (const p of squadOf(state, own.id)) {
      if (p.age > YOUTH_MAX_AGE) {
        news.push(`${p.firstName} ${p.lastName} ist zu alt für die U19 und verlässt den Verein.`)
        delete state.players[p.id]
      } else {
        p.stats = { apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 }
      }
    }
    const intake = youthIntake(rng, capacity, squadOf(state, own.id).length, state.youthScout)
    if (intake === 0) news.push(`${cap1(theAcademy(ACADEMY_LEVELS[academy]))} ist voll – in diesem Jahr kommen keine neuen Talente. Ziehe Spieler hoch, gib welche ab oder baue aus.`)
    const fresh: Player[] = []
    for (let i = 0; i < intake; i++) {
      const p = createYouthPlayer(rng, ids, own.id, level, rng.int(15, 16), rng.pick(POSITIONS), state.youthScout)
      state.players[p.id] = p
      fresh.push(p)
    }
    const best = fresh.sort((a, b) => b.potential - a.potential)[0]
    if (best) news.push(`${fresh.length} Talente kommen in die U19 – das größte: ${best.firstName} ${best.lastName} (${best.position}, ${best.age} J., Potenzial ${best.potential}).`)
    // Torhüter sichern
    while (squadOf(state, own.id).filter((p) => p.position === 'TW').length < keepers) {
      const p = createYouthPlayer(rng, ids, own.id, level, rng.int(15, 17), 'TW', state.youthScout)
      state.players[p.id] = p
    }
  }
  own.leagueId = YOUTH_LEAGUE_ID

  // Gegner: U19 anderer Vereine der eigenen Liga (keine zweiten Mannschaften, jeder Ort nur einmal)
  const seen = new Set([own.shortName])
  const clubs = rng
    .shuffle(state.teams.filter((t) => t.leagueId === club.leagueId && t.id !== club.id && !t.reserve && !t.youthOf))
    .filter((t) => {
      const base = clubBaseName(t.shortName)
      if (seen.has(base)) return false
      seen.add(base)
      return true
    })
    .slice(0, YOUTH_LEAGUE_SIZE - 1)
  const typical = youthLevelStrength(level)
  const rivals = clubs.map((c) => {
    const t = youthCopy(c, typical + rng.normal(0, 3) + (c.reputation - 50) * 0.04)
    t.leagueId = YOUTH_LEAGUE_ID
    return t
  })
  state.teams.push(...rivals)
  const league: League = {
    id: YOUTH_LEAGUE_ID,
    level,
    name: youthLeagueName(level, regionById(state.bezirk).verband),
    short: 'U19',
    kind: 'jugend',
    teamIds: [own.id, ...rivals.map((t) => t.id)],
    matchdays: [],
    played: 0,
  }
  state.leagues.push(league)
  schedule([league])
  return news
}

/** Einsatzgewicht bei Toren und Vorlagen */
const GOAL_WEIGHT: Record<Position, number> = { ST: 5, FL: 3, OM: 3, ZM: 1.5, AV: 0.6, IV: 0.5, TW: 0 }
const ASSIST_WEIGHT: Record<Position, number> = { ST: 2, FL: 3, OM: 4, ZM: 2.5, AV: 1.5, IV: 0.5, TW: 0.1 }

/**
 * Jugendliga bis zum Spieltag `target` spielen. Für die eigene U19 werden
 * Einsätze, Tore und Vorlagen verteilt und die Tore als Ereignisse gespeichert.
 */
export function advanceYouth(state: GameState, league: League, target: number, rng: Rng): void {
  const end = Math.min(target, league.matchdays.length)
  if (league.played >= end) return
  const ratings = ratingsOf(state, league.teamIds)
  const ownId = youthIdOf(state.userTeamId)
  while (league.played < end) {
    for (const m of league.matchdays[league.played]) {
      if (m.result) continue
      const [hg, ag] = quickScore(rng, ratings.get(m.homeId) ?? 30, ratings.get(m.awayId) ?? 30)
      m.result = { homeGoals: hg, awayGoals: ag }
      if (m.homeId === ownId || m.awayId === ownId) m.result.events = youthMatch(state, m.homeId === ownId, hg, ag, rng)
    }
    league.played++
  }
}

/** Einsätze und Torschützen der eigenen U19 in einem Spiel */
function youthMatch(state: GameState, home: boolean, hg: number, ag: number, rng: Rng): MatchEvent[] {
  const squad = youthSquad(state).sort((a, b) => b.strength - a.strength)
  const keeper = squad.find((p) => p.position === 'TW')
  const field = squad.filter((p) => p !== keeper)
  const starters = [...(keeper ? [keeper] : []), ...field.slice(0, 10)]
  const subs = rng.shuffle(field.slice(10)).slice(0, 3)
  const played = [...starters, ...subs]
  for (const p of played) p.stats.apps++
  const own = home ? hg : ag
  const minutes = Array.from({ length: hg + ag }, () => rng.int(1, 90)).sort((a, b) => a - b)
  const sides = rng.shuffle([...Array(hg).fill('home'), ...Array(ag).fill('away')] as ('home' | 'away')[])
  const score: [number, number] = [0, 0]
  const events: MatchEvent[] = []
  let ownGoals = 0
  minutes.forEach((minute, i) => {
    const side = sides[i]
    score[side === 'home' ? 0 : 1]++
    const isOwn = (side === 'home') === home
    let playerId: string | undefined
    let assistId: string | undefined
    if (isOwn && played.length > 0 && ownGoals < own) {
      ownGoals++
      const scorer = rng.weighted(played, (p) => GOAL_WEIGHT[p.position] * Math.max(1, p.strength) + 0.01)
      scorer.stats.goals++
      playerId = scorer.id
      if (rng.chance(0.7)) {
        const others = played.filter((p) => p !== scorer)
        if (others.length) {
          const a = rng.weighted(others, (p) => ASSIST_WEIGHT[p.position] * Math.max(1, p.strength) + 0.01)
          a.stats.assists++
          assistId = a.id
        }
      }
    }
    events.push({ minute, type: 'goal', side, playerId, assistId, score: [score[0], score[1]] })
  })
  return events
}

/** Spieler, die nach dieser Saison zu alt für die U19 sind */
export function leavingYouth(state: GameState): Player[] {
  return youthSquad(state)
    .filter((p) => p.age >= YOUTH_MAX_AGE)
    .sort((a, b) => b.strength - a.strength)
}

/** Torschützen der eigenen U19 */
export function youthScorers(state: GameState, limit = 10): Player[] {
  return youthSquad(state)
    .filter((p) => p.stats.goals > 0)
    .sort((a, b) => b.stats.goals - a.stats.goals || b.stats.assists - a.stats.assists)
    .slice(0, limit)
}

/** Vertrag für den Sprung in die erste Mannschaft */
export function youthContractSalary(p: Player): number {
  return Math.max(0, roundMoney(salaryFor(p.strength, p.age) * 0.8))
}

/** U19-Spieler in den Kader der ersten Mannschaft holen */
/** Startmoral hochgezogener Talente */
export const PROMOTED_MORALE = 70

export function promoteYouth(prev: GameState, playerId: string): TransferResult {
  const p0 = prev.players[playerId]
  const own = youthTeam(prev)
  if (!p0 || !own || p0.teamId !== own.id) return { state: prev, outcome: 'fehler', message: 'Der Spieler gehört nicht zur U19.' }
  if (squadOf(prev, prev.userTeamId).length >= MAX_SQUAD) {
    return { state: prev, outcome: 'fehler', message: `Der Kader ist voll (höchstens ${MAX_SQUAD} Spieler).` }
  }
  const state = structuredClone(prev)
  const p = state.players[playerId]
  p.teamId = state.userTeamId
  p.shirt = nextShirt(state, state.userTeamId, p.position)
  p.contractYears = 3
  p.salary = youthContractSalary(p)
  p.homegrown = state.userTeamId
  // U19-Statistik zählt nicht für die Liga, bleibt aber in den Karrieredaten
  if (p.stats.apps > 0) (p.career ??= []).push(careerLine(state.season.number, own.id, p.stats))
  p.stats = { apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 }
  const text = `${p.firstName} ${p.lastName} rückt aus der U19 in den Kader auf (Vertrag über 3 Saisons).`
  state.news.push({ id: `n${state.nextId++}`, season: state.season.number, matchday: state.season.played, text, kind: 'transfer' })
  state.stats.promotedYouth++
  state.stats.bestPromotedPotential = Math.max(state.stats.bestPromotedPotential ?? 0, p.potential)
  shiftFans(state, 1, `Eigengewächs ${p.firstName} ${p.lastName} rückt auf`)
  unlockAchievements(state)
  return { state, outcome: 'angenommen', message: text }
}

/** U19-Spieler freigeben */
export function releaseYouth(prev: GameState, playerId: string): TransferResult {
  const p0 = prev.players[playerId]
  const own = youthTeam(prev)
  if (!p0 || !own || p0.teamId !== own.id) return { state: prev, outcome: 'fehler', message: 'Der Spieler gehört nicht zur U19.' }
  if (squadOf(prev, own.id).length <= 13) return { state: prev, outcome: 'fehler', message: 'Die U19 braucht mindestens 13 Spieler.' }
  const state = structuredClone(prev)
  delete state.players[playerId]
  delete state.scouting[playerId]
  return { state, outcome: 'angenommen', message: `${p0.firstName} ${p0.lastName} wurde freigegeben.` }
}

/** Jahresgebühr einer Scouting-Stufe */
export function youthScoutFee(team: Team, level: number): number {
  return roundMoney(team.economy * YOUTH_SCOUT_RATES[level])
}

/** In dieser Saison schon für das Jugendscouting bezahlt */
export function youthScoutPaid(state: GameState): number {
  return -state.ledger.filter((e) => e.season === state.season.number && e.kind === 'jugend').reduce((s, e) => s + e.amount, 0)
}

/**
 * Jugendscouting-Stufe wählen. Ein Ausbau kostet die Differenz zur schon
 * bezahlten Jahresgebühr; ein Rückbau spart erst ab der nächsten Saison.
 */
export function setYouthScout(prev: GameState, level: number): TransferResult {
  if (level < 0 || level >= YOUTH_SCOUT_RATES.length) return { state: prev, outcome: 'fehler', message: 'Unbekannte Stufe.' }
  if (level === prev.youthScout) return { state: prev, outcome: 'fehler', message: 'Diese Stufe ist schon aktiv.' }
  const team = teamById(prev, prev.userTeamId)
  const cost = Math.max(0, youthScoutFee(team, level) - youthScoutPaid(prev))
  if (cost > team.balance) return { state: prev, outcome: 'fehler', message: `Dafür fehlt das Geld (${cost.toLocaleString('de-DE')} €).` }
  const state = structuredClone(prev)
  if (cost > 0) book(state, state.userTeamId, -cost, 'jugend', `Jugendscouting: ${youthScoutLabels(prev)[level]}`)
  state.youthScout = level
  return { state, outcome: 'angenommen', message: `Jugendscouting: ${youthScoutLabels(prev)[level]}.` }
}

/** Zu Saisonbeginn: Jahresgebühr der aktuellen Stufe, sonst Rückstufung */
export function renewYouthScout(state: GameState): string | null {
  if (state.youthScout === 0) return null
  const team = teamById(state, state.userTeamId)
  let level = state.youthScout
  while (level > 0 && youthScoutFee(team, level) > team.balance) level--
  if (level > 0) book(state, team.id, -youthScoutFee(team, level), 'jugend', `Jugendscouting: ${youthScoutLabels(state)[level]}`, 0)
  const changed = level !== state.youthScout
  state.youthScout = level
  return changed ? `Das Geld reicht nicht – das Jugendscouting wird auf „${youthScoutLabels(state)[level]}“ zurückgestuft.` : null
}

/**
 * Jugendakademie um eine Stufe ausbauen. Ein Teil der neuen Plätze wird sofort
 * mit Talenten besetzt, der Rest füllt sich mit den nächsten Jahrgängen.
 */
export function upgradeAcademy(prev: GameState): TransferResult {
  const current = academyLevel(prev)
  if (prev.gameOver) return { state: prev, outcome: 'fehler', message: 'Ohne Verein lässt sich nichts ausbauen.' }
  if (current >= MAX_ACADEMY) return { state: prev, outcome: 'fehler', message: 'Die Jugendakademie ist schon voll ausgebaut.' }
  const team = teamById(prev, prev.userTeamId)
  const next = current + 1
  const cost = academyBuildCost(team, next)
  if (cost > team.balance) return { state: prev, outcome: 'fehler', message: `Dafür fehlt das Geld (${cost.toLocaleString('de-DE')} €).` }
  const state = structuredClone(prev)
  const club = teamById(state, state.userTeamId)
  const def = ACADEMY_LEVELS[next]
  if (cost > 0) book(state, club.id, -cost, 'akademie', `Ausbau ${toAcademy(def)}`)
  club.academy = next
  const own = youthTeam(state)
  let added = 0
  if (own) {
    const rng = createRng(state.rngState)
    const ids: IdSource = { next: (prefix) => `${prefix}${state.nextId++}` }
    const level = userLeague(state).level
    const room = Math.max(0, def.capacity - squadOf(state, own.id).length)
    added = Math.min(room, Math.round((def.capacity - academyCapacity(current)) * 0.4))
    for (let i = 0; i < added; i++) {
      const p = createYouthPlayer(rng, ids, own.id, level, rng.int(15, 16), rng.pick(POSITIONS), state.youthScout)
      state.players[p.id] = p
    }
    state.rngState = rng.getState()
  }
  unlockAchievements(state)
  const text = `${cap1(theAcademy(def))} ist eröffnet: ${def.capacity} Plätze für Talente${added > 0 ? `, ${added} neue Talente sind sofort dabei` : ''}.`
  state.news.push({ id: `n${state.nextId++}`, season: state.season.number, matchday: state.season.played, text, kind: 'info' })
  return { state, outcome: 'angenommen', message: text }
}

/** Jugendakademie um eine Stufe zurückbauen: spart Unterhalt ab der nächsten Saison, kein Geld zurück */
export function downgradeAcademy(prev: GameState): TransferResult {
  const current = academyLevel(prev)
  if (prev.gameOver) return { state: prev, outcome: 'fehler', message: 'Ohne Verein lässt sich nichts zurückbauen.' }
  if (current <= 0) return { state: prev, outcome: 'fehler', message: 'Kleiner geht es nicht.' }
  const state = structuredClone(prev)
  const club = teamById(state, state.userTeamId)
  club.academy = current - 1
  const def = ACADEMY_LEVELS[current - 1]
  const over = youthSquad(state).length - def.capacity
  return {
    state,
    outcome: 'angenommen',
    message: `Zurückgebaut ${toAcademy(def)} (${def.capacity} Plätze).${over > 0 ? ` ${over} Talente zu viel: Bis wieder Platz ist, kommen keine neuen.` : ''}`,
  }
}

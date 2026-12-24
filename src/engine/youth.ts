// Nachwuchs: Die Akademie des eigenen Vereins hat drei Jahrgänge (U15: 13–14,
// U17: 15–16, U19: 17–18 Jahre), jeder spielt in einer eigenen Jugendliga
// (Schnellsimulation mit Torschützen). Talente rücken jeden Sommer nach Alter
// auf; wer 19 wird, muss hochgezogen werden oder verlässt den Verein. Neue
// Talente kommen über den Sichtungstag: Zum Saisonstart stellen die Scouts
// Kandidaten vor, bis zum 3. Spieltag kann man ihnen gegen eine Förderprämie
// einen Platz geben, andere Vereine schnappen umworbene Talente weg. Das
// Jugendscouting bringt mehr und bessere Kandidaten mit genauerer Schätzung,
// die Jugendakademie (src/engine/academy.ts) Plätze, Kandidaten und Entwicklung.
import type { GameState, League, MatchEvent, Player, Position, Team, TrialCandidate, YouthGroup, YouthTrial } from '../types'
import { unlockAchievements } from './achievements'
import { ACADEMY_LEVELS, academyBuildCost, academyCapacity, academyLevel, academyRep, hasDept, MAX_ACADEMY, repEffects, theAcademy, toAcademy } from './academy'
import { careerLine } from './stats'
import { shiftFans } from './fans'
import { book } from './finance'
import { generatePlayer, type IdSource } from './generator'
import { recordGraduate } from './graduates'
import { trainedSeasons } from './claims'
import { playerName, squadOf, teamById, userLeague } from './query'
import { quickScore, ratingsOf } from './quicksim'
import { createRng, type Rng } from './rng'
import { MAX_SQUAD, nextShirt, type TransferResult } from './transfers'
import { levelMean, regionById } from './world'
import { verbandById } from '../data/verbaende'
import { formatMoney, playerValue, roundMoney, salaryFor } from './value'
import { staffLevel, youthCoachBonus } from './staff'
import { addMilestone } from './milestones'

export const YOUTH_LEAGUE_ID = 'jugend'
export const YOUTH_LEAGUE_SIZE = 10
/** Mit 19 ist man zu alt für die U19 */
export const YOUTH_MAX_AGE = 18
/** jüngster Jahrgang der Akademie */
export const YOUTH_MIN_AGE = 13
/** ab diesem Alter darf ein Talent einen Profivertrag unterschreiben */
export const PRO_CONTRACT_AGE = 15
/** Jahrgänge, älteste zuerst */
export const YOUTH_GROUPS: YouthGroup[] = ['U19', 'U17', 'U15']
export const GROUP_AGES: Record<YouthGroup, [number, number]> = { U19: [17, 18], U17: [15, 16], U15: [13, 14] }
/** Stärke eines Jahrgangs im Vergleich zur U19 */
const GROUP_OFFSET: Record<YouthGroup, number> = { U19: 0, U17: -6, U15: -12 }
const GROUP_PREFIX: Record<YouthGroup, string> = { U19: 'y', U17: 'y17', U15: 'y15' }
const GROUP_LEAGUE: Record<YouthGroup, string> = { U19: YOUTH_LEAGUE_ID, U17: 'jugend-u17', U15: 'jugend-u15' }
/** Mindestgröße eines Jahrgangs, darunter füllt der Breitensport auf */
export const YOUTH_MIN_GROUP = 11
/** weitere Kandidaten mit Internat */
export const INTERNAT_CANDIDATES = 4
/** Stärkebonus der eigenen Jugendteams mit Videoanalyse */
export const VIDEO_BONUS = 2
/** so viele Talente dürfen gleichzeitig bei den Profis mittrainieren */
export const PRO_TRAINING_MAX = 3
/** unter diesem Anteil der Jugendspiele gilt ein Talent als ohne Spielzeit */
export const BENCH_SHARE = 0.25
/** IDs der drei Jugendligen */
export const YOUTH_LEAGUE_IDS = YOUTH_GROUPS.map((g) => GROUP_LEAGUE[g])
/** Zusagen beim Sichtungstag bis einschließlich zu diesem Ligaspieltag */
export const TRIAL_DEADLINE = 3
/** weitere Kandidaten je Stufe des Jugendscoutings */
export const TRIAL_SCOUT_BONUS = 2
/** Breite der Potenzial-Schätzung (±) je Stufe des Jugendscoutings */
export const TRIAL_SPREAD = [10, 7, 5, 3]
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

/** ID des Jugendteams eines Vereins (U19: „y-…“) */
export function youthIdOf(teamId: string, group: YouthGroup = 'U19'): string {
  return `${GROUP_PREFIX[group]}-${teamId}`
}

/** IDs aller drei Jahrgänge eines Vereins */
export function youthIdsOf(teamId: string): string[] {
  return YOUTH_GROUPS.map((g) => youthIdOf(teamId, g))
}

/** Gehört das Team zur eigenen Akademie? */
export function isOwnYouthTeam(state: Pick<GameState, 'userTeamId'>, teamId: string | null | undefined): boolean {
  return !!teamId && youthIdsOf(state.userTeamId).includes(teamId)
}

/** Jahrgang nach Alter (Ältere zählen zur U19) */
export function groupOfAge(age: number): YouthGroup {
  return age <= GROUP_AGES.U15[1] ? 'U15' : age <= GROUP_AGES.U17[1] ? 'U17' : 'U19'
}

/** Jahrgang eines Jugendteams */
export function groupOf(team: Pick<Team, 'ageGroup'>): YouthGroup {
  return team.ageGroup ?? 'U19'
}

/** Name der Jugendliga je nach Spielklasse des Vereins und Jahrgang */
export function youthLeagueName(level: number, verband = 'by', group: YouthGroup = 'U19'): string {
  const letter = group === 'U19' ? 'A' : group === 'U17' ? 'B' : 'C'
  // C-Junioren haben keine Bundesliga
  if (level <= 2) return group === 'U15' ? 'C-Junioren-Regionalliga' : `${letter}-Junioren-Bundesliga`
  // in der 3. Liga spielen Vereine aus ganz Deutschland
  if (level === 3) return `${letter}-Junioren-Regionalliga`
  if (level === 4) return `${letter}-Junioren-${verbandById(verband).youth}`
  if (level <= 6) return `${letter}-Junioren-Landesliga`
  if (level <= 8) return verband === 'by' ? `${letter}-Junioren-Bezirksoberliga` : `${letter}-Junioren-Bezirksliga`
  return `${letter}-Junioren-Kreisliga`
}

/** Jugendteam des eigenen Vereins (Standard: U19) */
export function youthTeam(state: Pick<GameState, 'teams' | 'userTeamId'>, group: YouthGroup = 'U19'): Team | undefined {
  return state.teams.find((t) => t.id === youthIdOf(state.userTeamId, group))
}

/** Jugendliga eines Jahrgangs (Standard: U19) */
export function youthLeague(state: Pick<GameState, 'leagues'>, group: YouthGroup = 'U19'): League | undefined {
  return state.leagues.find((l) => l.id === GROUP_LEAGUE[group])
}

/** Spieler der eigenen Akademie – eines Jahrgangs oder aller */
export function youthSquad(state: Pick<GameState, 'players' | 'teams' | 'userTeamId'>, group?: YouthGroup): Player[] {
  const ids = group ? [youthIdOf(state.userTeamId, group)] : youthIdsOf(state.userTeamId)
  return Object.values(state.players).filter((p) => p.teamId !== null && ids.includes(p.teamId))
}

/** Freie Plätze der Akademie */
export function freeYouthPlaces(state: Pick<GameState, 'players' | 'teams' | 'leagues' | 'userTeamId'>): number {
  return Math.max(0, academyCapacity(academyLevel(state)) - youthSquad(state).length)
}

export function isYouthPlayer(state: Pick<GameState, 'teams'>, p: Player): boolean {
  return !!p.teamId && !!state.teams.find((t) => t.id === p.teamId)?.youthOf
}

/** Abstand der Jugend zur ersten Mannschaft: bei Profis größer als bei Amateuren */
function youthGap(base: number): number {
  return (base - 10) * 0.35 + 6
}

/** Durchschnittliche Stärke eines Jahrgangs (Standard: U19) dieser Spielklasse */
export function youthLevelStrength(level: number, group: YouthGroup = 'U19'): number {
  return youthRatingFor(levelMean(level), group)
}

/** Stärke eines Jugendteams zu einer ersten Mannschaft dieser Stärke */
export function youthRatingFor(base: number, group: YouthGroup = 'U19'): number {
  return base - youthGap(base) + 7 + GROUP_OFFSET[group]
}

/**
 * Ein Nachwuchsspieler (13–18 Jahre). Ältere sind schon stärker; das
 * Jugendscouting hebt Stärke und vor allem das Potenzial.
 */
export function createYouthPlayer(rng: Rng, ids: IdSource, teamId: string | null, level: number, age: number, position: Position, scout: number): Player {
  const base = levelMean(level)
  const strength = clamp(Math.round(base - youthGap(base) + (age - 15) * 3 + rng.normal(0, 4) + scout), 3, 90)
  const p = generatePlayer(rng, ids, { position, strength, age: 17, teamId: teamId ?? '', shirt: 0, level })
  p.teamId = teamId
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

/** Namen eines Jugendteams: der Verein, nicht seine zweite Mannschaft; kurz ohne Jahrgang (steht ja in der Jugendliga) */
function youthNames(club: Team, group: YouthGroup): Pick<Team, 'name' | 'shortName'> {
  return { name: `${clubBaseName(club.name)} ${group}`, shortName: clubBaseName(club.shortName) }
}

/** Vereinsfarben übernehmen, Name mit Jahrgang */
function youthCopy(club: Team, rating: number, group: YouthGroup): Team {
  return {
    ...structuredClone(club),
    id: youthIdOf(club.id, group),
    ...youthNames(club, group),
    youthOf: club.id,
    ageGroup: group,
    reserve: false,
    rating: Math.round(rating),
    lineup: [],
    balance: 0,
    economy: 0,
    stadium: { name: `Nachwuchsplatz ${clubBaseName(club.shortName)}`, capacity: 1000 },
  }
}

export interface YouthNews {
  text: string
}

/**
 * Stellt die drei Jahrgänge und ihre Jugendligen für die (neue) Saison auf und plant die Spiele:
 * - neuer Verein (Karrierestart, Jobwechsel): komplette Akademie aus 13- bis 18-Jährigen
 * - sonst: Zu alte Spieler gehen, alle rücken nach Alter in ihren Jahrgang
 * - Sichtungstag mit Kandidaten für die freien Plätze
 * - Gegner: Jugendteams von Vereinen der eigenen Liga
 * Nutzt einen eigenen Zufall, damit die Profis davon unberührt bleiben.
 * Gibt Meldungen für den Spieler zurück.
 */
export function setupYouth(state: GameState, ids: IdSource, schedule: (l: League[], rng: Rng) => void): string[] {
  const news: string[] = []
  // eigener Zufall: Die Jugend verschiebt den Spielverlauf der Profis nicht
  const rng = createRng(`jugend:${state.seed}:${state.season.number}:${state.userTeamId}`)
  const club = teamById(state, state.userTeamId)
  const level = userLeague(state).level
  const ownIds = new Set(youthIdsOf(club.id))
  const isNew = !state.teams.some((t) => t.id === youthIdOf(club.id))
  // Die Akademie gehört zum Verein: Stufe beim ersten Mal festhalten
  const academy = (club.academy ??= academyLevel(state))
  const capacity = academyCapacity(academy)

  // fremde Jugendteams (Gegner der Vorsaison, alter Verein) samt Spielern entfernen
  const drop = new Set(state.teams.filter((t) => t.youthOf && !ownIds.has(t.id)).map((t) => t.id))
  state.teams = state.teams.filter((t) => !drop.has(t.id))
  for (const p of Object.values(state.players)) if (p.teamId && drop.has(p.teamId)) delete state.players[p.id]
  state.leagues = state.leagues.filter((l) => l.kind !== 'jugend')

  // eigene Jahrgänge anlegen bzw. aktuell halten (Farben, Wappen, Stärke der Spielklasse)
  const teams = {} as Record<YouthGroup, Team>
  for (const g of YOUTH_GROUPS) {
    let t = state.teams.find((x) => x.id === youthIdOf(club.id, g))
    if (!t) {
      t = youthCopy(club, youthLevelStrength(level, g), g)
      state.teams.push(t)
    } else {
      Object.assign(t, { ...youthNames(club, g), colors: club.colors, crest: club.crest, ageGroup: g, rating: Math.round(youthLevelStrength(level, g)) })
    }
    t.leagueId = GROUP_LEAGUE[g]
    teams[g] = t
  }

  if (isNew) {
    // rund 85 % der Plätze, jeder Jahrgang spielfähig; der Rest bleibt für den Sichtungstag
    const size = Math.min(capacity, Math.max(Math.round(capacity * 0.85), YOUTH_GROUPS.length * YOUTH_MIN_GROUP))
    YOUTH_GROUPS.forEach((g, gi) => {
      const [lo, hi] = GROUP_AGES[g]
      const n = Math.floor(size / YOUTH_GROUPS.length) + (gi < size % YOUTH_GROUPS.length ? 1 : 0)
      for (let i = 0; i < n; i++) {
        const p = createYouthPlayer(rng, ids, teams[g].id, level, i % 2 === 0 ? hi : lo, POSITIONS[i % POSITIONS.length], state.youthScout)
        state.players[p.id] = p
      }
    })
  } else {
    for (const p of Object.values(state.players)) {
      if (!p.teamId || !ownIds.has(p.teamId)) continue
      if (p.age > YOUTH_MAX_AGE) {
        news.push(`${p.firstName} ${p.lastName} ist zu alt für die U19 und verlässt den Verein.`)
        delete state.players[p.id]
        continue
      }
      p.stats = { apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 }
      p.teamId = teams[groupOfAge(Math.max(YOUTH_MIN_AGE, p.age))].id
    }
  }
  // Torhüter sichern: in jedem Jahrgang einer, in der U19 zwei
  for (const g of YOUTH_GROUPS) {
    const need = g === 'U19' ? 2 : 1
    while (squadOf(state, teams[g].id).filter((p) => p.position === 'TW').length < need) {
      const [lo, hi] = GROUP_AGES[g]
      const p = createYouthPlayer(rng, ids, teams[g].id, level, rng.int(lo, hi), 'TW', state.youthScout)
      state.players[p.id] = p
    }
  }

  // Sichtungstag (eigener Zufall, damit der Spielverlauf gleich bleibt)
  state.youthTrial = createTrial(state, ids)
  news.push(trialNews(state, state.youthTrial))

  // Gegner: Jugend anderer Vereine der eigenen Liga (keine zweiten Mannschaften, jeder Ort nur einmal)
  const seen = new Set([clubBaseName(club.shortName)])
  const clubs = rng
    .shuffle(state.teams.filter((t) => t.leagueId === club.leagueId && t.id !== club.id && !t.reserve && !t.youthOf))
    .filter((t) => {
      const base = clubBaseName(t.shortName)
      if (seen.has(base)) return false
      seen.add(base)
      return true
    })
    .slice(0, YOUTH_LEAGUE_SIZE - 1)
  const verband = regionById(state.bezirk).verband
  const leagues: League[] = []
  for (const g of YOUTH_GROUPS) {
    const typical = youthLevelStrength(level, g)
    const rivals = clubs.map((c) => {
      const t = youthCopy(c, typical + rng.normal(0, 3) + (c.reputation - 50) * 0.04, g)
      t.leagueId = GROUP_LEAGUE[g]
      return t
    })
    state.teams.push(...rivals)
    leagues.push({
      id: GROUP_LEAGUE[g],
      level,
      name: youthLeagueName(level, verband, g),
      short: g,
      kind: 'jugend',
      ageGroup: g,
      teamIds: [teams[g].id, ...rivals.map((t) => t.id)],
      matchdays: [],
      played: 0,
    })
  }
  state.leagues.push(...leagues)
  schedule(leagues, rng)
  return news
}

// ---------------------------------------------------------------- Sichtungstag

/** Kandidaten beim Sichtungstag: mehr mit größerer Akademie und besserem Scouting */
export function trialCount(academy: number, scout: number): number {
  return ACADEMY_LEVELS[Math.max(0, Math.min(MAX_ACADEMY, academy))].candidates + scout * TRIAL_SCOUT_BONUS
}

/** Einmalige Förderprämie für ein Talent (geschätztes Potenzial, umworbene Talente kosten mehr) */
export function trialBonus(club: Pick<Team, 'economy'>, potential: number, rival: boolean): number {
  const f = 1 + Math.max(0, potential - 50) / 10
  return Math.max(250, roundMoney(club.economy * 0.0003 * f * (rival ? 1.5 : 1)))
}

/** Kandidaten für den Sichtungstag der laufenden Saison */
export function createTrial(state: GameState, ids: IdSource): YouthTrial {
  const rng = createRng(`sichtung:${state.seed}:${state.season.number}:${state.userTeamId}`)
  const club = teamById(state, state.userTeamId)
  const level = userLeague(state).level
  const academy = academyLevel(state)
  const scout = state.youthScout
  const fx = repEffects(academyRep(state))
  // größere und angesehenere Akademien ziehen bessere Talente an
  const quality = scout + academy * 0.25 + fx.quality
  const base = TRIAL_SPREAD[Math.max(0, Math.min(TRIAL_SPREAD.length - 1, scout))]
  const spread = hasDept(state, 'video') ? Math.round(base * 0.6) : base
  const keepers = hasDept(state, 'torwart')
  const rivals = state.teams.filter((t) => t.leagueId === club.leagueId && t.id !== club.id && !t.reserve && !t.youthOf)
  const candidates: TrialCandidate[] = []
  const count = trialCount(academy, scout) + fx.candidates + (hasDept(state, 'internat') ? INTERNAT_CANDIDATES : 0)
  for (let i = 0; i < count; i++) {
    // meist 13-Jährige, manchmal Spätentdeckte bis 16
    const age = rng.chance(0.65) ? 13 : rng.chance(0.6) ? 14 : rng.int(15, 16)
    const position = rng.pick(POSITIONS)
    const player = createYouthPlayer(rng, ids, null, level, age, position, quality + (keepers && position === 'TW' ? 1.5 : 0))
    const center = player.potential + rng.int(-Math.ceil(spread / 2), Math.ceil(spread / 2))
    const potLo = clamp(Math.min(player.potential, center - spread), 1, 99)
    const potHi = clamp(Math.max(player.potential, center + spread), 1, 99)
    // Toptalente sind begehrt
    const rival = rivals.length > 0 && rng.chance(clamp(0.05 + (player.potential - 60) * 0.015, 0.05, 0.6)) ? clubBaseName(rng.pick(rivals).name) : undefined
    const bonus = trialBonus(club, (potLo + potHi) / 2, !!rival) * (hasDept(state, 'schule') ? 0.7 : 1)
    candidates.push({ player, potLo, potHi, bonus: Math.max(250, roundMoney(bonus)), ...(rival ? { rival } : {}) })
  }
  candidates.sort((a, b) => b.potHi + b.potLo - (a.potHi + a.potLo))
  return { season: state.season.number, deadline: TRIAL_DEADLINE, candidates, signed: [], lost: [] }
}

function trialNews(state: GameState, trial: YouthTrial): string {
  const free = freeYouthPlaces(state)
  const top = trial.candidates[0]
  const best = top ? ` Das größte Talent: ${playerName(top.player)} (${top.player.position}, ${top.player.age} J., Potenzial ${top.potLo}–${top.potHi}).` : ''
  const room = free > 0 ? `${free} Plätze sind frei` : 'Die Akademie ist voll – gib Talente ab oder baue aus'
  return `Sichtungstag: ${trial.candidates.length} Kandidaten stellen sich vor. ${room}, Zusagen bis zum ${trial.deadline}. Spieltag.${best}`
}

/** Offener Sichtungstag (Zusagen noch möglich) */
export function openTrial(state: Pick<GameState, 'youthTrial' | 'season' | 'gameOver'>): YouthTrial | null {
  const t = state.youthTrial
  if (!t || state.gameOver || t.season !== state.season.number || state.season.played >= t.deadline || t.candidates.length === 0) return null
  return t
}

/** Warum eine Zusage nicht geht (null = geht) */
export function trialBlocker(state: GameState, index: number): string | null {
  const t = openTrial(state)
  const c = t?.candidates[index]
  if (!t || !c) return 'Der Sichtungstag ist vorbei.'
  if (freeYouthPlaces(state) <= 0) return 'Die Akademie ist voll – gib zuerst ein Talent ab oder baue aus.'
  if (teamById(state, state.userTeamId).balance < c.bonus) return `Für die Förderprämie fehlt das Geld (${formatMoney(c.bonus)}).`
  return null
}

/** Einem Kandidaten einen Platz geben: Förderprämie zahlen, Talent kommt in seinen Jahrgang */
export function signTrial(prev: GameState, index: number): TransferResult {
  const blocker = trialBlocker(prev, index)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const trial = state.youthTrial!
  const [c] = trial.candidates.splice(index, 1)
  const p = c.player
  p.teamId = youthIdOf(state.userTeamId, groupOfAge(p.age))
  state.players[p.id] = p
  if (c.bonus > 0) book(state, state.userTeamId, -c.bonus, 'akademie', `Förderprämie ${playerName(p)}`)
  trial.signed.push(playerName(p))
  const text = `${playerName(p)} (${p.position}, ${p.age} J.) kommt in die ${groupOfAge(p.age)}${c.rival ? ` – ${c.rival} hat das Nachsehen` : ''}.`
  state.news.push({ id: `n${state.nextId++}`, season: state.season.number, matchday: state.season.played, text, kind: 'transfer' })
  return { state, outcome: 'angenommen', message: `${text} Förderprämie ${formatMoney(c.bonus)}.` }
}

/**
 * Nach dem Sichtungstag füllen Kinder aus dem Breitensport Jahrgänge mit zu
 * wenigen Spielern auf, solange Platz ist: ohne Sichtung, mit wenig Potenzial.
 * Gibt die Zahl der neuen Spieler zurück.
 */
export function fillYouthGroups(state: GameState, rng: Rng, ids: IdSource): number {
  const level = userLeague(state).level
  const capacity = academyCapacity(academyLevel(state))
  let filled = 0
  for (const g of YOUTH_GROUPS) {
    const team = youthTeam(state, g)
    if (!team) continue
    while (squadOf(state, team.id).length < YOUTH_MIN_GROUP && youthSquad(state).length < capacity) {
      const [lo, hi] = GROUP_AGES[g]
      const p = createYouthPlayer(rng, ids, team.id, level, rng.int(lo, hi), POSITIONS[filled % POSITIONS.length], 0)
      p.potential = Math.max(p.strength, p.potential - 6)
      p.marketValue = playerValue(p)
      state.players[p.id] = p
      filled++
    }
  }
  return filled
}

// ---------------------------------------------------------------- Spielzeit und Profitraining

/** Talente, die bei den Profis mittrainieren */
export function proTrainees(state: Pick<GameState, 'players' | 'teams' | 'userTeamId'>): Player[] {
  return youthSquad(state).filter((p) => p.proTraining)
}

/** Warum ein Talent nicht (mehr) bei den Profis mittrainieren kann (null = geht) */
export function proTrainingBlocker(state: GameState, p: Player): string | null {
  if (!isOwnYouthTeam(state, p.teamId)) return 'Nur Talente der eigenen Jugend.'
  if (p.proTraining) return null
  if (p.age < PRO_CONTRACT_AGE) return `Erst ab ${PRO_CONTRACT_AGE} Jahren.`
  if (proTrainees(state).length >= PRO_TRAINING_MAX) return `Höchstens ${PRO_TRAINING_MAX} Talente trainieren bei den Profis mit.`
  return null
}

/** Profitraining an- oder abschalten: +1 Stärke je Saison (bis zum Potenzial), kein Frust über wenig Spielzeit */
export function toggleProTraining(prev: GameState, playerId: string): TransferResult {
  const p0 = prev.players[playerId]
  if (!p0) return { state: prev, outcome: 'fehler', message: 'Spieler nicht gefunden.' }
  const blocker = proTrainingBlocker(prev, p0)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const p = state.players[playerId]
  if (p.proTraining) {
    delete p.proTraining
    return { state, outcome: 'angenommen', message: `${playerName(p)} trainiert wieder nur mit der Jugend.` }
  }
  p.proTraining = true
  return { state, outcome: 'angenommen', message: `${playerName(p)} trainiert ab sofort bei den Profis mit.` }
}

/** Anteil der Spiele seines Jahrgangs, in denen das Talent dabei war (null = noch zu früh) */
export function youthPlayShare(state: Pick<GameState, 'teams' | 'leagues'>, p: Player): number | null {
  const team = p.teamId ? state.teams.find((t) => t.id === p.teamId) : undefined
  if (!team?.youthOf) return null
  const league = state.leagues.find((l) => l.id === team.leagueId)
  if (!league || league.played < 6) return null
  return p.stats.apps / league.played
}

/** Bekommt kaum Spielzeit (und trainiert nicht bei den Profis) */
export function isBenched(state: Pick<GameState, 'teams' | 'leagues'>, p: Player): boolean {
  const share = youthPlayShare(state, p)
  return share !== null && share < BENCH_SHARE && !p.proTraining
}

/** Chance, dass ein Talent ohne Spielzeit im Sommer geht */
export function benchLeaveChance(school: boolean): number {
  return school ? 0.15 : 0.35
}

/** Chance pro Spieltag, dass ein anderer Verein das Talent holt */
export function snatchChance(c: TrialCandidate): number {
  return c.rival ? 0.3 : clamp(0.02 + (c.player.potential - 60) * 0.006, 0.02, 0.2)
}

/**
 * Nach einem Ligaspieltag: Andere Vereine schnappen Kandidaten weg; nach der
 * Frist ist der Sichtungstag vorbei (verändert state). Gibt Meldungen zurück.
 */
export function trialMatchday(state: GameState): string[] {
  const t = state.youthTrial
  if (!t || t.season !== state.season.number || t.closed || state.gameOver) return []
  const rng = createRng(`sichtung:${state.seed}:${state.season.number}:${state.season.played}`)
  const news: string[] = []
  const club = teamById(state, state.userTeamId)
  const others = state.teams.filter((x) => x.leagueId === club.leagueId && x.id !== club.id && !x.reserve && !x.youthOf)
  if (state.season.played >= t.deadline) {
    if (t.candidates.length > 0) {
      news.push(`Der Sichtungstag ist vorbei: ${t.candidates.length === 1 ? 'Ein Kandidat geht' : `${t.candidates.length} Kandidaten gehen`} zu anderen Vereinen.`)
      for (const c of t.candidates) t.lost.push({ name: playerName(c.player), club: c.rival ?? (others.length > 0 ? clubBaseName(rng.pick(others).name) : 'ein anderer Verein') })
    }
    t.candidates = []
    t.closed = true
    const filled = fillYouthGroups(state, rng, { next: (prefix) => `${prefix}${state.nextId++}` })
    if (filled > 0) news.push(`${filled === 1 ? 'Ein Kind' : `${filled} Kinder`} aus dem Breitensport ${filled === 1 ? 'füllt' : 'füllen'} die Jahrgänge auf – ohne Sichtung, mit wenig Potenzial.`)
    return news
  }
  // Internat und guter Ruf halten Talente
  const hold = repEffects(academyRep(state)).snatch * (hasDept(state, 'internat') ? 0.6 : 1)
  t.candidates = t.candidates.filter((c) => {
    if (!rng.chance(snatchChance(c) * hold)) return true
    const to = c.rival ?? (others.length > 0 ? clubBaseName(rng.pick(others).name) : 'ein anderer Verein')
    t.lost.push({ name: playerName(c.player), club: to })
    if (c.rival || c.potHi >= 70) news.push(`Sichtungstag: ${playerName(c.player)} (Potenzial ${c.potLo}–${c.potHi}) hat sich für ${to} entschieden.`)
    return false
  })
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
  const ownId = league.teamIds.find((id) => isOwnYouthTeam(state, id)) ?? ''
  // Videoanalyse: Die eigenen Jugendteams sind besser vorbereitet
  if (ownId && hasDept(state, 'video')) ratings.set(ownId, (ratings.get(ownId) ?? 30) + VIDEO_BONUS)
  // Jugendtrainer
  const coach = youthCoachBonus(staffLevel(state, 'jugend'))
  if (ownId && coach > 0) ratings.set(ownId, (ratings.get(ownId) ?? 30) + coach)
  while (league.played < end) {
    for (const m of league.matchdays[league.played]) {
      if (m.result) continue
      const [hg, ag] = quickScore(rng, ratings.get(m.homeId) ?? 30, ratings.get(m.awayId) ?? 30)
      m.result = { homeGoals: hg, awayGoals: ag }
      if (m.homeId === ownId || m.awayId === ownId) m.result.events = youthMatch(state, ownId, m.homeId === ownId, hg, ag, rng)
    }
    league.played++
  }
}

/** Einsätze und Torschützen eines eigenen Jugendteams in einem Spiel (`count`: in die Ligastatistik) */
export function youthMatch(state: GameState, teamId: string, home: boolean, hg: number, ag: number, rng: Rng, count = true): MatchEvent[] {
  const squad = squadOf(state, teamId).sort((a, b) => b.strength - a.strength)
  const keeper = squad.find((p) => p.position === 'TW')
  const field = squad.filter((p) => p !== keeper)
  const starters = [...(keeper ? [keeper] : []), ...field.slice(0, 10)]
  const subs = rng.shuffle(field.slice(10)).slice(0, 3)
  const played = [...starters, ...subs]
  if (count) for (const p of played) p.stats.apps++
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
      if (count) scorer.stats.goals++
      playerId = scorer.id
      if (rng.chance(0.7)) {
        const others = played.filter((p) => p !== scorer)
        if (others.length) {
          const a = rng.weighted(others, (p) => ASSIST_WEIGHT[p.position] * Math.max(1, p.strength) + 0.01)
          if (count) a.stats.assists++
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
/** Höchstzahl Spieler in der U23 (wie src/engine/second.ts) */
const U23_MAX = 24

export function promoteYouth(prev: GameState, playerId: string, toSecond = false): TransferResult {
  const p0 = prev.players[playerId]
  if (!p0 || !isOwnYouthTeam(prev, p0.teamId)) return { state: prev, outcome: 'fehler', message: 'Der Spieler gehört nicht zur eigenen Jugend.' }
  if (p0.age < PRO_CONTRACT_AGE) return { state: prev, outcome: 'fehler', message: `Für einen Profivertrag muss ein Talent mindestens ${PRO_CONTRACT_AGE} sein.` }
  const own = teamById(prev, p0.teamId!)
  if (toSecond) {
    const second = prev.second?.clubId === prev.userTeamId && !prev.gameOver
    if (!second) return { state: prev, outcome: 'fehler', message: 'Der Verein hat keine U23.' }
    const n = Object.values(prev.players).filter((p) => p.teamId === prev.userTeamId && p.u23 === prev.userTeamId).length
    if (n >= U23_MAX) return { state: prev, outcome: 'fehler', message: `Die U23 ist voll (höchstens ${U23_MAX} Spieler).` }
  } else if (squadOf(prev, prev.userTeamId).length >= MAX_SQUAD) {
    return { state: prev, outcome: 'fehler', message: `Der Kader ist voll (höchstens ${MAX_SQUAD} Spieler).` }
  }
  const state = structuredClone(prev)
  const p = state.players[playerId]
  const trained = trainedSeasons(p, state.userTeamId)
  p.teamId = state.userTeamId
  if (toSecond) p.u23 = state.userTeamId
  p.shirt = nextShirt(state, state.userTeamId, p.position)
  p.contractYears = 3
  p.salary = youthContractSalary(p)
  p.homegrown = state.userTeamId
  delete p.proTraining
  delete p.youthDeal
  recordGraduate(state, p, state.userTeamId, trained)
  // U19-Statistik zählt nicht für die Liga, bleibt aber in den Karrieredaten
  if (p.stats.apps > 0) (p.career ??= []).push(careerLine(state.season.number, own.id, p.stats))
  p.stats = { apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 }
  const text = `${p.firstName} ${p.lastName} rückt aus der ${groupOf(own)} ${toSecond ? 'in die U23' : 'in den Kader'} auf (Vertrag über 3 Saisons).`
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
  if (!p0 || !isOwnYouthTeam(prev, p0.teamId)) return { state: prev, outcome: 'fehler', message: 'Der Spieler gehört nicht zur eigenen Jugend.' }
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
  addMilestone(state, { kind: 'verein', title: `Jugendakademie: ${ACADEMY_LEVELS[next].name}`, text: `${def.capacity} Plätze für Talente`, weight: next >= 3 ? 2 : 1 })
  let added = 0
  if (youthTeam(state)) {
    const rng = createRng(state.rngState)
    const ids: IdSource = { next: (prefix) => `${prefix}${state.nextId++}` }
    const level = userLeague(state).level
    const room = Math.max(0, def.capacity - youthSquad(state).length)
    added = Math.min(room, Math.round((def.capacity - academyCapacity(current)) * 0.4))
    for (let i = 0; i < added; i++) {
      const age = rng.int(YOUTH_MIN_AGE, 16)
      const own = youthTeam(state, groupOfAge(age)) ?? youthTeam(state)!
      const p = createYouthPlayer(rng, ids, own.id, level, age, rng.pick(POSITIONS), state.youthScout)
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

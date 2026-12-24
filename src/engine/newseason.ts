// Saisonwechsel: Prämien, Auf- und Abstieg, Altern, Entwicklung, Karriereende,
// Verträge, Nachwuchs, Detailgrad, Budgets und neue Spielpläne aller Ligen.
import type { GameState, NewsItem, Player, Position } from '../types'
import { aiLineup } from './ai'
import { homeCrowdStats, openSponsorTalks, progressBuild, SUMMER_BUILD } from './club'
import { book, FULL_HOUSE, payroll, placementBonus } from './finance'
import { seasonLabel } from './game'
import { generateFreeAgents, generatePlayer, type IdSource } from './generator'
import { bestFormation, repairLineup } from './lineup'
import { applyTransition } from './promotion'
import { clubPlayers, leagueById, leagueOf, playerName, squadOf, teamById, userLeague } from './query'
import { createRng, type Rng } from './rng'
import { createCups, cupDrawNews, rememberCupWinners } from './cup'
import { createEuro, driftEuroRatings, germanEntrants } from './euro'
import { unlockAchievements } from './achievements'
import { closeCareerSeason, closeGrowthSeason, resetSeasonStats, WORLD_CLASS } from './stats'
import { updateLegends } from './museum'
import { FAVORITE_FREE, fanFavorite, fansAfterSeason, recordMood, shiftFans } from './fans'
import { makePreview, previewNews } from './preview'
import { resetDevelopment } from './development'
import { coachesNewSeason } from './coaches'
import { endLoans } from './loans'
import { assignClauses, triggerClauses } from './clauses'
import { tournamentFatigue } from './nations'
import { benchLeaveChance, groupOfAge, isBenched, renewYouthScout, setupYouth, youthIdsOf, youthSquad } from './youth'
import { academyGrowth, academyLevel, hasDept, payAcademyUpkeep } from './academy'
import { rateAcademy } from './academyrep'
import { updateGraduates } from './graduates'
import { payYouthDeals, paySubsidy, poachYouth, resellGraduates } from './youthfunds'
import { createYouthCups } from './youthcups'
import { payFacilityUpkeep } from './facilities'
import { aiMarket, trimTicker } from './market'
import { settleMorale } from './morale'
import { objectiveFor } from './season'
import { leagueTable } from './table'
import { generateIncomingOffers, MAX_CONTRACT_AGE, MAX_SQUAD, MIN_SQUAD, nextShirt } from './transfers'
import { formatMoney, playerValue, roundMoney, salaryFor } from './value'
import { describeRaises, nextSeasonEconomy, START_HEADROOM } from './wages'
import { ETAT_TOLERANCE, etatOf, grantEtatGrace } from './etat'
import { settlePreContracts } from './precontract'
import { renewSideDeals } from './sponsors'
import { budgetFor, levelMean, POOL_EXTERN, scheduleLeagues, senior, syncDetail, teamRating } from './world'
import { privateNewSeason } from './privatelife'
import { staffLevel, youthCoachGrowth } from './staff'
import { LEGEND_MIN_APPS } from './legends'
import { closeSecondSeason, newSecondSeason, secondPractice, U23_AGE, U23_PRACTICE_CHANCE, U23_REGULAR } from './second'
import { abroadNewSeason } from './abroad'
import { checkScenario } from './scenarios'

/** Ab diesem Alter denken Spieler ans Karriereende */
export const RETIRE_FROM = 34
/** Zielgröße der KI-Kader */
export const AI_SQUAD_TARGET = 22
/** Mindestens so viele Torhüter je Kader */
export const MIN_KEEPERS = 2
/** Höchstzahl vereinsloser Spieler */
export const FREE_AGENT_MAX = 40
/** So viele Vereinslose gibt es zum Saisonstart mindestens */
export const FREE_AGENT_MIN = 12
/** Das Ansehen nähert sich jede Saison um diesen Anteil der tatsächlichen Stärke der Mannschaft an */
export const REP_DRIFT = 0.25

/** Mindestbesetzung je Position für Nachwuchs und KI-Einkäufe */
const POSITION_NEEDS: Record<Position, number> = { TW: 2, IV: 4, AV: 3, ZM: 4, OM: 2, FL: 2, ST: 3 }

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

/**
 * Ein Jahr Entwicklung: Alter +1, junge Spieler wachsen Richtung Potenzial,
 * ältere bauen ab. Stammspieler (≥ 9 Einsätze) entwickeln sich etwas besser.
 * Setzt Saisonstatistik und Form zurück. Verändert den Spieler.
 */
export function developPlayer(p: Player, rng: Rng): void {
  p.age += 1
  const gap = Math.max(0, p.potential - p.strength)
  const regular = p.stats.apps >= 9 ? 1 : 0
  let delta: number
  if (p.age <= 23) delta = Math.min(gap, Math.round(gap * (0.25 + rng.random() * 0.3)) + regular)
  else if (p.age <= 28) delta = gap > 0 ? Math.min(gap, rng.int(0, 2) + regular) : rng.int(-1, 1)
  else if (p.age <= 31) delta = rng.int(-3, 0) + (regular && rng.chance(0.5) ? 1 : 0)
  else delta = rng.int(-5, -1)
  p.strength = clamp(p.strength + delta, 5, 96)
  p.potential = p.age >= 29 ? p.strength : Math.max(p.potential, p.strength)
  p.marketValue = playerValue(p)
  p.form = rng.int(4, 7)
  p.stats = { apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 }
  p.yellowCount = 0
  delete p.fitness
  // Die Sommerpause heilt kleinere Verletzungen
  p.injuredMatches = Math.max(0, p.injuredMatches - 6)
}

/** Wahrscheinlichkeit für das Karriereende im (neuen) Alter */
export function retirementChance(age: number, hasClub: boolean): number {
  if (age > MAX_CONTRACT_AGE) return 1
  if (!hasClub && age >= 32) return 0.5
  if (age < RETIRE_FROM) return 0
  return age === 34 ? 0.3 : age === 35 ? 0.55 : 0.8
}

/** Position, die im Kader am dringendsten fehlt */
export function neededPosition(squad: Player[], rng: Rng): Position {
  const count = (pos: Position) => squad.filter((p) => p.position === pos).length
  if (count('TW') < MIN_KEEPERS) return 'TW'
  const positions = Object.keys(POSITION_NEEDS) as Position[]
  let best: Position | null = null
  let bestGap = 0
  for (const pos of positions) {
    const gap = POSITION_NEEDS[pos] - count(pos)
    if (gap > bestGap) {
      best = pos
      bestGap = gap
    }
  }
  return best ?? rng.weighted(positions, (pos) => POSITION_NEEDS[pos])
}

/** Erzeugt einen Nachwuchsspieler (17–18 Jahre) für einen Verein */
export function youthPlayer(state: GameState, teamId: string, position: Position, rng: Rng, ids: IdSource): Player {
  const base = teamRating(state, teamId)
  // Bei Amateuren liegt der Nachwuchs näher an der ersten Elf
  const gap = rng.int(13, 22) * clamp((base - 10) / 50, 0.3, 1)
  const p = generatePlayer(rng, ids, {
    position,
    strength: base - gap,
    age: rng.int(17, 18),
    teamId,
    shirt: nextShirt(state, teamId, position),
    level: leagueOf(state, teamId)?.level,
  })
  p.contractYears = 3
  p.salary = salaryFor(p.strength, p.age)
  return p
}

function retireOrLeaveText(p: Player): string {
  return `${playerName(p)} (${p.age}) beendet seine Karriere.`
}

/**
 * Startet die nächste Saison. Nur nach Saisonende und mit Verein,
 * sonst wird der Zustand unverändert zurückgegeben.
 */
export function startNewSeason(prev: GameState): GameState {
  if (!prev.seasonEnded || prev.gameOver) return prev
  const state = structuredClone(prev)
  const rng = createRng(state.rngState)
  const ids: IdSource = { next: (prefix) => `${prefix}${state.nextId++}` }
  const userId = state.userTeamId
  const userNews: { text: string; kind: NewsItem['kind'] }[] = []
  const lastSummary = state.history[state.history.length - 1]
  const sameClub = lastSummary?.teamId === userId
  const userMove = sameClub ? (state.transition?.userMove ?? null) : null
  // 0. Leihspieler kehren zu ihren Stammvereinen zurück (vor Entwicklung und Verträgen)
  const loans = endLoans(state)
  for (const text of loans.news) userNews.push({ text, kind: 'transfer' })

  // Europapokal-Starter aus der Abschlusstabelle der Bundesliga und dem DFB-Pokal
  const euroEntrants = germanEntrants(state)

  // 1. Platzierungsprämien und Ansehen nach den Abschlusstabellen; das Ansehen nähert sich der
  //    Stärke der Mannschaft, volle Ränge steigern es
  const crowd = sameClub ? homeCrowdStats(state) : null
  for (const l of senior(state)) {
    const table = leagueTable(state, l)
    const byRating = [...l.teamIds].sort((a, b) => teamRating(state, b) - teamRating(state, a))
    table.forEach((row, i) => {
      const team = teamById(state, row.teamId)
      const place = i + 1
      book(state, team.id, placementBonus(team, place, table.length), 'praemie', `Platzierungsprämie (Platz ${place})`, l.matchdays.length)
      const expected = byRating.indexOf(team.id) + 1
      const to = state.transition?.moves[team.id]
      const toLevel = to ? leagueById(state, to)?.level : undefined
      const moveBonus = to === undefined ? 0 : toLevel !== undefined && toLevel < l.level ? 2 : -2
      const drift = Math.round((teamRating(state, team.id) - team.reputation) * REP_DRIFT)
      team.reputation = clamp(team.reputation + clamp(Math.round((expected - place) / 3), -3, 3) + moveBonus + drift, 1, 99)
    })
  }
  if (crowd && crowd.games > 0 && crowd.occupancy >= FULL_HOUSE) {
    const own = teamById(state, userId)
    own.reputation = clamp(own.reputation + 1, 1, 99)
    userNews.push({ text: `Volle Ränge: Im Schnitt war das Stadion zu ${Math.round(crowd.occupancy * 100)} % ausgelastet – das Ansehen des Vereins steigt.`, kind: 'info' })
  }

  // 2. Transfergeschäfte, Vertragsgespräche und Ankündigungen der alten Saison sind erledigt
  state.offers = []
  state.negotiations = []
  state.contractTalks = []
  state.promises = []
  state.press = null
  // Die Sommerpause glättet die Stimmung
  settleMorale(state, 0.5)

  // 3. Auf- und Abstieg anwenden
  applyTransition(state, rng, ids)
  coachesNewSeason(state, rng)

  // 4. Vereine ohne Kader: Stärke schwankt und nähert sich dem Niveau der Klasse
  const withSquad = new Set(Object.values(state.players).map((p) => p.teamId))
  for (const team of state.teams) {
    if (team.youthOf || team.country || withSquad.has(team.id)) continue
    const league = leagueById(state, team.leagueId)
    const mean = league ? levelMean(league.level) : team.leagueId === POOL_EXTERN ? 54 : 46
    team.rating = clamp(Math.round(team.rating + rng.normal(0, 1.2) + (mean - team.rating) * 0.12), 5, 92)
    team.economy = budgetFor(team.rating)
    team.balance = roundMoney(team.economy * (0.3 + rng.random() * 0.5))
  }

  driftEuroRatings(state, rng)

  // 5. Karrieredaten, Entwicklungskurve und Vereinslegenden sichern, dann Entwicklung und Karriereende
  const favorite = sameClub ? fanFavorite(state) : null
  let favoriteLeft = false
  closeCareerSeason(state)
  closeGrowthSeason(state)
  updateLegends(state)
  updateGraduates(state)
  // Ruf der Akademie: Bilanz der alten Saison (Einsätze und Jugendtabellen stehen noch)
  if (sameClub && !state.gameOver) {
    const r = rateAcademy(state)
    state.repChange = { season: state.season.number + 1, ...r }
    if (r.delta !== 0) {
      const why = r.reasons.length > 0 ? ` (${r.reasons.join(', ')})` : ''
      userNews.push({ text: `Ruf der Akademie: ${r.delta > 0 ? '+' : ''}${r.delta}${why}.`, kind: 'info' })
    }
  }
  // Weiterverkäufe von Eigengewächsen in nicht simulierten Ligen
  for (const text of resellGraduates(state)) userNews.push({ text, kind: 'transfer' })
  // Größere Vereine werben Talente ohne Fördervertrag ab (vor der Entwicklung)
  if (sameClub && !state.gameOver) for (const text of poachYouth(state)) userNews.push({ text, kind: 'transfer' })
  // Vorabverträge: Wer unterschrieben hat, wechselt jetzt ablösefrei (die alte Saison zählt noch beim alten Verein)
  const pre = settlePreContracts(state)
  for (const text of pre.news) userNews.push({ text, kind: 'transfer' })
  if (favorite && pre.moved.has(favorite.id) && state.players[favorite.id]?.teamId !== userId) favoriteLeft = true
  const ownYouth = new Set(youthIdsOf(userId))
  const academy = academyLevel(state)
  // Spielzeit zählt: wer in der Jugend kaum spielte, stockt und geht vielleicht (eigener Zufall)
  const care = createRng(`akademie:${state.seed}:${state.season.number}`)
  const u23care = createRng(`u23-entwicklung:${state.seed}:${state.season.number}`)
  const benched = new Set(sameClub ? youthSquad(state).filter((p) => isBenched(state, p)).map((p) => p.id) : [])
  const athletics = hasDept(state, 'athletik')
  const keeperSchool = hasDept(state, 'torwart')
  const youthCoach = youthCoachGrowth(staffLevel(state, 'jugend'))
  const leaveChance = benchLeaveChance(hasDept(state, 'schule'))
  for (const p of Object.values(state.players)) {
    // Einsätze während einer Leihe zählen für die Entwicklung
    const loanApps = loans.practice.get(p.id)
    if (loanApps !== undefined) p.stats.apps = Math.max(p.stats.apps, loanApps)
    // ebenso Einsätze in der eigenen U23
    const practice = secondPractice(state, p)
    if (practice > 0) p.stats.apps = Math.max(p.stats.apps, practice)
    const before = p.strength
    developPlayer(p, rng)
    if (practice >= U23_REGULAR && p.age - 1 <= U23_AGE && p.strength < p.potential && u23care.chance(U23_PRACTICE_CHANCE)) {
      // Spielpraxis in der U23
      p.strength++
      p.marketValue = playerValue(p)
    }
    if (p.teamId === userId && !state.gameOver && p.strength > before) {
      state.stats.bestGrowth = Math.max(state.stats.bestGrowth ?? 0, p.strength - before)
      if (before < WORLD_CLASS && p.strength >= WORLD_CLASS) state.stats.worldClass = (state.stats.worldClass ?? 0) + 1
    }
    if (p.teamId !== null && ownYouth.has(p.teamId)) {
      // Talente der Jugendakademie entwickeln sich schneller
      let extra = academy > 0 ? academyGrowth(academy, rng) : 0
      if (athletics && care.chance(0.3)) extra++
      if (keeperSchool && p.position === 'TW') extra++
      if (youthCoach > 0 && care.chance(youthCoach)) extra++
      if (p.proTraining) extra++
      if (benched.has(p.id)) {
        // ohne Spielzeit stockt die Entwicklung
        extra = 0
        if (p.strength > before) p.strength--
        // ein Fördervertrag bindet ihn trotzdem an den Verein
        if (!p.youthDeal && care.chance(leaveChance)) {
          userNews.push({ text: `${playerName(p)} (${groupOfAge(p.age - 1)}) verlässt die Akademie – er kam kaum zum Einsatz.`, kind: 'info' })
          delete state.players[p.id]
          continue
        }
      }
      extra = Math.min(extra, Math.max(0, p.potential - p.strength))
      if (extra > 0) p.strength += extra
      p.marketValue = playerValue(p)
    }
    if (!pre.moved.has(p.id) && rng.chance(retirementChance(p.age, p.teamId !== null))) {
      const legend = !state.gameOver && (state.legends?.[userId] ?? []).some((l) => l.id === p.id && l.apps >= LEGEND_MIN_APPS)
      const back = ' Als Vereinslegende kann er in den Trainerstab zurückkehren.'
      if (p.teamId === userId) userNews.push({ text: retireOrLeaveText(p) + (legend ? back : ''), kind: 'info' })
      else if (legend) userNews.push({ text: `Euer früherer Spieler ${retireOrLeaveText(p)}${back}`, kind: 'info' })
      delete state.players[p.id]
    }
  }

  // Wer im Sommer bei WM oder EM war, startet müde
  tournamentFatigue(state, state.season.number)

  // 6. Verträge: 0 = lief mit dieser Saison aus
  const squadTeams = state.teams.filter((t) => withSquad.has(t.id) && !t.youthOf)
  for (const team of squadTeams) {
    const squad = clubPlayers(state, team.id)
    const median = [...squad].map((p) => p.strength).sort((a, b) => a - b)[Math.floor(squad.length / 2)] ?? 0
    for (const p of squad) {
      if (p.contractYears > 0) {
        p.contractYears--
        continue
      }
      const maxYears = MAX_CONTRACT_AGE - p.age
      const aiKeeps = team.id !== userId && maxYears > 0 && rng.chance(p.strength >= median || p.age <= 26 ? 0.8 : 0.45)
      if (aiKeeps) {
        // neuer Vertrag, der in der kommenden Saison noch nicht ausläuft
        p.contractYears = Math.min(maxYears, rng.int(1, 3))
        p.salary = salaryFor(p.strength, p.age)
        delete p.releaseClause
      } else {
        if (team.id === userId) userNews.push({ text: `Der Vertrag von ${playerName(p)} ist ausgelaufen – er verlässt den Verein.`, kind: 'transfer' })
        if (p.id === favorite?.id) favoriteLeft = true
        p.teamId = null
        p.shirt = 0
        p.contractYears = 0
        delete p.releaseClause
      }
    }
  }

  // 7. Nachwuchs: jeder KI-Verein mit Kader bekommt 1–2 Talente (soweit Platz ist);
  //    der eigene Verein holt seine Talente selbst aus der U19
  for (const team of squadTeams) {
    if (team.id === userId) continue
    const n = rng.int(1, 2)
    for (let i = 0; i < n; i++) {
      const squad = squadOf(state, team.id)
      if (squad.length >= MAX_SQUAD - (team.id === userId ? 0 : 2)) break
      const p = youthPlayer(state, team.id, neededPosition(squad, rng), rng, ids)
      state.players[p.id] = p
      if (team.id === userId) userNews.push({ text: `Aus der Jugend rückt ${playerName(p)} (${p.position}, ${p.age} J., Potenzial ${p.potential}) auf.`, kind: 'info' })
    }
  }

  // 8. Detailgrad: Vereine der (neuen) eigenen Liga bekommen Kader, alle anderen verlieren sie
  syncDetail(state, rng, ids)
  const teamIds = new Set(state.teams.map((t) => t.id))
  for (const p of Object.values(state.players)) if (p.teamId !== null && !teamIds.has(p.teamId)) delete state.players[p.id]

  // 9. Vereinslose: Pool begrenzen
  const free = Object.values(state.players).filter((p) => p.teamId === null)
  if (free.length > FREE_AGENT_MAX) {
    const drop = [...free].sort((a, b) => a.strength - b.strength).slice(0, free.length - FREE_AGENT_MAX)
    for (const p of drop) delete state.players[p.id]
  }

  const league = userLeague(state)
  const detailed = league.teamIds.map((id) => teamById(state, id))

  // 10. KI-Kader: auf Zielgröße auffüllen, Überzählige abgeben
  for (const team of detailed) {
    if (team.id === userId) continue
    let squad = squadOf(state, team.id)
    const target = rng.int(AI_SQUAD_TARGET - 2, AI_SQUAD_TARGET + 1)
    while (squad.length < target) {
      const pos = neededPosition(squad, rng)
      const level = teamRating(state, team.id)
      const pool = Object.values(state.players)
        .filter((p) => p.teamId === null && p.position === pos && p.strength <= level + 3)
        .sort((a, b) => b.strength - a.strength)
      const p = pool[0] ?? youthPlayer(state, team.id, pos, rng, ids)
      p.teamId = team.id
      p.shirt = nextShirt(state, team.id, pos)
      p.contractYears = Math.max(1, Math.min(MAX_CONTRACT_AGE - p.age, rng.int(1, 3)))
      p.salary = salaryFor(p.strength, p.age)
      state.players[p.id] = p
      squad = squadOf(state, team.id)
    }
    while (squad.length > MAX_SQUAD) {
      const keepers = squad.filter((p) => p.position === 'TW').length
      const out = [...squad]
        .filter((p) => p.position !== 'TW' || keepers > MIN_KEEPERS)
        .sort((a, b) => a.strength - b.strength || b.age - a.age)[0]
      out.teamId = null
      out.shirt = 0
      out.contractYears = 0
      squad = squadOf(state, team.id)
    }
  }

  // 11. Mindestgröße und zwei Torhüter sichern
  for (const team of detailed) {
    const isUser = team.id === userId
    let squad = squadOf(state, team.id)
    while (squad.filter((p) => p.position === 'TW').length < MIN_KEEPERS && squad.length < MAX_SQUAD) {
      const p = youthPlayer(state, team.id, 'TW', rng, ids)
      state.players[p.id] = p
      if (isUser) userNews.push({ text: `Nachwuchstorwart ${playerName(p)} rückt in den Kader auf.`, kind: 'info' })
      squad = squadOf(state, team.id)
    }
    while (squad.length < MIN_SQUAD) {
      const p = youthPlayer(state, team.id, neededPosition(squad, rng), rng, ids)
      state.players[p.id] = p
      if (isUser) userNews.push({ text: `Damit der Kader vollständig ist, rückt ${playerName(p)} (${p.position}) aus der Jugend auf.`, kind: 'info' })
      squad = squadOf(state, team.id)
    }
  }

  // 12. Budgets, Taktik und Aufstellungen
  for (const team of detailed) {
    const squad = squadOf(state, team.id)
    const total = payroll(state, team.id)
    if (team.id === userId) {
      const before = team.economy
      if (!sameClub) team.economy = roundMoney(Math.max(total * START_HEADROOM, budgetFor(team.rating)))
      else if (lastSummary) {
        // Nach dem Abstieg sinkt die Wirtschaftskraft; sonst heben Erfolg und Aufstieg sie
        const step = nextSeasonEconomy({ before, move: userMove, summary: lastSummary, level: league.level })
        team.economy = step.economy
        const why = describeRaises(step.parts, formatMoney) || (userMove === 'ab' ? 'nach dem Abstieg' : '')
        const diff = team.economy - before
        userNews.push({
          text: `Wirtschaftskraft für die neue Saison: ${formatMoney(team.economy)} (${diff === 0 ? 'unverändert' : `${diff > 0 ? '+' : '−'}${formatMoney(Math.abs(diff))}`})${why ? ` – ${why}` : ''}.`,
          kind: 'vorstand',
        })
      }
      team.lineup = repairLineup(team.lineup, team.tactics.formation, squad)
    } else {
      team.economy = roundMoney(total * 1.12)
      team.tactics = { ...team.tactics, formation: bestFormation(squad) }
      team.lineup = aiLineup(squad, team.tactics).lineup
    }
  }

  // 13. Neue Saison mit Spielplänen und Saisonziel
  const number = state.season.number + 1
  // U23: Abschluss vor dem Spielplan (eigener Zufall, die Runde wird neu angelegt)
  for (const text of closeSecondSeason(state)) userNews.push({ text, kind: 'info' })
  scheduleLeagues(state.leagues, rng, ids)
  state.season = { number, label: seasonLabel(number), played: 0, objective: { targetPlace: 1, label: '' } }
  state.season.objective = objectiveFor(state, userId)
  rememberCupWinners(state)
  createCups(state, rng)
  const euroNews = createEuro(state, euroEntrants, rng)
  state.etatWarning = 0
  delete state.etatGrace
  const youthNews = setupYouth(state, ids, (ls, r) => scheduleLeagues(ls, r, ids))
  youthNews.push(...newSecondSeason(state, ids))
  youthNews.push(...abroadNewSeason(state, ids))
  const scoutNews = renewYouthScout(state)
  const academyNews = payAcademyUpkeep(state)
  const dealNews = payYouthDeals(state)
  const subsidyNews = paySubsidy(state)
  const cupNews = createYouthCups(state)
  const facilityNews = payFacilityUpkeep(state)
  const buildNews = progressBuild(state, SUMMER_BUILD)
  openSponsorTalks(state, rng)
  const sideNews = renewSideDeals(state)
  state.potm = []
  resetSeasonStats(state.stats)
  state.seasonEnded = false
  state.transition = null
  state.jobOffers = []
  state.boardConfidence = sameClub ? clamp(Math.round(state.boardConfidence * 0.6 + 30), 0, 100) : 55
  // Fans: Saisonbilanz, ablösefreier Abgang des Publikumslieblings, Sommerpause
  if (sameClub && lastSummary) {
    if (favoriteLeft && favorite) shiftFans(state, FAVORITE_FREE, `Publikumsliebling ${playerName(favorite)} geht ablösefrei`)
    fansAfterSeason(state, lastSummary)
  }
  recordMood(state, 0)
  resetDevelopment(state)
  privateNewSeason(state)
  for (const id of Object.keys(state.scouting)) if (!state.players[id]) delete state.scouting[id]

  // 14. Altlasten kürzen: Buchungen der letzten zwei Saisons, letzte Meldungen
  state.ledger = state.ledger.filter((e) => e.season >= number - 1)
  state.news = state.news.slice(-30)
  const push = (text: string, kind: NewsItem['kind']) =>
    state.news.push({ id: `n${state.nextId++}`, season: number, matchday: 0, text, kind })
  push(`Die Saison ${state.season.label} beginnt – ${league.name}. Der Vorstand erwartet: ${state.season.objective.label}.`, 'vorstand')
  for (const n of userNews) push(n.text, n.kind)
  if (!state.gameOver) {
    // Kaderetat der neuen Saison aus den erwarteten Einnahmen
    const e = etatOf(state)
    push(`Kaderetat ${state.season.label}: ${formatMoney(e.etat)} – davon ${formatMoney(e.wageFrame)} für Gehälter und ${formatMoney(e.transferFrame)} für Ablösen.`, 'vorstand')
    // Nach Abstieg oder Vereinswechsel gibt der Vorstand eine Saison Schonfrist für die übernommenen Verträge
    const grace = userMove === 'ab' || !sameClub ? grantEtatGrace(state) : null
    if (grace) push(grace, 'vorstand')
    else if (e.payroll > e.wageFrame * (1 + ETAT_TOLERANCE)) {
      push(
        `Die Gehälter liegen ${formatMoney(e.payroll - e.wageFrame)} über dem Gehaltsrahmen – gib Spieler ab oder stelle den Regler auf mehr Gehalt, sonst wird der Vorstand unruhig.`,
        'vorstand',
      )
    }
  }
  const draw = cupDrawNews(state)
  if (draw) push(draw, 'info')
  for (const text of euroNews) push(text, 'info')
  for (const text of youthNews) push(text, 'info')
  if (scoutNews) push(scoutNews, 'vorstand')
  if (academyNews) push(academyNews, 'vorstand')
  if (dealNews) push(dealNews, 'vorstand')
  if (subsidyNews) push(subsidyNews, 'vorstand')
  for (const text of cupNews) push(text, 'info')
  if (facilityNews) push(facilityNews, 'vorstand')
  if (buildNews) push(buildNews, 'info')
  if (state.sponsorOffers.length > 0) push('Drei Unternehmen bieten einen Vertrag als Hauptsponsor an – wähle bis zum ersten Spieltag.', 'vorstand')
  for (const text of sideNews) push(text, 'vorstand')

  // Sommerfenster der KI-Vereine; der Ticker behält die letzte Saison
  trimTicker(state)
  aiMarket(state, rng)
  // Vereine ziehen Ausstiegsklauseln eigener Spieler; KI-Spieler bekommen ihre Klauseln
  for (const text of triggerClauses(state)) push(text, 'transfer')
  assignClauses(state)
  // Nach dem Sommermarkt bleibt ein Grundstock an Vereinslosen (eigener Zufall)
  const freeLeft = Object.values(state.players).filter((p) => p.teamId === null).length
  if (freeLeft < FREE_AGENT_MIN) {
    const extra = createRng(`vereinslos:${state.seed}:${number}`)
    for (const p of generateFreeAgents(extra, ids, FREE_AGENT_MIN - freeLeft, levelMean(league.level) - 4, league.level)) state.players[p.id] = p
  }

  // Saisonvorschau nach dem Sommerfenster
  state.preview = makePreview(state)
  push(previewNews(state, state.preview), 'info')

  checkScenario(state)
  unlockAchievements(state)
  state.rngState = rng.getState()
  generateIncomingOffers(state)
  return state
}

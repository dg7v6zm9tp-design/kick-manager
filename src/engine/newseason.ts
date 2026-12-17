// Saisonwechsel: Altern, Entwicklung, Karriereende, Verträge, Nachwuchs,
// Kaderauffüllung der KI, Budgets und neuer Spielplan.
import type { GameState, NewsItem, Player, Position } from '../types'
import { aiLineup, squadStrength } from './ai'
import { book, payroll } from './finance'
import { seasonLabel } from './game'
import { generateFreeAgents, generatePlayer, generateSchedule, type IdSource } from './generator'
import { bestFormation, repairLineup } from './lineup'
import { createRng, type Rng } from './rng'
import { computeTable, MATCHDAYS, objectiveFor, playerName, squadOf, teamById } from './season'
import { generateIncomingOffers, MAX_CONTRACT_AGE, MAX_SQUAD, MIN_SQUAD, nextShirt } from './transfers'
import { marketValue, roundMoney, salaryFor } from './value'

/** Ab diesem Alter denken Spieler ans Karriereende */
export const RETIRE_FROM = 34
/** Zielgröße der KI-Kader */
export const AI_SQUAD_TARGET = 22
/** Mindestens so viele Torhüter je Kader */
export const MIN_KEEPERS = 2
/** Größe des Pools vereinsloser Spieler */
export const FREE_AGENT_MIN = 20
export const FREE_AGENT_MAX = 40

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
  p.strength = clamp(p.strength + delta, 25, 96)
  p.potential = p.age >= 29 ? p.strength : Math.max(p.potential, p.strength)
  p.marketValue = marketValue(p.strength, p.age, p.potential)
  p.form = rng.int(4, 7)
  p.stats = { apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 }
  p.yellowCount = 0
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
  const squad = squadOf(state, teamId)
  const base = squadStrength(squad) || 60
  const p = generatePlayer(rng, ids, {
    position,
    strength: base - rng.int(13, 22),
    age: rng.int(17, 18),
    teamId,
    shirt: nextShirt(state, teamId, position),
  })
  p.contractYears = 3
  p.salary = salaryFor(p.strength, p.age)
  return p
}

function retireOrLeaveText(p: Player): string {
  return `${playerName(p)} (${p.age}) beendet seine Karriere.`
}

/**
 * Startet die nächste Saison. Nur nach Saisonende und ohne Entlassung,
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

  // 1. Platzierungsprämien und Ansehen nach der Abschlusstabelle
  const table = computeTable(state)
  const byReputation = [...state.teams].sort((a, b) => b.reputation - a.reputation).map((t) => t.id)
  table.forEach((row, i) => {
    const team = teamById(state, row.teamId)
    const place = i + 1
    book(state, team.id, roundMoney(250_000 + (10 - place) * 120_000), 'praemie', `Platzierungsprämie (Platz ${place})`, MATCHDAYS)
    const expected = byReputation.indexOf(team.id) + 1
    team.reputation = clamp(team.reputation + clamp(Math.round((expected - place) / 2), -3, 3), 30, 95)
  })

  // 2. Transfergeschäfte der alten Saison sind erledigt
  state.offers = []
  state.negotiations = []

  // 3. Entwicklung und Karriereende
  for (const p of Object.values(state.players)) {
    developPlayer(p, rng)
    if (rng.chance(retirementChance(p.age, p.teamId !== null))) {
      if (p.teamId === userId) userNews.push({ text: retireOrLeaveText(p), kind: 'info' })
      delete state.players[p.id]
    }
  }

  // 4. Verträge: 0 = lief mit dieser Saison aus
  for (const team of state.teams) {
    const squad = squadOf(state, team.id)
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
      } else {
        if (team.id === userId) userNews.push({ text: `Der Vertrag von ${playerName(p)} ist ausgelaufen – er verlässt den Verein.`, kind: 'transfer' })
        p.teamId = null
        p.shirt = 0
        p.contractYears = 0
      }
    }
  }

  // 5. Nachwuchs: jeder Verein bekommt 1–2 Talente (soweit Platz ist)
  for (const team of state.teams) {
    const n = rng.int(1, 2)
    for (let i = 0; i < n; i++) {
      const squad = squadOf(state, team.id)
      if (squad.length >= MAX_SQUAD - (team.id === userId ? 0 : 2)) break
      const p = youthPlayer(state, team.id, neededPosition(squad, rng), rng, ids)
      state.players[p.id] = p
      if (team.id === userId) userNews.push({ text: `Aus der Jugend rückt ${playerName(p)} (${p.position}, ${p.age} J., Potenzial ${p.potential}) auf.`, kind: 'info' })
    }
  }

  // 6. Vereinslose: Pool begrenzen und auffüllen
  let free = Object.values(state.players).filter((p) => p.teamId === null)
  if (free.length > FREE_AGENT_MAX) {
    const drop = [...free].sort((a, b) => a.strength - b.strength).slice(0, free.length - FREE_AGENT_MAX)
    for (const p of drop) delete state.players[p.id]
  }
  free = Object.values(state.players).filter((p) => p.teamId === null)
  if (free.length < FREE_AGENT_MIN) for (const p of generateFreeAgents(rng, ids, FREE_AGENT_MIN - free.length)) state.players[p.id] = p

  // 7. KI-Kader: auf Zielgröße auffüllen, Überzählige abgeben
  for (const team of state.teams) {
    if (team.id === userId) continue
    let squad = squadOf(state, team.id)
    const target = rng.int(AI_SQUAD_TARGET - 2, AI_SQUAD_TARGET + 1)
    while (squad.length < target) {
      const pos = neededPosition(squad, rng)
      const level = squadStrength(squad) || 60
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

  // 8. Eigener Kader: Mindestgröße und zwei Torhüter sichern
  for (const team of state.teams) {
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

  // 9. Budgets, Taktik und Aufstellungen
  for (const team of state.teams) {
    const squad = squadOf(state, team.id)
    const pay = payroll(state, team.id)
    if (team.id === userId) {
      const factor = lastSummary?.objectiveMet ? 1.06 : 0.98
      team.salaryBudget = roundMoney(Math.max(pay * 1.05, team.salaryBudget * factor))
      team.lineup = repairLineup(team.lineup, team.tactics.formation, squad)
    } else {
      team.salaryBudget = roundMoney(pay * 1.12)
      team.tactics = { ...team.tactics, formation: bestFormation(squad) }
      team.lineup = aiLineup(squad, team.tactics).lineup
    }
  }

  // 10. Neue Saison mit Spielplan und Saisonziel
  const number = state.season.number + 1
  state.season = {
    number,
    label: seasonLabel(number),
    matchdays: generateSchedule(
      state.teams.map((t) => t.id),
      rng,
      ids,
    ),
    played: 0,
    objective: { targetPlace: 5, label: '' },
  }
  state.season.objective = objectiveFor(state, userId)
  state.seasonEnded = false
  state.boardConfidence = clamp(Math.round(state.boardConfidence * 0.6 + 30), 0, 100)

  // 11. Altlasten kürzen: Buchungen der letzten zwei Saisons, letzte Meldungen
  state.ledger = state.ledger.filter((e) => e.season >= number - 1)
  state.news = state.news.slice(-30)
  const push = (text: string, kind: NewsItem['kind']) =>
    state.news.push({ id: `n${state.nextId++}`, season: number, matchday: 0, text, kind })
  push(`Die Saison ${state.season.label} beginnt. Der Vorstand erwartet: ${state.season.objective.label}.`, 'vorstand')
  for (const n of userNews) push(n.text, n.kind)

  state.rngState = rng.getState()
  generateIncomingOffers(state)
  return state
}

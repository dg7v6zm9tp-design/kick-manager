// Vorabverträge: Ab der Winterpause dürfen Spieler, deren Vertrag zum
// Saisonende ausläuft, schon für die neue Saison unterschreiben – ablösefrei.
// - Der eigene Verein bietet fremden Spielern einen Vorabvertrag an
//   (Verhandlung wie bei Verlängerungen, Handgeld bei Unterschrift).
// - KI-Vereine werben um eigene Spieler mit auslaufendem Vertrag: Sie melden
//   ihr Interesse an, wer bis zur Frist nicht verlängert, unterschreibt dort.
// Zum Saisonstart wechseln alle Spieler mit Vorabvertrag (settlePreContracts).
import type { GameState, Player, PreContract, PreContractInterest } from '../types'
import { planBlocker } from './etat'
import { book } from './finance'
import { MORALE_DEFAULT, moraleOf, NEW_SIGNING } from './morale'
import { leagueById, playerName, squadOf, teamById, userLeague, winterBreak } from './query'
import { createRng, hashSeed, type Rng } from './rng'
import { teamRating } from './world'
import {
  contractTalk,
  COUNTER_SHARE,
  lengthFactor,
  MAX_CONTRACT_OFFERS,
  MAX_SQUAD,
  newSalary,
  nextShirt,
  recordTransfer,
  signingFee,
  signingWish,
  signingYears,
  type TransferResult,
} from './transfers'
import { formatMoney, roundSalary, salaryFor } from './value'
import { signingRule } from './scenariorules'

/** Grundchance je Ligaspieltag, dass sich ein KI-Verein für einen eigenen Auslaufenden meldet */
export const PRE_INTEREST_CHANCE = 0.04
/** So viele Ligaspieltage bleiben, um zu verlängern */
export const PRE_DEADLINE = 3
/** Wer so viel stärker ist als die eigene Mannschaft, will zu einem größeren Verein */
export const PRE_STAR_GAP = 10

const fmt = formatMoney
const seasons = (n: number) => (n === 1 ? 'eine Saison' : `${n} Saisons`)

/** Vorabverträge sind ab der Winterpause bis zum Saisonstart möglich */
export function preContractPhase(state: GameState): boolean {
  if (state.gameOver) return false
  return state.seasonEnded || state.season.played >= winterBreak(state)
}

export function preContractOf(state: Pick<GameState, 'preContracts'>, playerId: string): PreContract | undefined {
  return state.preContracts?.find((c) => c.playerId === playerId)
}

export function preInterestOf(state: Pick<GameState, 'preInterest'>, playerId: string): PreContractInterest | undefined {
  return state.preInterest?.find((c) => c.playerId === playerId)
}

/** Zugänge des eigenen Vereins zur neuen Saison */
export function incomingPreContracts(state: Pick<GameState, 'preContracts' | 'userTeamId'>): PreContract[] {
  return (state.preContracts ?? []).filter((c) => c.toId === state.userTeamId)
}

/** Abgänge des eigenen Vereins zur neuen Saison */
export function outgoingPreContracts(state: Pick<GameState, 'preContracts' | 'userTeamId'>): PreContract[] {
  return (state.preContracts ?? []).filter((c) => c.fromId === state.userTeamId)
}

/** Kadergröße zu Beginn der neuen Saison: weiterlaufende Verträge, Leihrückkehrer und Zugänge */
export function nextSquadSize(state: GameState): number {
  const userId = state.userTeamId
  let n = 0
  for (const p of Object.values(state.players)) {
    if (p.contractYears <= 0) continue
    if ((p.teamId === userId && !p.loan) || p.loan?.fromId === userId) n++
  }
  return n + incomingPreContracts(state).length
}

/** Darf man diesem fremden Spieler einen Vorabvertrag anbieten? Grund oder null. */
export function preContractEligibility(state: GameState, p: Player): string | null {
  if (!p.teamId || p.teamId === state.userTeamId) return 'Nur Spieler anderer Vereine.'
  const team = state.teams.find((t) => t.id === p.teamId)
  if (!team || team.youthOf) return 'Jugendspieler sind nicht zu haben.'
  if (p.loan) return 'Leihspieler: Der Vertrag läuft bei seinem Stammverein.'
  if (p.contractYears > 0) return 'Ein Vorabvertrag geht nur, wenn der Vertrag zum Saisonende ausläuft.'
  const pc = preContractOf(state, p.id)
  if (pc) return pc.toId === state.userTeamId ? `${playerName(p)} hat bei dir schon unterschrieben.` : `${playerName(p)} hat bereits bei ${teamById(state, pc.toId).name} unterschrieben.`
  if (signingYears(p).length === 0 || p.age >= 36) return 'Er beendet nach der Saison seine Karriere.'
  return null
}

/** Attraktivität des eigenen Vereins für den Spieler: Faktor auf seine Forderung */
function appeal(state: GameState, p: Player): number {
  const own = teamById(state, state.userTeamId).reputation
  const theirs = p.teamId ? teamById(state, p.teamId).reputation : own
  return 1 + Math.max(-0.05, Math.min(0.15, (theirs - own) / 200))
}

/** Mindestgehalt für einen Vorabvertrag (wie ein neuer Vertrag, je nach Ansehen der Vereine) */
export function preContractDemand(state: GameState, p: Player, years: number): number {
  const mood = 1 + Math.max(-0.05, Math.min(0.1, (MORALE_DEFAULT - moraleOf(p)) / 300))
  return roundSalary(newSalary(p) * lengthFactor(years, signingWish(p)) * appeal(state, p) * mood)
}

/** Erste Forderung des Beraters: 5–13 % darüber (fest je Spieler und Saison) */
export function preContractAsk(state: GameState, p: Player, years: number): number {
  const spread = 0.05 + (hashSeed(`pre:${p.id}:${state.season.number}`) % 9) / 100
  return roundSalary(preContractDemand(state, p, years) * (1 + spread))
}

/** Handgeld bei Unterschrift */
export function preContractFee(p: Player): number {
  return signingFee(p)
}

/** Prüft ein Angebot für einen Vorabvertrag. Fehlermeldung oder null. */
export function preContractBlocker(state: GameState, p: Player, years: number, salary?: number): string | null {
  if (state.gameOver) return 'Du bist derzeit ohne Verein.'
  const rule = signingRule(state)
  if (rule) return rule
  const reason = preContractEligibility(state, p)
  if (reason) return reason
  if (!preContractPhase(state)) return `Vorabverträge sind ab der Winterpause möglich (nach dem ${winterBreak(state)}. Spieltag).`
  if (!signingYears(p).includes(years)) return 'Diese Vertragslaufzeit ist nicht möglich.'
  if (p.strength >= teamRating(state, state.userTeamId) + PRE_STAR_GAP) return `${playerName(p)} sieht seine Zukunft bei einem größeren Verein.`
  if (nextSquadSize(state) >= MAX_SQUAD) return `Dein Kader der neuen Saison wäre zu groß (höchstens ${MAX_SQUAD} Spieler).`
  if (contractTalk(state, p.id)?.closed) return `${playerName(p)} hat die Gespräche abgebrochen.`
  const fee = preContractFee(p)
  if (fee > teamById(state, state.userTeamId).balance) return 'Für das Handgeld reicht dein Kontostand nicht.'
  const pay = salary ?? preContractAsk(state, p, years)
  return planBlocker(state, { pay: fee, salaryNext: pay })
}

function signPre(state: GameState, p: Player, salary: number, years: number): string {
  const from = teamById(state, p.teamId!)
  const fee = preContractFee(p)
  book(state, state.userTeamId, -fee, 'handgeld', `Handgeld Vorabvertrag ${playerName(p)}`)
  ;(state.preContracts ??= []).push({
    playerId: p.id,
    name: playerName(p),
    position: p.position,
    fromId: from.id,
    toId: state.userTeamId,
    salary,
    years,
    season: state.season.number,
  })
  state.contractTalks = state.contractTalks.filter((t) => t.playerId !== p.id)
  const text = `${playerName(p)} unterschreibt einen Vorabvertrag: Er kommt zur neuen Saison ablösefrei von ${from.name} (${fmt(salary)} pro Saison, ${seasons(years)}).`
  state.news.push({ id: `n${state.nextId++}`, season: state.season.number, matchday: state.season.played, text, kind: 'transfer' })
  return `${text} Handgeld ${fmt(fee)}.`
}

/**
 * Vorabvertrag anbieten: angenommen ab seiner Mindestforderung, darunter
 * Gegenforderung (ab 92 %) oder Absage; nach drei Absagen ist Schluss.
 */
export function offerPreContract(prev: GameState, playerId: string, salary: number, years: number): TransferResult {
  const p0 = prev.players[playerId]
  if (!p0) return { state: prev, outcome: 'fehler', message: 'Spieler nicht gefunden.' }
  const blocker = preContractBlocker(prev, p0, years, salary)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const p = state.players[playerId]
  const demand = preContractDemand(state, p, years)
  if (salary >= demand) return { state, outcome: 'angenommen', message: signPre(state, p, salary, years) }
  let talk = contractTalk(state, playerId)
  if (!talk) {
    talk = { playerId, season: state.season.number, attempts: 0 }
    state.contractTalks.push(talk)
  }
  talk.attempts++
  const last = talk.attempts >= MAX_CONTRACT_OFFERS
  if (salary >= demand * COUNTER_SHARE) {
    talk.counter = { salary: demand, years }
    if (last) talk.closed = true
    return {
      state,
      outcome: 'gegenangebot',
      counter: demand,
      message: `${playerName(p)} fordert ${fmt(demand)} pro Saison bei ${seasons(years)}${last ? ' – sein letztes Wort' : ''}.`,
    }
  }
  delete talk.counter
  if (last) {
    talk.closed = true
    return { state, outcome: 'abgelehnt', message: `${playerName(p)} bricht die Gespräche ab.` }
  }
  return { state, outcome: 'abgelehnt', message: `${playerName(p)} lehnt ab – das Angebot ist ihm deutlich zu niedrig.` }
}

/** Gegenforderung für den Vorabvertrag annehmen */
export function acceptPreCounter(prev: GameState, playerId: string): TransferResult {
  const talk = contractTalk(prev, playerId)
  const p0 = prev.players[playerId]
  if (!talk?.counter || !p0) return { state: prev, outcome: 'fehler', message: 'Es liegt keine Forderung vor.' }
  const { salary, years } = talk.counter
  const open = { ...prev, contractTalks: prev.contractTalks.map((t) => (t.playerId === playerId ? { ...t, closed: false } : t)) }
  const blocker = preContractBlocker(open, p0, years, salary)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  return { state, outcome: 'angenommen', message: signPre(state, state.players[playerId], salary, years) }
}

/** KI-Verein, der einen eigenen Spieler ablösefrei holen möchte */
function suitor(state: GameState, p: Player, rng: Rng): string | null {
  const own = userLeague(state)
  const candidates = state.teams.filter((t) => {
    if (t.id === state.userTeamId || t.youthOf || t.reserve) return false
    const league = leagueById(state, t.leagueId)
    if (!league || league.kind !== 'liga' || Math.abs(league.level - own.level) > 2) return false
    return t.rating <= p.strength + 8 && t.rating >= p.strength - 12
  })
  if (candidates.length === 0) return null
  return rng.weighted(candidates, (t) => Math.max(1, t.reputation) ** 2).id
}

/**
 * Nach jedem Ligaspieltag ab der Winterpause (verändert state): Fristen
 * auswerten, neue Anfragen für eigene Auslaufende. Eigener Zufall, damit der
 * übrige Saisonverlauf unberührt bleibt.
 */
export function aiPreContracts(state: GameState): void {
  if (state.gameOver || state.seasonEnded || state.season.played < winterBreak(state)) return
  const userId = state.userTeamId
  const push = (text: string) =>
    state.news.push({ id: `n${state.nextId++}`, season: state.season.number, matchday: state.season.played, text, kind: 'transfer' })

  // Fristen: Wer nicht verlängert hat, unterschreibt beim Interessenten
  const open: PreContractInterest[] = []
  for (const it of state.preInterest ?? []) {
    const p = state.players[it.playerId]
    if (!p || p.teamId !== userId || p.loan || p.contractYears > 0 || preContractOf(state, p.id)) continue
    if (state.season.played < it.deadline) {
      open.push(it)
      continue
    }
    const team = state.teams.find((t) => t.id === it.teamId)
    if (!team) continue
    ;(state.preContracts ??= []).push({
      playerId: p.id,
      name: playerName(p),
      position: p.position,
      fromId: userId,
      toId: team.id,
      salary: it.salary,
      years: it.years,
      season: state.season.number,
    })
    state.contractTalks = state.contractTalks.filter((t) => t.playerId !== p.id)
    push(`${playerName(p)} hat bei ${team.name} einen Vorabvertrag unterschrieben – er wechselt im Sommer ablösefrei.`)
  }
  state.preInterest = open

  // Neue Anfragen
  const rounds = userLeague(state).matchdays.length
  const rng = createRng(hashSeed(`${state.seed}:${state.season.number}:${state.season.played}:pre`))
  const squad = squadOf(state, userId)
  const strengths = squad.map((p) => p.strength).sort((a, b) => a - b)
  const median = strengths[Math.floor(strengths.length / 2)] ?? 0
  for (const p of squad) {
    if (p.loan || p.contractYears > 0 || p.age >= 34 || preContractOf(state, p.id) || preInterestOf(state, p.id)) continue
    const chance = PRE_INTEREST_CHANCE * (p.strength >= median ? 1.5 : 0.4) * (p.age <= 29 ? 1.2 : 0.7) * (p.wantsOut ? 3 : 1)
    if (!rng.chance(chance)) continue
    const teamId = suitor(state, p, rng)
    if (!teamId) continue
    const years = Math.max(1, signingWish(p))
    const salary = roundSalary(Math.max(p.salary, salaryFor(p.strength, p.age)) * (1.1 + rng.random() * 0.15))
    const deadline = Math.min(rounds, state.season.played + (p.wantsOut ? 1 : PRE_DEADLINE))
    state.preInterest.push({ playerId: p.id, teamId, salary, years, deadline })
    push(
      `${teamById(state, teamId).name} will ${playerName(p)} ablösefrei holen und bietet einen Vorabvertrag (${fmt(salary)} pro Saison). ` +
        `Verlängere ${deadlineText(deadline, rounds)} – mindestens zu diesem Gehalt –, sonst unterschreibt er dort.`,
    )
  }
}

/** Frist als Text: am letzten Spieltag gilt sie bis zum Start der neuen Saison */
export function deadlineText(deadline: number, rounds: number): string {
  return deadline >= rounds ? 'bis zum Start der neuen Saison' : `bis zum ${deadline}. Spieltag`
}

/**
 * Zum Saisonstart (vor Karriereende und Verträgen): Spieler mit Vorabvertrag
 * wechseln. Offene Anfragen gelten als angenommen, wer bis jetzt nicht
 * verlängert hat, geht. Liefert Meldungen für den eigenen Verein und die IDs
 * der gewechselten Spieler. Die Laufzeit wird im Vertragsschritt um eins gekürzt.
 */
export function settlePreContracts(state: GameState): { news: string[]; moved: Set<string> } {
  const userId = state.userTeamId
  const news: string[] = []
  const moved = new Set<string>()
  // offene Anfragen: wer nicht verlängert hat, unterschreibt jetzt
  for (const it of state.preInterest ?? []) {
    const p = state.players[it.playerId]
    if (!p || p.teamId !== userId || p.loan || p.contractYears > 0 || preContractOf(state, p.id)) continue
    if (!state.teams.some((t) => t.id === it.teamId)) continue
    ;(state.preContracts ??= []).push({
      playerId: p.id,
      name: playerName(p),
      position: p.position,
      fromId: userId,
      toId: it.teamId,
      salary: it.salary,
      years: it.years,
      season: state.season.number,
    })
  }
  for (const c of state.preContracts ?? []) {
    const p = state.players[c.playerId]
    const to = state.teams.find((t) => t.id === c.toId)
    if (!p || !to || p.teamId !== c.fromId || p.contractYears > 0) continue
    const from = state.teams.find((t) => t.id === c.fromId)
    recordTransfer(state, p, c.fromId, c.toId, 0)
    p.teamId = c.toId
    delete p.u23
    p.salary = c.salary
    p.contractYears = c.years
    p.yellowCount = 0
    delete p.releaseClause
    delete p.wantsOut
    p.shirt = nextShirt(state, c.toId, p.position)
    if (c.toId === userId) {
      p.morale = NEW_SIGNING
      news.push(`${playerName(p)} kommt per Vorabvertrag ablösefrei von ${from?.name ?? 'seinem alten Verein'}.`)
    } else {
      delete p.morale
      if (c.fromId === userId) news.push(`${playerName(p)} wechselt per Vorabvertrag ablösefrei zu ${to.name}.`)
    }
    moved.add(p.id)
  }
  state.preContracts = []
  state.preInterest = []
  return { news, moved }
}

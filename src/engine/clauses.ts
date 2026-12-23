// Ausstiegsklauseln. Eigene Spieler unterschreiben mit Klausel für weniger
// Gehalt (Vertragsgespräch); dafür darf ein anderer Verein sie im offenen
// Fenster zum festen Preis holen – der Verein kann nicht ablehnen. Manche
// Spieler der KI-Vereine haben ebenfalls eine Klausel, die du ziehen kannst.
import type { GameState, Player } from '../types'
import { leagueById, playerName, squadOf, teamById, userLeague } from './query'
import { createRng, hashSeed, type Rng } from './rng'
import { isDetailed, MAX_SQUAD, MIN_SQUAD, movePlayer, newSalary, preSigned, signingYears, transferWindow, type TransferResult } from './transfers'
import { planBlocker } from './etat'
import { formatMoney, roundMoney } from './value'
import { teamRating } from './world'

/** Anteil der KI-Spieler mit Ausstiegsklausel (fest je Spieler) */
export const AI_CLAUSE_SHARE = 0.2
/** Klauseln der KI-Spieler: Marktwert mal 1,8 bis 3,0 */
export const AI_CLAUSE_MIN = 1.8
export const AI_CLAUSE_MAX = 3
/** Höchste Chance, dass eine Klausel in einem Fenster gezogen wird */
export const TRIGGER_MAX = 0.75

/** Hat der Spieler (laut Vertrag beim KI-Verein) eine Klausel? */
function aiHasClause(p: Pick<Player, 'id'>): boolean {
  return hashSeed(`klausel:${p.id}`) % 100 < AI_CLAUSE_SHARE * 100
}

/**
 * KI-Spieler der eigenen Liga bekommen ihre Klausel (verändert state).
 * Fest je Spieler, die Höhe richtet sich nach dem Marktwert beim Vertrag.
 */
export function assignClauses(state: GameState): void {
  const teams = new Set(userLeague(state).teamIds)
  teams.delete(state.userTeamId)
  for (const p of Object.values(state.players)) {
    if (!p.teamId || !teams.has(p.teamId) || p.loan || p.releaseClause !== undefined || !aiHasClause(p)) continue
    const factor = AI_CLAUSE_MIN + ((hashSeed(`klauselhöhe:${p.id}`) % 100) / 100) * (AI_CLAUSE_MAX - AI_CLAUSE_MIN)
    p.releaseClause = roundMoney(Math.max(1_000, p.marketValue * factor))
  }
}

// ---------------------------------------------------------------- Klausel ziehen

/** Warum du die Klausel nicht ziehen kannst (oder null); `years`: Laufzeit des neuen Vertrags */
export function clauseBlocker(state: GameState, p: Player, years?: number): string | null {
  if (p.releaseClause === undefined) return 'Der Spieler hat keine Ausstiegsklausel.'
  if (!p.teamId || p.teamId === state.userTeamId) return 'Nur bei Spielern anderer Vereine.'
  if (p.loan) return 'Leihspieler sind nicht zu verkaufen.'
  if (preSigned(state, p.id)) return 'Er hat bereits einen Vorabvertrag für die neue Saison unterschrieben.'
  if (!transferWindow(state).open) return 'Das Transferfenster ist geschlossen.'
  if (squadOf(state, state.userTeamId).length >= MAX_SQUAD) return `Dein Kader ist voll (max. ${MAX_SQUAD} Spieler).`
  const user = teamById(state, state.userTeamId)
  if (p.releaseClause > user.balance) return 'Dafür reicht dein Kontostand nicht.'
  if (years !== undefined && !signingYears(p).includes(years)) return 'Diese Vertragslaufzeit ist nicht möglich.'
  const salary = newSalary(p, years)
  return planBlocker(state, { pay: p.releaseClause, salaryNow: salary, salaryNext: salary })
  return null
}

/** Klausel ziehen: Der Spieler wechselt zum festen Preis, sein Verein kann nicht ablehnen */
export function payClause(prev: GameState, playerId: string, years?: number): TransferResult {
  const p0 = prev.players[playerId]
  if (!p0) return { state: prev, outcome: 'fehler', message: 'Spieler nicht gefunden.' }
  const blocker = clauseBlocker(prev, p0, years)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const p = state.players[playerId]
  const fee = p.releaseClause!
  const seller = teamById(state, p.teamId!)
  movePlayer(state, playerId, state.userTeamId, fee, years)
  const text = `${playerName(p)} wechselt per Ausstiegsklausel für ${formatMoney(fee)} von ${seller.name} zu dir.`
  state.news.push({ id: `n${state.nextId++}`, season: state.season.number, matchday: state.season.played, text, kind: 'transfer' })
  return { state, outcome: 'angenommen', message: `Klausel gezogen: ${playerName(p)} gehört jetzt zu deinem Kader.` }
}

// ---------------------------------------------------------------- Klauseln eigener Spieler

/**
 * Chance je Transferfenster, dass ein Verein die Klausel zieht: je näher
 * die Klausel am Marktwert, desto eher (3× fast nie, 2× 25 %, 1,5× 50 %).
 */
export function clauseRisk(p: Pick<Player, 'releaseClause' | 'marketValue'>): number {
  if (!p.releaseClause || p.marketValue <= 0) return 0
  const ratio = p.releaseClause / p.marketValue
  return Math.max(0, Math.min(TRIGGER_MAX, (2.5 - ratio) / 2))
}

/** Verein, der die Klausel bezahlen kann: gleiche oder höhere Klasse, passendes Niveau */
function clauseBuyer(state: GameState, p: Player, rng: Rng): string | null {
  const own = userLeague(state).level
  const fee = p.releaseClause ?? 0
  const candidates = state.teams.filter((t) => {
    if (t.id === state.userTeamId || t.youthOf || t.country || t.balance < fee) return false
    const league = leagueById(state, t.leagueId)
    if (!league || league.kind !== 'liga' || league.level > own || league.level < own - 2) return false
    if (isDetailed(state, t.id) && squadOf(state, t.id).length >= MAX_SQUAD) return false
    return teamRating(state, t.id) <= p.strength + 6
  })
  if (candidates.length === 0) return null
  return rng.weighted(candidates, (t) => Math.max(1, t.reputation) ** 2).id
}

/**
 * Zum Öffnen eines Transferfensters: Vereine ziehen Klauseln eigener Spieler
 * (verändert state). Eigener Zufall je Fenster. Gibt die Meldungen zurück.
 */
export function triggerClauses(state: GameState): string[] {
  if (state.gameOver) return []
  const rng = createRng(`${state.seed}:klausel:${state.season.number}:${state.season.played}`)
  const out: string[] = []
  const own = squadOf(state, state.userTeamId)
    .filter((p) => p.releaseClause !== undefined && !p.loan && !preSigned(state, p.id))
    .sort((a, b) => a.id.localeCompare(b.id))
  for (const p of own) {
    if (!rng.chance(clauseRisk(p))) continue
    if (squadOf(state, state.userTeamId).length <= MIN_SQUAD) break
    const buyerId = clauseBuyer(state, p, rng)
    if (!buyerId) continue
    const fee = p.releaseClause!
    const name = playerName(p)
    const buyer = teamById(state, buyerId)
    movePlayer(state, p.id, buyerId, fee)
    out.push(`${buyer.name} zieht die Ausstiegsklausel: ${name} wechselt für ${formatMoney(fee)}. Du kannst nichts dagegen tun.`)
  }
  return out
}

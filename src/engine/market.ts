// Transferticker: Gerüchte vor den Wechselfenstern, Wechsel zwischen den
// KI-Vereinen der eigenen Liga, Abgänge in höhere Klassen und Topwechsel aus
// den oberen Ligen (dort mit erfundenen Spielern ohne Datensatz).
import type { GameState, Player, Position, TransferRecord, TransferRumor } from '../types'
import { leagueById, newsItem, playerName, squadOf, teamById, userLeague, winterBreak } from './query'
import { playerIdentity } from './origin'
import type { Rng } from './rng'
import { MAX_SQUAD, MIN_SQUAD, isDetailed, movePlayer, preSigned, recordTransfer } from './transfers'
import { marketValue, roundMoney } from './value'
import { teamRating } from './world'

/** Gerüchte kommen so viele Spieltage vor einem Fenster */
export const RUMOR_LEAD = 2
/** Chance, dass ein Gerücht im Fenster wahr wird */
export const RUMOR_TRUE = 0.6

const POSITIONS: Position[] = ['TW', 'IV', 'AV', 'ZM', 'OM', 'FL', 'ST']

/** Stehen jetzt (nach diesem Spieltag) neue Gerüchte an? */
export function rumorsDue(state: GameState): boolean {
  const league = userLeague(state)
  const wb = winterBreak(state)
  return league.played === wb - RUMOR_LEAD || league.played === league.matchdays.length - RUMOR_LEAD
}

/** KI-Vereine der eigenen Liga */
function aiTeams(state: GameState): string[] {
  return userLeague(state).teamIds.filter((id) => id !== state.userTeamId && !teamById(state, id).youthOf)
}

/** Vereine aus höheren Klassen (ohne Spielerdaten), die zu einem Spieler passen */
function higherBuyers(state: GameState, p: Player): string[] {
  const own = userLeague(state)
  return state.teams
    .filter((t) => {
      if (t.youthOf || isDetailed(state, t.id)) return false
      const l = leagueById(state, t.leagueId)
      if (!l || l.kind !== 'liga' || l.level >= own.level || own.level - l.level > 2) return false
      return t.rating <= p.strength + 4 && t.rating >= p.strength - 8
    })
    .map((t) => t.id)
}

/** Ligen für Topwechsel: die zwei höchsten Klassen außer der eigenen */
function topTeams(state: GameState): string[] {
  const own = userLeague(state)
  const levels = [...new Set(state.leagues.filter((l) => l.kind === 'liga' && l.id !== own.id).map((l) => l.level))].sort((a, b) => a - b).slice(0, 2)
  return state.teams
    .filter((t) => {
      const l = leagueById(state, t.leagueId)
      return !!l && l.id !== own.id && l.kind === 'liga' && levels.includes(l.level) && !t.youthOf
    })
    .map((t) => t.id)
}

/** Herausragende Spieler eines Vereins (stärker als der Schnitt der Mannschaft) */
function standouts(state: GameState, teamId: string): Player[] {
  const rating = teamRating(state, teamId)
  return squadOf(state, teamId).filter((p) => p.strength >= rating + 2 && p.injuredMatches === 0 && !p.loan)
}

/** Erfundener Spieler eines Spitzenvereins (Namen wie in der Bundesliga) */
function inventedPlayer(rng: Rng, strength: number): Pick<Player, 'firstName' | 'lastName' | 'position' | 'age' | 'strength' | 'potential'> {
  const age = rng.int(20, 30)
  const who = playerIdentity(rng, 1)
  return {
    firstName: who.firstName,
    lastName: who.lastName,
    position: rng.pick(POSITIONS),
    age,
    strength,
    potential: strength + (age < 24 ? rng.int(2, 8) : 0),
  }
}

/**
 * Neue Gerüchte (verändert state): zwei bis drei über Spieler der eigenen Liga,
 * manchmal eines über einen eigenen Spieler und eines über einen Topwechsel.
 */
export function spreadRumors(state: GameState, rng: Rng): TransferRumor[] {
  const created: TransferRumor[] = []
  const add = (r: Omit<TransferRumor, 'id' | 'season' | 'matchday' | 'status'>) => {
    const rumor: TransferRumor = { id: `ru${state.nextId++}`, season: state.season.number, matchday: state.season.played, status: 'offen', ...r }
    state.rumors.push(rumor)
    created.push(rumor)
  }
  const taken = new Set(state.rumors.filter((r) => r.status === 'offen' && r.playerId).map((r) => r.playerId))
  const teams = aiTeams(state)

  // Spieler der eigenen Liga
  const n = rng.int(2, 3)
  for (let i = 0; i < n * 3 && created.length < n; i++) {
    const seller = rng.pick(teams)
    const pool = standouts(state, seller).filter((p) => !taken.has(p.id))
    if (pool.length === 0) continue
    const p = rng.pick(pool)
    const sellerRating = teamRating(state, seller)
    const inLeague = teams.filter((id) => id !== seller && teamRating(state, id) > sellerRating + 1)
    const higher = higherBuyers(state, p)
    const buyer = higher.length > 0 && (inLeague.length === 0 || rng.chance(0.5)) ? rng.pick(higher) : inLeague.length > 0 ? rng.pick(inLeague) : null
    if (!buyer) continue
    taken.add(p.id)
    add({ playerId: p.id, player: playerName(p), position: p.position, fromId: seller, toId: buyer })
  }

  // Eigener Spieler
  if (!state.gameOver && rng.chance(0.5)) {
    const own = squadOf(state, state.userTeamId)
      .filter((p) => !taken.has(p.id) && p.marketValue > 0)
      .sort((a, b) => b.strength - a.strength)
      .slice(0, 5)
    const p = own.length > 0 ? rng.pick(own) : undefined
    const buyers = p ? [...higherBuyers(state, p), ...aiTeams(state).filter((id) => teamRating(state, id) >= p.strength - 4)] : []
    if (p && buyers.length > 0) {
      const buyer = rng.pick(buyers)
      add({ playerId: p.id, player: playerName(p), position: p.position, fromId: state.userTeamId, toId: buyer })
      state.news.push(newsItem(state, `Gerücht: ${teamById(state, buyer).name} soll ${playerName(p)} beobachten.`, 'transfer'))
    }
  }

  // Topwechsel
  const top = topTeams(state)
  if (top.length >= 2 && rng.chance(0.6)) {
    const seller = rng.pick(top)
    const buyer = rng.pick(top.filter((id) => id !== seller))
    const p = inventedPlayer(rng, teamById(state, seller).rating + rng.int(2, 7))
    add({ player: playerName(p), position: p.position, fromId: seller, toId: buyer })
  }
  return created
}

/** Ablöse zwischen zwei KI-Vereinen */
function fee(p: Pick<Player, 'marketValue'>, rng: Rng): number {
  return roundMoney(p.marketValue * (1 + rng.random() * 0.3))
}

/** Versucht einen Wechsel zwischen KI-Vereinen bzw. in eine höhere Klasse */
function tryDeal(state: GameState, p: Player, buyerId: string, rng: Rng): boolean {
  const sellerId = p.teamId
  if (!sellerId || sellerId === state.userTeamId || buyerId === state.userTeamId || buyerId === sellerId || p.loan || preSigned(state, p.id)) return false
  const seller = squadOf(state, sellerId)
  if (seller.length <= MIN_SQUAD + 1) return false
  if (p.position === 'TW' && seller.filter((x) => x.position === 'TW').length <= 2) return false
  const buyer = teamById(state, buyerId)
  if (isDetailed(state, buyerId) && squadOf(state, buyerId).length >= MAX_SQUAD) return false
  const amount = fee(p, rng)
  if (buyer.balance < amount) return false
  movePlayer(state, p.id, buyerId, amount)
  return true
}

/** Topwechsel mit erfundenem Spieler (nur im Ticker, ohne Buchungen) */
function flavorDeal(state: GameState, rng: Rng, sellerId: string, buyerId: string, name?: string, position?: Position): TransferRecord {
  const seller = teamById(state, sellerId)
  const p = inventedPlayer(rng, Math.min(92, seller.rating + rng.int(2, 7)))
  if (name) {
    const [first, ...rest] = name.split(' ')
    p.firstName = first
    p.lastName = rest.join(' ')
  }
  if (position) p.position = position
  const amount = roundMoney(marketValue(p.strength, p.age, p.potential) * (1.1 + rng.random() * 0.5))
  return recordTransfer(state, p, sellerId, buyerId, amount, true)
}

/**
 * Das Transferfenster der KI (verändert state): Gerüchte werden wahr oder
 * platzen, dazu weitere Wechsel in der Liga, Abgänge nach oben und Topwechsel.
 * Gerüchte über eigene Spieler bleiben offen – sie führen zu Angeboten.
 */
export function aiMarket(state: GameState, rng: Rng): TransferRecord[] {
  const before = state.transferLog.length
  for (const r of state.rumors) {
    if (r.status !== 'offen' || r.fromId === state.userTeamId) continue
    if (!rng.chance(RUMOR_TRUE)) {
      r.status = 'geplatzt'
      continue
    }
    if (!r.playerId) {
      flavorDeal(state, rng, r.fromId, r.toId, r.player, r.position)
      r.status = 'wahr'
      continue
    }
    const p = state.players[r.playerId]
    r.status = p && p.teamId === r.fromId && tryDeal(state, p, r.toId, rng) ? 'wahr' : 'geplatzt'
  }

  const teams = aiTeams(state)
  // Wechsel innerhalb der Liga: stärkere Vereine holen Leistungsträger schwächerer
  const inLeague = rng.int(1, 3)
  for (let i = 0, done = 0; i < inLeague * 4 && done < inLeague; i++) {
    const buyer = rng.weighted(teams, (id) => Math.max(1, teamById(state, id).balance) ** 0.5)
    const rating = teamRating(state, buyer)
    const sellers = teams.filter((id) => id !== buyer && teamRating(state, id) < rating)
    if (sellers.length === 0) continue
    const pool = standouts(state, rng.pick(sellers)).filter((p) => p.strength >= rating - 2)
    if (pool.length > 0 && tryDeal(state, rng.pick(pool), buyer, rng)) done++
  }

  // Abgänge in höhere Klassen
  const up = rng.int(0, 2)
  for (let i = 0, done = 0; i < up * 4 && done < up; i++) {
    const pool = standouts(state, rng.pick(teams))
    if (pool.length === 0) continue
    const p = rng.pick(pool)
    const buyers = higherBuyers(state, p)
    if (buyers.length > 0 && tryDeal(state, p, rng.pick(buyers), rng)) done++
  }

  // Topwechsel in den oberen Ligen
  const top = topTeams(state)
  if (top.length >= 2) {
    const n = rng.int(2, 4)
    for (let i = 0; i < n; i++) {
      const seller = rng.pick(top)
      flavorDeal(state, rng, seller, rng.pick(top.filter((id) => id !== seller)))
    }
  }
  return state.transferLog.slice(before)
}

/** Gerüchte, die das Fenster nicht überstanden haben, platzen */
export function closeRumors(state: GameState): void {
  for (const r of state.rumors) if (r.status === 'offen') r.status = 'geplatzt'
}

/** Offenes Gerücht über einen eigenen Spieler */
export function ownRumor(state: Pick<GameState, 'rumors' | 'userTeamId'>, playerId: string): TransferRumor | undefined {
  return state.rumors.find((r) => r.status === 'offen' && r.playerId === playerId && r.fromId === state.userTeamId)
}

/** Ticker kürzen: laufende und letzte Saison */
export function trimTicker(state: GameState): void {
  const keep = state.season.number - 1
  state.transferLog = state.transferLog.filter((t) => t.season >= keep)
  state.rumors = state.rumors.filter((r) => r.season >= keep)
}

/** Ein Eintrag betrifft die eigene Liga (oder den eigenen Verein) */
export function inOwnLeague(state: GameState, t: Pick<TransferRecord, 'fromId' | 'toId'>): boolean {
  const ids = new Set(userLeague(state).teamIds)
  return (t.fromId !== null && ids.has(t.fromId)) || ids.has(t.toId)
}

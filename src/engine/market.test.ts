import { describe, expect, it } from 'vitest'
import { aiMarket, closeRumors, inOwnLeague, ownRumor, rumorsDue, spreadRumors, trimTicker } from './market'
import { startNewSeason } from './newseason'
import { createRng } from './rng'
import { squadOf, teamById, userLeague, winterBreak } from './season'
import { finishSeason, makeCareer, playRound } from './testkit'
import { generateIncomingOffers, MAX_SQUAD, MIN_SQUAD, movePlayer } from './transfers'
import type { GameState } from '../types'

function rich(g: GameState): GameState {
  for (const t of g.teams) t.balance = Math.max(t.balance, 500_000_000)
  return g
}

describe('Transferticker', () => {
  it('jeder Vereinswechsel landet im Ticker', () => {
    const g = makeCareer(1)
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    const p = squadOf(g, other)[0]
    movePlayer(g, p.id, g.userTeamId, 12_000)
    const rec = g.transferLog.at(-1)!
    expect(rec.player).toBe(`${p.firstName} ${p.lastName}`)
    expect(rec.fromId).toBe(other)
    expect(rec.toId).toBe(g.userTeamId)
    expect(rec.fee).toBe(12_000)
    expect(inOwnLeague(g, rec)).toBe(true)
  })

  it('Gerüchte zwei Spieltage vor den Fenstern', () => {
    const g = makeCareer(2)
    const league = userLeague(g)
    league.played = winterBreak(g) - 2
    expect(rumorsDue(g)).toBe(true)
    league.played = league.matchdays.length - 2
    expect(rumorsDue(g)).toBe(true)
    league.played = 3
    expect(rumorsDue(g)).toBe(false)
  })

  it('Gerüchte nennen echte Vereine und Spieler der Liga', () => {
    const g = rich(makeCareer(3))
    const rumors = spreadRumors(g, createRng(5))
    expect(rumors.length).toBeGreaterThanOrEqual(2)
    for (const r of rumors) {
      expect(teamById(g, r.fromId)).toBeDefined()
      expect(teamById(g, r.toId)).toBeDefined()
      expect(r.fromId).not.toBe(r.toId)
      if (r.playerId) expect(g.players[r.playerId].teamId).toBe(r.fromId)
    }
  })

  it('KI-Fenster: Gerüchte werden wahr oder platzen, Kader bleiben im Rahmen', () => {
    const g = rich(makeCareer(4))
    for (let seed = 0; seed < 3; seed++) spreadRumors(g, createRng(seed))
    const balances = Object.fromEntries(g.teams.map((t) => [t.id, t.balance]))
    const deals = aiMarket(g, createRng(9))
    expect(deals.length).toBeGreaterThan(0)
    for (const r of g.rumors) if (r.fromId !== g.userTeamId) expect(r.status).not.toBe('offen')
    for (const id of userLeague(g).teamIds) {
      const n = squadOf(g, id).length
      expect(n).toBeGreaterThanOrEqual(MIN_SQUAD)
      expect(n).toBeLessThanOrEqual(MAX_SQUAD)
    }
    expect(deals.every((d) => d.toId !== g.userTeamId && d.fromId !== g.userTeamId)).toBe(true)
    const real = deals.filter((d) => !d.flavor && d.fee > 0)
    // Käufer zahlen die Ablöse (Verkäufe im selben Fenster bringen Geld zurück)
    const sold = (id: string) => real.filter((d) => d.fromId === id).reduce((s, d) => s + d.fee, 0)
    for (const d of real) expect(teamById(g, d.toId).balance).toBeLessThan(balances[d.toId] + sold(d.toId) + 1)
    // Topwechsel: erfundene Spieler ohne Datensatz und ohne Buchungen
    const flavor = deals.filter((d) => d.flavor)
    expect(flavor.length).toBeGreaterThan(0)
    for (const d of flavor) expect(inOwnLeague(g, d)).toBe(false)
  })

  it('Gerücht über eigenen Spieler führt zum Angebot des genannten Vereins', () => {
    const g = rich(makeCareer(5))
    const p = squadOf(g, g.userTeamId).sort((a, b) => b.strength - a.strength)[0]
    const buyer = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    g.rumors.push({ id: 'r1', season: g.season.number, matchday: 0, playerId: p.id, player: 'x', position: p.position, fromId: g.userTeamId, toId: buyer, status: 'offen' })
    expect(ownRumor(g, p.id)).toBeDefined()
    let hit = false
    for (let seed = 0; seed < 10 && !hit; seed++) {
      const s = structuredClone(g)
      generateIncomingOffers(s, 3, createRng(seed))
      hit = s.offers.some((o) => o.playerId === p.id && o.fromTeamId === buyer)
      if (hit) expect(s.rumors[s.rumors.length - 1].status).toBe('wahr')
    }
    expect(hit).toBe(true)
    closeRumors(g)
    expect(g.rumors.every((r) => r.status !== 'offen')).toBe(true)
  })

  it('läuft über die Saison mit Winter- und Sommerfenster und kürzt alte Einträge', () => {
    let g = makeCareer(6)
    const wb = winterBreak(g)
    while (userLeague(g).played <= wb) g = playRound(g)
    const winter = g.transferLog.filter((t) => t.matchday === wb)
    expect(winter.length).toBeGreaterThan(0)
    expect(g.rumors.length).toBeGreaterThan(0)
    g = finishSeason(g)
    g = startNewSeason(g)
    const summer = g.transferLog.filter((t) => t.season === g.season.number && t.matchday === 0)
    expect(summer.length).toBeGreaterThan(0)
    g.season.number += 2
    trimTicker(g)
    expect(g.transferLog).toHaveLength(0)
  })
})

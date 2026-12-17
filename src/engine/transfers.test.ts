import { describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import { book, payroll, seasonFinances } from './finance'
import { seasonRounds, winterBreak } from './query'
import { playMatchday, squadOf, teamById } from './season'
import { makeCareer } from './testkit'
import {
  acceptCounter,
  askingPrice,
  generateIncomingOffers,
  makeBid,
  MAX_SQUAD,
  MIN_SQUAD,
  requestOffer,
  respondToOffer,
  signFreeAgent,
  talksBroken,
  transferWindow,
} from './transfers'

function newGame(seed = 1): GameState {
  // reicher Verein, damit Käufe möglich sind
  const g = makeCareer(seed)
  const user = teamById(g, g.userTeamId)
  user.balance = 50_000_000
  user.salaryBudget = 40_000_000
  return g
}

/** Ein Ersatzspieler eines KI-Vereins mit Forderung */
function target(g: GameState) {
  for (const t of g.teams) {
    if (t.id === g.userTeamId) continue
    const p = squadOf(g, t.id).find((x) => !t.lineup.includes(x.id) && x.marketValue >= 2_000)
    if (p) return { p, asking: askingPrice(g, p)! }
  }
  throw new Error('kein Spieler')
}

describe('Finanzen', () => {
  it('Kontostand kann nicht ins Minus laufen', () => {
    const g = newGame(2)
    const user = teamById(g, g.userTeamId)
    user.balance = 100_000
    const applied = book(g, user.id, -5_000_000, 'gehalt', 'Test')
    expect(applied).toBe(-100_000)
    expect(user.balance).toBe(0)
  })

  it('über eine ganze Saison bleiben alle Konten im Plus', () => {
    let g = newGame(3)
    for (const t of g.teams) t.balance = 0
    for (let md = 0; md < seasonRounds(g); md++) {
      g = playMatchday(g)
      for (const t of g.teams) expect(t.balance).toBeGreaterThanOrEqual(0)
    }
  })

  it('bucht Zuschauer, Sponsoring, Prämien und Gehälter', () => {
    let g = newGame(4)
    for (let i = 0; i < 4; i++) g = playMatchday(g)
    const sum = seasonFinances(g)
    const kinds = [...sum.income, ...sum.expenses].map((e) => e.kind)
    expect(kinds).toContain('zuschauer')
    expect(kinds).toContain('sponsor')
    expect(kinds).toContain('gehalt')
    expect(sum.totalIncome).toBeGreaterThan(0)
    expect(sum.totalExpenses).toBeLessThan(0)
  })

  it('Profiligen bekommen Fernsehgeld, Beträge skalieren mit der Klasse', () => {
    let pro = makeCareer(4, 3)
    pro = playMatchday(playMatchday(pro))
    const proSum = seasonFinances(pro)
    expect(proSum.income.map((e) => e.kind)).toContain('tv')
    let amateur = makeCareer(4, 10)
    amateur = playMatchday(playMatchday(amateur))
    expect(seasonFinances(amateur).totalIncome * 20).toBeLessThan(proSum.totalIncome)
  })

  it('Einnahmen und Gehälter halten sich über eine Saison ungefähr die Waage', () => {
    let g = makeCareer(21, 8, 6)
    while (!g.seasonEnded) {
      g = structuredClone(g)
      g.boardConfidence = 60
      g = playMatchday(g)
    }
    const sum = seasonFinances(g)
    const budget = teamById(g, g.userTeamId).salaryBudget
    expect(sum.totalIncome + sum.totalExpenses).toBeGreaterThan(-0.3 * budget)
    expect(sum.totalIncome + sum.totalExpenses).toBeLessThan(0.5 * budget)
  }, 20_000)
})

describe('Transferfenster', () => {
  it('ist vor dem Saisonstart und in der Winterpause offen', () => {
    let g = newGame(5)
    expect(transferWindow(g).open).toBe(true)
    g = playMatchday(g)
    expect(transferWindow(g).open).toBe(false)
    while (g.season.played < winterBreak(g)) g = playMatchday(g)
    expect(transferWindow(g).open).toBe(true)
    g = playMatchday(g)
    expect(transferWindow(g).open).toBe(false)
  })

  it('blockiert Gebote bei geschlossenem Fenster', () => {
    const g = playMatchday(newGame(6))
    const { p, asking } = target(g)
    const r = makeBid(g, p.id, asking * 2)
    expect(r.outcome).toBe('fehler')
    expect(r.state).toBe(g)
  })
})

describe('Kaufen', () => {
  it('Gebot über der Forderung wird angenommen', () => {
    const g = newGame(7)
    const { p, asking } = target(g)
    const before = teamById(g, g.userTeamId).balance
    const sellerBefore = teamById(g, p.teamId!).balance
    const r = makeBid(g, p.id, asking)
    expect(r.outcome).toBe('angenommen')
    expect(r.state.players[p.id].teamId).toBe(g.userTeamId)
    expect(teamById(r.state, g.userTeamId).balance).toBe(before - asking)
    expect(teamById(r.state, p.teamId!).balance).toBe(sellerBefore + asking)
    expect(r.state.ledger.some((e) => e.kind === 'ablöse-aus')).toBe(true)
  })

  it('knappes Gebot führt zum Gegenangebot, das angenommen werden kann', () => {
    const g = newGame(8)
    const { p, asking } = target(g)
    const r = makeBid(g, p.id, Math.round(asking * 0.85))
    expect(r.outcome).toBe('gegenangebot')
    expect(r.counter).toBe(asking)
    const r2 = acceptCounter(r.state, p.id)
    expect(r2.outcome).toBe('angenommen')
    expect(r2.state.players[p.id].teamId).toBe(g.userTeamId)
  })

  it('zu niedrige Gebote werden abgelehnt, nach drei Versuchen ist Schluss', () => {
    let g = newGame(9)
    const { p, asking } = target(g)
    for (let i = 0; i < 3; i++) {
      const r = makeBid(g, p.id, Math.round(asking * 0.3))
      expect(r.outcome).toBe('abgelehnt')
      g = r.state
    }
    expect(talksBroken(g, p.id)).toBe(true)
    expect(makeBid(g, p.id, asking * 2).state.players[p.id].teamId).not.toBe(g.userTeamId)
  })

  it('ohne genug Geld kein Kauf', () => {
    const g = newGame(10)
    teamById(g, g.userTeamId).balance = 1000
    const { p, asking } = target(g)
    expect(makeBid(g, p.id, asking).outcome).toBe('fehler')
  })

  it('Kadergrenze von 25 Spielern wird eingehalten', () => {
    let g = newGame(11)
    const free = Object.values(g.players).filter((p) => p.teamId === null)
    let signed = 0
    for (const p of free) {
      const r = signFreeAgent(g, p.id)
      if (r.outcome === 'angenommen') {
        g = r.state
        signed++
      }
    }
    expect(squadOf(g, g.userTeamId).length).toBe(MAX_SQUAD)
    expect(signed).toBe(MAX_SQUAD - 22)
    const { p, asking } = target(g)
    expect(makeBid(g, p.id, asking).outcome).toBe('fehler')
  })

  it('Vereinslose kosten nur Handgeld', () => {
    const g = newGame(12)
    const p = Object.values(g.players).find((x) => x.teamId === null)!
    const before = teamById(g, g.userTeamId).balance
    const r = signFreeAgent(g, p.id)
    expect(r.outcome).toBe('angenommen')
    expect(teamById(r.state, g.userTeamId).balance).toBeLessThan(before)
    expect(r.state.players[p.id].contractYears).toBe(3)
    expect(payroll(r.state, g.userTeamId)).toBeGreaterThan(payroll(g, g.userTeamId))
  })
})

describe('Verkaufen', () => {
  it('KI-Vereine machen Angebote, die angenommen werden können', () => {
    const g = structuredClone(newGame(13))
    for (const t of g.teams) t.balance = Math.max(t.balance, 30_000_000)
    const offers = generateIncomingOffers(g, 2)
    expect(offers.length).toBeGreaterThan(0)
    const o = offers[0]
    const before = teamById(g, g.userTeamId).balance
    const r = respondToOffer(g, o.id, true)
    expect(r.outcome).toBe('angenommen')
    // Käufer aus anderen Ligen: der Spieler verschwindet aus dem Spielstand
    expect(r.state.players[o.playerId]?.teamId ?? o.fromTeamId).toBe(o.fromTeamId)
    expect(squadOf(r.state, g.userTeamId).some((p) => p.id === o.playerId)).toBe(false)
    expect(teamById(r.state, g.userTeamId).balance).toBe(before + o.amount)
    expect(teamById(r.state, g.userTeamId).lineup).not.toContain(o.playerId)
  })

  it('Mindestkader von 18 Spielern wird eingehalten', () => {
    let g = structuredClone(newGame(14))
    for (const t of g.teams) t.balance = 100_000_000
    let sold = 0
    for (const p of squadOf(g, g.userTeamId)) {
      const req = requestOffer(g, p.id)
      g = req.state
      const offer = g.offers.find((o) => o.playerId === p.id && o.status === 'offen')
      if (!offer) continue
      const r = respondToOffer(g, offer.id, true)
      if (r.outcome === 'angenommen') sold++
      g = r.state
    }
    expect(squadOf(g, g.userTeamId).length).toBe(MIN_SQUAD)
    expect(sold).toBe(22 - MIN_SQUAD)
  })

  it('offene Angebote verfallen, wenn das Fenster schließt', () => {
    const g = structuredClone(newGame(15))
    for (const t of g.teams) t.balance = 30_000_000
    generateIncomingOffers(g, 2)
    const next = playMatchday(g)
    expect(next.offers.every((o) => o.status !== 'offen')).toBe(true)
  })
})

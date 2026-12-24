import { describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import {
  boardOffer,
  clubMarketSalary,
  contractOf,
  demandIndex,
  extendIfExpiring,
  floorPay,
  leverage,
  marketSalary,
  MAX_TALKS,
  negotiateContract,
  negotiationBlocker,
  payCoachBonuses,
  paySeverance,
  roundPay,
  startContract,
  talksLeft,
} from './coachcontract'
import { acceptJob } from './jobs'
import { privateOf, START_CASH } from './privatelife'
import { userLeague } from './query'
import { finishSeason, makeCareer, playRound } from './testkit'

const confident = (g: GameState, c = 50): GameState => ({ ...structuredClone(g), boardConfidence: c })

describe('Trainergehalt', () => {
  it('steigt mit der Spielklasse und dem Ruf', () => {
    expect(marketSalary(1, 50)).toBeGreaterThan(marketSalary(2, 50))
    expect(marketSalary(3, 50)).toBeGreaterThan(marketSalary(8, 50))
    expect(marketSalary(5, 80)).toBeGreaterThan(marketSalary(5, 20))
    // Ruf 0: 60 % des Grundgehalts, Ruf 100: 150 %
    expect(marketSalary(1, 0)).toBe(roundPay(2_400_000 * 0.6))
    expect(marketSalary(1, 100)).toBe(roundPay(2_400_000 * 1.5))
    // jenseits der Tabelle: unterste Stufe
    expect(marketSalary(14, 0)).toBe(marketSalary(11, 0))
  })

  it('rundet kleine Beträge auf 100 €, abrunden bleibt in den Stufen', () => {
    expect(roundPay(3_649)).toBe(3_600)
    expect(roundPay(-5)).toBe(0)
    expect(floorPay(3_699)).toBe(3_600)
    expect(floorPay(54_900)).toBe(54_000)
    expect(roundPay(floorPay(1_234_567))).toBe(floorPay(1_234_567))
  })
})

describe('Trainervertrag', () => {
  it('ein neues Spiel beginnt mit dem Standardangebot des Vorstands', () => {
    const g = makeCareer(1, 8)
    const c = g.coachContract!
    const offer = boardOffer(g)
    expect(c.teamId).toBe(g.userTeamId)
    expect(c.salary).toBe(offer.salary)
    expect(c.until).toBe(g.season.number + offer.years - 1)
    expect(c.bonuses.promotion).toBeGreaterThan(c.bonuses.objective)
    expect(g.news.some((n) => n.text.startsWith('Dein Vertrag:'))).toBe(true)
  })

  it('ältere Spielstände bekommen ein Standardangebot bis zur nächsten Saison', () => {
    const g = makeCareer(1, 8)
    delete g.coachContract
    const c = contractOf(g)
    expect(c.salary).toBe(clubMarketSalary(g))
    expect(c.until).toBe(g.season.number + 1)
  })

  it('das Gehalt fließt nach jedem Spieltag anteilig aufs Privatkonto', () => {
    const g = makeCareer(1, 8)
    const salary = g.coachContract!.salary
    const after = playRound(g)
    const rounds = userLeague(g).matchdays.length
    expect(privateOf(after).cash).toBeCloseTo(START_CASH + salary / rounds, 1)
    expect(privateOf(after).seasonSums?.gehalt).toBeCloseTo(salary / rounds, 1)
  })
})

describe('Verhandeln', () => {
  it('das Standardangebot wird angenommen', () => {
    const g = confident(makeCareer(1, 8))
    const r = negotiateContract(g, boardOffer(g))
    expect(r.outcome).toBe('angenommen')
    expect(r.state.coachContract!.salary).toBe(boardOffer(g).salary)
    expect(r.state.stats.coachDeals).toBe(1)
  })

  it('Verhandlungsmacht wächst mit dem Vertrauen des Vorstands', () => {
    const g = makeCareer(1, 8)
    expect(leverage(confident(g, 90))).toBeGreaterThan(leverage(confident(g, 50)))
    expect(leverage(confident(g, 0))).toBe(0)
    expect(leverage(confident(g, 100))).toBeLessThanOrEqual(0.45)
  })

  it('üppige Prämien und hohe Abfindung bei langer Laufzeit treiben die Forderung', () => {
    const g = confident(makeCareer(1, 8))
    const base = boardOffer(g)
    const rich = { ...base, bonuses: { promotion: base.bonuses.promotion * 3, title: base.bonuses.title * 3, objective: base.bonuses.objective * 3 } }
    expect(demandIndex(g, base)).toBeCloseTo(1, 5)
    // auch ohne jede Verhandlungsmacht nimmt der Vorstand sein eigenes Angebot an
    expect(negotiateContract(confident(g, 0), base).outcome).toBe('angenommen')
    expect(demandIndex(g, rich)).toBeGreaterThan(1.2)
    expect(demandIndex(g, { ...base, years: 4, severance: 1 })).toBeGreaterThan(demandIndex(g, { ...base, years: 4, severance: 0.5 }))
  })

  it('zu teuer: Gegenangebot mit passendem Gehalt, das dann angenommen wird', () => {
    const g = confident(makeCareer(1, 8))
    const base = boardOffer(g)
    const r = negotiateContract(g, { ...base, salary: base.salary * 2 })
    expect(r.outcome).toBe('gegenangebot')
    expect(r.counter).toBeGreaterThan(0)
    expect(r.counter!).toBeLessThan(base.salary * 2)
    expect(talksLeft(r.state)).toBe(MAX_TALKS - 1)
    const ok = negotiateContract(r.state, { ...base, salary: r.counter! })
    expect(ok.outcome).toBe('angenommen')
    expect(ok.state.coachContract!.salary).toBe(r.counter)
  })

  it('nach drei Fehlversuchen ist für diese Saison Schluss', () => {
    let g = confident(makeCareer(1, 8))
    const greedy = { ...boardOffer(g), salary: boardOffer(g).salary * 3 }
    for (let i = 0; i < MAX_TALKS; i++) g = negotiateContract(g, greedy).state
    expect(talksLeft(g)).toBe(0)
    expect(negotiationBlocker(g)).toMatch(/nächsten Saison/)
    expect(negotiateContract(g, boardOffer(g)).outcome).toBe('fehler')
  })

  it('Laufzeit wird auf 1–4 Saisons begrenzt', () => {
    const g = confident(makeCareer(1, 8), 100)
    const r = negotiateContract(g, { ...boardOffer(g), years: 9 })
    expect(r.state.coachContract!.until).toBe(g.season.number + 3)
  })
})

describe('Prämien, Verlängerung und Abfindung', () => {
  it('Prämien für Aufstieg, Titel und Saisonziel landen auf dem Privatkonto', () => {
    const g = structuredClone(makeCareer(1, 8))
    const c = g.coachContract!
    const before = privateOf(g).cash
    const news = payCoachBonuses(g, { objectiveMet: true, place: 1, cup: undefined, euro: undefined, dismissed: false }, true)
    expect(news).toHaveLength(3)
    expect(privateOf(g).cash).toBeCloseTo(before + c.bonuses.promotion + c.bonuses.title + c.bonuses.objective, 1)
    // nichts erreicht: nichts gezahlt
    expect(payCoachBonuses(g, { objectiveMet: false, place: 9, cup: undefined, euro: undefined, dismissed: false }, false)).toEqual([])
  })

  it('ein auslaufender Vertrag wird zum Saisonende verlängert', () => {
    const g = structuredClone(makeCareer(1, 8))
    g.coachContract!.until = g.season.number
    const text = extendIfExpiring(g)
    expect(text).toMatch(/verlängert/)
    expect(g.coachContract!.until).toBeGreaterThan(g.season.number)
    // läuft noch: keine Änderung
    expect(extendIfExpiring(g)).toBeNull()
  })

  it('Abfindung: Restlaufzeit mal Anteil, ohne Anteil nichts', () => {
    const g = structuredClone(makeCareer(1, 8))
    g.seasonEnded = true
    g.coachContract = { ...g.coachContract!, salary: 10_000, until: g.season.number + 2, severance: 0.5 }
    const before = privateOf(g).cash
    expect(paySeverance(g)).toMatch(/Abfindung/)
    expect(privateOf(g).cash).toBe(before + 10_000)
    expect(g.coachContract).toBeUndefined()

    const h = structuredClone(makeCareer(1, 8))
    h.coachContract = { ...h.coachContract!, severance: 0 }
    expect(paySeverance(h)).toBeNull()
  })

  it('eine Saison läuft: Gehalt, am Ende Verlängerung oder Prämien, Verlauf im Privatleben', () => {
    const end = finishSeason(makeCareer(2, 8))
    const pl = privateOf(end)
    const rounds = userLeague(end).matchdays.length
    expect(pl.wealthHistory).toHaveLength(rounds + 1)
    expect(pl.seasonSums?.gehalt).toBeGreaterThan(0)
    if (!end.jobOffers?.length || end.coachContract) expect(end.coachContract!.until).toBeGreaterThan(end.season.number - 1)
  })

  it('ein neuer Job bringt einen neuen Vertrag', () => {
    const g = structuredClone(makeCareer(1, 8))
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    g.seasonEnded = true
    g.jobOffers = [{ teamId: other, text: 'Angebot' }]
    const moved = acceptJob(g, other)
    expect(moved.userTeamId).toBe(other)
    expect(moved.coachContract!.until).toBeGreaterThan(g.season.number)
    expect(moved.coachContract!.teamId).toBe(other)
    expect(startContract(structuredClone(moved), other)).toMatch(/Dein Vertrag/)
  })
})

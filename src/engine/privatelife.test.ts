import { describe, expect, it } from 'vitest'
import { LUXURY, PROPERTIES, STOCKS } from '../data/private'
import type { GameState } from '../types'
import { unlockAchievements } from './achievements'
import {
  addPrivate,
  affordableShares,
  buyLuxury,
  buyProperty,
  buyShares,
  defaultPrivate,
  netWorth,
  orderFee,
  payDividends,
  priceOf,
  privateMatchday,
  privateNewSeason,
  privateOf,
  propertyCost,
  PROPERTY_SALE_FEES,
  runningPerSeason,
  sellLuxury,
  sellProperty,
  sellShares,
  START_CASH,
  wealthOf,
} from './privatelife'
import { makeCareer, playRound } from './testkit'

function withCash(g: GameState, cash: number): GameState {
  const s = structuredClone(g)
  s.privateLife = { ...privateOf(s), cash }
  return s
}

describe('Privatleben: Grundlagen', () => {
  it('beginnt mit Startkapital, Kursen für alle Firmen und leerem Besitz', () => {
    const g = makeCareer(1, 8)
    const pl = privateOf(g)
    expect(pl.cash).toBe(START_CASH)
    expect(Object.keys(pl.prices)).toHaveLength(STOCKS.length)
    expect(netWorth(g)).toBe(START_CASH)
    // ältere Spielstände: Verläufe beginnen am aktuellen Spieltag
    expect(privateOf({ privateLife: undefined }).cash).toBe(START_CASH)
    const old = structuredClone(g)
    delete old.privateLife
    old.season.played = 19
    expect(privateOf(old).historyFrom).toBe(19)
    privateMatchday(old, 0)
    expect(privateOf(old).historyFrom).toBe(19)
    expect(privateOf(old).wealthHistory).toHaveLength(2)
  })

  it('Buchungen landen im Konto, in den Saisonsummen und – wenn gewünscht – im Protokoll', () => {
    const g = structuredClone(makeCareer(1, 8))
    addPrivate(g, 1_000, 'Prämie', 'praemie')
    addPrivate(g, 50, 'Gehalt', 'gehalt', false)
    const pl = privateOf(g)
    expect(pl.cash).toBe(START_CASH + 1_050)
    expect(pl.seasonSums).toEqual({ praemie: 1_000, gehalt: 50 })
    expect(pl.log.map((e) => e.text)).toEqual(['Prämie'])
  })

  it('alle Katalogeinträge sind gültig', () => {
    for (const p of PROPERTIES) expect(p.price).toBeGreaterThan(p.upkeep)
    for (const s of STOCKS) expect(s.start).toBeGreaterThan(0)
    for (const l of LUXURY) expect(l.resale).toBeGreaterThan(0)
    expect(new Set([...PROPERTIES, ...STOCKS, ...LUXURY].map((x) => x.id)).size).toBe(PROPERTIES.length + STOCKS.length + LUXURY.length)
  })
})

describe('Immobilien', () => {
  it('Kauf mit Nebenkosten, Verkauf mit Maklerkosten', () => {
    const def = PROPERTIES.find((p) => p.id === 'wohnung')!
    const g = withCash(makeCareer(1, 8), 500_000)
    const r = buyProperty(g, 'wohnung')
    expect(r.outcome).toBe('angenommen')
    const pl = privateOf(r.state)
    expect(pl.cash).toBe(500_000 - propertyCost(def))
    expect(pl.properties).toHaveLength(1)
    expect(wealthOf(r.state).properties).toBe(def.price)
    const s = sellProperty(r.state, pl.properties[0].uid)
    expect(privateOf(s.state).cash).toBe(500_000 - propertyCost(def) + Math.round(def.price * (1 - PROPERTY_SALE_FEES)))
    expect(privateOf(s.state).properties).toHaveLength(0)
  })

  it('ohne genug Geld kein Kauf', () => {
    const r = buyProperty(makeCareer(1, 8), 'villa')
    expect(r.outcome).toBe('fehler')
    expect(r.message).toMatch(/fehlen/)
    expect(buyProperty(makeCareer(1, 8), 'gibtsnicht').outcome).toBe('fehler')
    expect(sellProperty(makeCareer(1, 8), 'x').outcome).toBe('fehler')
  })

  it('Miete und Unterhalt laufen je Spieltag anteilig', () => {
    const def = PROPERTIES.find((p) => p.id === 'mehrfamilienhaus')!
    const g = buyProperty(withCash(makeCareer(1, 8), 3_000_000), def.id).state
    expect(runningPerSeason(privateOf(g))).toEqual({ rent: def.rent, upkeep: def.upkeep })
    const s = structuredClone(g)
    const before = privateOf(s).cash
    privateMatchday(s, 0)
    const rounds = s.leagues.find((l) => l.id === s.teams.find((t) => t.id === s.userTeamId)!.leagueId)!.matchdays.length
    expect(privateOf(s).cash).toBeCloseTo(before + (def.rent - def.upkeep) / rounds, 1)
  })
})

describe('Börse', () => {
  it('Kauf und Verkauf mit Gebühr, Einstandswert anteilig', () => {
    const g = withCash(makeCareer(1, 8), 10_000)
    const price = priceOf(privateOf(g), 'index')
    const r = buyShares(g, 'index', 50)
    expect(r.outcome).toBe('angenommen')
    const fee = orderFee(50 * price)
    expect(privateOf(r.state).cash).toBeCloseTo(10_000 - 50 * price - fee, 2)
    expect(privateOf(r.state).shares.index).toEqual({ count: 50, cost: 50 * price + fee })
    const s = sellShares(r.state, 'index', 20)
    expect(privateOf(s.state).shares.index.count).toBe(30)
    expect(privateOf(s.state).shares.index.cost).toBeCloseTo((50 * price + fee) * 0.6, 2)
    // mehr verkaufen als vorhanden: alle
    const all = sellShares(s.state, 'index', 999)
    expect(privateOf(all.state).shares.index).toBeUndefined()
    expect(sellShares(all.state, 'index', 1).outcome).toBe('fehler')
  })

  it('Mindestgebühr und maximal bezahlbare Stückzahl', () => {
    expect(orderFee(100)).toBe(5)
    expect(orderFee(100_000)).toBe(250)
    const g = withCash(makeCareer(1, 8), 1_000)
    const n = affordableShares(g, 'glasperle')
    expect(buyShares(g, 'glasperle', n).outcome).toBe('angenommen')
    expect(buyShares(g, 'glasperle', n + 1).outcome).toBe('fehler')
    expect(buyShares(g, 'glasperle', 0).outcome).toBe('fehler')
  })

  it('Kurse bewegen sich je Spieltag reproduzierbar, der Verlauf wächst mit', () => {
    const a = structuredClone(makeCareer(1, 8))
    const b = structuredClone(makeCareer(1, 8))
    privateMatchday(a, 0)
    privateMatchday(b, 0)
    expect(privateOf(a).prices).toEqual(privateOf(b).prices)
    expect(privateOf(a).prices).not.toEqual(defaultPrivate().prices)
    expect(privateOf(a).priceHistory.index).toHaveLength(2)
    expect(privateOf(a).wealthHistory).toHaveLength(2)
  })

  it('der Spielverlauf bleibt vom Depot unberührt', () => {
    const g = makeCareer(3, 8)
    const rich = buyShares(withCash(g, 50_000), 'funkenflug', 100).state
    const x = playRound(g)
    const y = playRound(rich)
    const results = (s: GameState) => s.leagues.map((l) => l.matchdays.flat().map((m) => JSON.stringify(m.result ?? null)).join(','))
    expect(results(y)).toEqual(results(x))
    expect(privateOf(y).prices).toEqual(privateOf(x).prices)
  })

  it('Dividenden zum Saisonende nach Kurs und Satz', () => {
    const g = buyShares(withCash(makeCareer(1, 8), 50_000), 'bergkamm', 100).state
    const s = structuredClone(g)
    const before = privateOf(s).cash
    const div = STOCKS.find((x) => x.id === 'bergkamm')!.dividend
    expect(payDividends(s)).toMatch(/Dividenden/)
    expect(privateOf(s).cash).toBeCloseTo(before + 100 * priceOf(privateOf(s), 'bergkamm') * div, 1)
    expect(payDividends(structuredClone(makeCareer(1, 8)))).toBeNull()
  })
})

describe('Luxus und neue Saison', () => {
  it('Luxus verliert beim Kauf an Wert, Verkauf zum aktuellen Wert', () => {
    const def = LUXURY.find((l) => l.id === 'sportwagen')!
    const g = withCash(makeCareer(1, 8), 200_000)
    const r = buyLuxury(g, def.id)
    const a = privateOf(r.state).luxury[0]
    expect(a.value).toBe(Math.round((def.price * def.resale) / 100) * 100)
    expect(netWorth(r.state)).toBe(200_000 - def.price + a.value)
    const s = sellLuxury(r.state, a.uid)
    expect(privateOf(s.state).cash).toBe(200_000 - def.price + a.value)
    expect(buyLuxury(makeCareer(1, 8), 'jet').outcome).toBe('fehler')
  })

  it('neue Saison: Werte ändern sich, Verläufe und Summen beginnen neu', () => {
    let g = buyProperty(withCash(makeCareer(1, 8), 1_000_000), 'altbau').state
    g = buyLuxury(g, 'oldtimer').state
    const s = structuredClone(g)
    privateMatchday(s, 1_000)
    privateNewSeason(s)
    const pl = privateOf(s)
    expect(pl.properties[0].value).not.toBe(pl.properties[0].price)
    expect(pl.wealthHistory).toEqual([netWorth(s)])
    expect(pl.priceHistory.index).toHaveLength(1)
    expect(pl.seasonSums).toEqual({})
  })

  it('Erfolge: Aktionär, Betongold, erste Million', () => {
    let g = withCash(makeCareer(1, 8), 1_500_000)
    g = buyShares(g, 'index', 10).state
    g = buyProperty(g, 'stellplaetze').state
    // beim Kauf freigeschaltet
    expect(Object.keys(g.achievements)).toEqual(expect.arrayContaining(['aktionaer', 'betongold', 'erste-million']))
    expect(g.achievements.multimillionaer).toBeUndefined()
    expect(unlockAchievements(structuredClone(g))).toEqual([])
  })
})

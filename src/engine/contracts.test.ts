import { describe, expect, it } from 'vitest'
import { payClause } from './clauses'
import { moraleOf } from './morale'
import { squadOf, teamById } from './query'
import { makeCareer, makePlayer } from './testkit'
import {
  acceptCounter,
  askingPrice,
  contractOptions,
  DEFAULT_CONTRACT_YEARS,
  EXTEND_FROM,
  extensionYears,
  lengthFactor,
  makeBid,
  MAX_CONTRACT_YEARS,
  newSalary,
  signFreeAgent,
  signingWish,
  signingYears,
  acceptContractCounter,
  contractAsk,
  contractDemand,
  contractTalk,
  COUNTER_SHARE,
  extendContract,
  extensionBlocker,
  MAX_CONTRACT_OFFERS,
  offerContract,
  preferredYears,
} from './transfers'
import type { GameState } from '../types'

function setup(seed = 1): { g: GameState; id: string } {
  const g = makeCareer(seed)
  const p = squadOf(g, g.userTeamId).find((x) => x.age >= 24 && x.age <= 29)!
  p.contractYears = 0
  teamById(g, g.userTeamId).salaryBudget = 1_000_000_000
  return { g, id: p.id }
}

describe('Vertragsverhandlung', () => {
  it('Wunschlaufzeit nach Alter und Potenzial', () => {
    expect(preferredYears(makePlayer('ZM', 60, 'x', { age: 32 }))).toBe(3)
    expect(preferredYears(makePlayer('ZM', 55, 'x', { age: 21, potential: 70 }))).toBe(2)
    expect(preferredYears(makePlayer('ZM', 60, 'x', { age: 35 }))).toBe(1)
    // Seit Verträge bis zu fünf Saisons laufen, wünschen sich Spieler im besten Alter drei oder vier
    expect([3, 4]).toContain(preferredYears(makePlayer('ZM', 60, 'x', { age: 26, contractYears: 0 })))
  })

  it('Forderung: nie unter dem bisherigen Gehalt, teurer bei schlechter Laune und falscher Laufzeit', () => {
    const p = makePlayer('ZM', 60, 'x', { age: 26, salary: 1000 })
    const want = preferredYears(p)
    const other = want === 3 ? 1 : 3
    expect(contractDemand(p, other)).toBeGreaterThan(contractDemand(p, want))
    const sad = { ...p, morale: 20 }
    const happy = { ...p, morale: 95 }
    expect(contractDemand(sad, want)).toBeGreaterThan(contractDemand(p, want))
    expect(contractDemand(happy, want)).toBeLessThanOrEqual(contractDemand(p, want))
    const rich = { ...p, salary: 10_000_000 }
    expect(contractDemand(rich, want)).toBeGreaterThanOrEqual(rich.salary)
  })

  it('erste Forderung des Beraters liegt 5–13 % über dem Mindestgehalt', () => {
    const { g, id } = setup()
    const p = g.players[id]
    const y = preferredYears(p)
    const ratio = contractAsk(g, p, y) / contractDemand(p, y)
    expect(ratio).toBeGreaterThanOrEqual(1.04)
    expect(ratio).toBeLessThanOrEqual(1.14)
  })

  it('Angebot ab der Mindestforderung wird angenommen und macht zufrieden', () => {
    const { g, id } = setup(2)
    const p = g.players[id]
    const y = preferredYears(p)
    const res = offerContract(g, id, contractDemand(p, y), y)
    expect(res.outcome).toBe('angenommen')
    expect(res.state.players[id].contractYears).toBe(y)
    expect(res.state.players[id].salary).toBe(contractDemand(p, y))
    expect(moraleOf(res.state.players[id])).toBeGreaterThan(moraleOf(p))
    expect(contractTalk(res.state, id)).toBeUndefined()
  })

  it('knapp darunter: Gegenforderung, die sich annehmen lässt', () => {
    const { g, id } = setup(3)
    const p = g.players[id]
    const y = preferredYears(p)
    const demand = contractDemand(p, y)
    const res = offerContract(g, id, Math.ceil(demand * (COUNTER_SHARE + 0.03)), y)
    expect(res.outcome).toBe('gegenangebot')
    expect(res.counter).toBe(demand)
    const done = acceptContractCounter(res.state, id)
    expect(done.outcome).toBe('angenommen')
    expect(done.state.players[id].salary).toBe(demand)
  })

  it('zu niedrige Angebote verärgern, nach drei Fehlversuchen ist Schluss', () => {
    const { g, id } = setup(4)
    const p = g.players[id]
    const y = preferredYears(p)
    const low = Math.floor(contractDemand(p, y) * 0.5)
    let s = g
    for (let i = 0; i < MAX_CONTRACT_OFFERS; i++) {
      const res = offerContract(s, id, low, y)
      expect(res.outcome).toBe('abgelehnt')
      s = res.state
    }
    expect(contractTalk(s, id)?.closed).toBe(true)
    expect(moraleOf(s.players[id])).toBeLessThan(moraleOf(p))
    expect(extensionBlocker(s, s.players[id], y)).toMatch(/abgebrochen/)
    expect(offerContract(s, id, contractAsk(s, s.players[id], y), y).outcome).toBe('fehler')
  })

  it('Gegenforderung im letzten Versuch bleibt annehmbar', () => {
    const { g, id } = setup(5)
    const p = g.players[id]
    const y = preferredYears(p)
    const demand = contractDemand(p, y)
    let s = g
    s = offerContract(s, id, Math.floor(demand * 0.5), y).state
    s = offerContract(s, id, Math.floor(demand * 0.5), y).state
    const last = offerContract(s, id, Math.ceil(demand * 0.95), y)
    expect(last.outcome).toBe('gegenangebot')
    expect(contractTalk(last.state, id)?.closed).toBe(true)
    expect(acceptContractCounter(last.state, id).outcome).toBe('angenommen')
  })

  it('wer wechseln will, verlängert nicht', () => {
    const { g, id } = setup(6)
    g.players[id].wantsOut = true
    expect(extensionBlocker(g, g.players[id], 1)).toMatch(/verlassen/)
  })

  it('Verlängerung zur ersten Forderung klappt immer', () => {
    const { g, id } = setup(7)
    const res = extendContract(g, id, 1)
    expect(res.outcome).toBe('angenommen')
    expect(res.state.players[id].salary).toBe(contractAsk(g, g.players[id], 1))
  })
})

describe('Lange Verträge', () => {
  /** Reicher Verein im offenen Transferfenster */
  function rich(seed = 3): GameState {
    const g = makeCareer(seed)
    const user = teamById(g, g.userTeamId)
    user.balance = 50_000_000
    user.salaryBudget = 1_000_000_000
    return g
  }
  function target(g: GameState) {
    for (const t of g.teams) {
      if (t.id === g.userTeamId) continue
      const p = squadOf(g, t.id).find((x) => !t.lineup.includes(x.id) && x.marketValue >= 2_000 && x.age <= 30)
      if (p) return { p, asking: askingPrice(g, p)! }
    }
    throw new Error('kein Spieler')
  }

  it('Laufzeiten bis fünf Saisons, begrenzt durch Restlaufzeit und Karriereende', () => {
    expect(MAX_CONTRACT_YEARS).toBe(5)
    expect(contractOptions(25)).toEqual([1, 2, 3, 4, 5])
    expect(contractOptions(25, 2)).toEqual([1, 2, 3])
    expect(contractOptions(34)).toEqual([1, 2])
    expect(contractOptions(36)).toEqual([])
    expect(extensionYears(makePlayer('ZM', 60, 'x', { age: 26, contractYears: 1 }))).toEqual([1, 2, 3, 4])
    // Beim Wechsel unterschreibt auch ein Routinier noch für eine Saison
    expect(signingYears({ age: 37 })).toEqual([1])
  })

  it('Wunschlaufzeit passt immer in die Höchstdauer', () => {
    for (let i = 0; i < 200; i++) {
      for (const contractYears of [0, 1, 2]) {
        const p = makePlayer('ZM', 60, `w${i}`, { age: 20 + (i % 16), potential: 60 + (i % 15), contractYears })
        const wish = preferredYears(p)
        if (extensionYears(p).length > 0) expect(extensionYears(p)).toContain(wish)
        expect(signingYears(p)).toContain(signingWish(p))
      }
    }
  })

  it('verlängern ab zwei Saisons Restlaufzeit, höchstens auf fünf', () => {
    const { g, id } = setup(4)
    const p = g.players[id]
    p.contractYears = EXTEND_FROM
    expect(extensionBlocker(g, p, 3)).toBeNull()
    expect(extensionBlocker(g, p, 4)).toMatch(/höchstens 5 Saisons/)
    const res = extendContract(g, id, 3)
    expect(res.outcome).toBe('angenommen')
    expect(res.state.players[id].contractYears).toBe(5)
    expect(res.message).toMatch(/um 3 Saisons/)
    p.contractYears = EXTEND_FROM + 1
    expect(extensionBlocker(g, p, 1)).toMatch(/läuft noch lange genug/)
  })

  it('Verlängerung um fünf Saisons, längere Bindung als gewünscht kostet Aufschlag', () => {
    const { g, id } = setup(5)
    const res = extendContract(g, id, 5)
    expect(res.outcome).toBe('angenommen')
    expect(res.state.players[id].contractYears).toBe(5)
    const talent = makePlayer('ZM', 55, 'talent', { age: 20, potential: 75, contractYears: 0 })
    expect(preferredYears(talent)).toBe(2)
    expect(contractDemand(talent, 5) / contractDemand(talent, 2)).toBeCloseTo(lengthFactor(5, 2), 1)
    expect(lengthFactor(5, 2)).toBeCloseTo(1.18)
  })

  it('Gehalt beim Wechsel: ohne Laufzeit wie bisher, sonst Aufschlag je Saison Abstand zum Wunsch', () => {
    const p = makePlayer('ZM', 62, 'neu', { age: 21, potential: 78, salary: 1_000 })
    const wish = signingWish(p)
    expect(wish).toBe(2)
    expect(newSalary(p, wish)).toBe(newSalary(p))
    expect(newSalary(p, 5)).toBeGreaterThan(newSalary(p))
    expect(newSalary(p, 5) / newSalary(p)).toBeCloseTo(1.18, 1)
  })

  it('Kauf mit gewählter Laufzeit', () => {
    const g = rich()
    const { p, asking } = target(g)
    const res = makeBid(g, p.id, asking, 5)
    expect(res.outcome).toBe('angenommen')
    const q = res.state.players[p.id]
    expect(q.contractYears).toBe(5)
    expect(q.salary).toBe(newSalary(g.players[p.id], 5))
    // ohne Angabe wie bisher drei Saisons
    const plain = makeBid(g, p.id, asking)
    expect(plain.state.players[p.id].contractYears).toBe(DEFAULT_CONTRACT_YEARS)
    expect(makeBid(g, p.id, asking, 6).message).toMatch(/Vertragslaufzeit/)
    expect(makeBid(g, p.id, asking, 0).outcome).toBe('fehler')
  })

  it('Gegenangebot und Vereinslose mit Laufzeit', () => {
    const g = rich(6)
    const { p, asking } = target(g)
    const low = makeBid(g, p.id, Math.round(asking * 0.8), 4)
    expect(low.outcome).toBe('gegenangebot')
    const take = acceptCounter(low.state, p.id, 4)
    expect(take.outcome).toBe('angenommen')
    expect(take.state.players[p.id].contractYears).toBe(4)
    const free = Object.values(g.players).find((x) => x.teamId === null && x.age <= 30)!
    const res = signFreeAgent(g, free.id, 5)
    expect(res.outcome).toBe('angenommen')
    expect(res.state.players[free.id].contractYears).toBe(5)
  })

  it('Ausstiegsklausel ziehen mit Laufzeit', () => {
    const g = rich(7)
    const p = Object.values(g.players).find((x) => x.teamId && x.teamId !== g.userTeamId && !x.loan && x.age <= 30)!
    p.releaseClause = 1_000
    const res = payClause(g, p.id, 4)
    expect(res.outcome).toBe('angenommen')
    expect(res.state.players[p.id].contractYears).toBe(4)
    expect(res.state.players[p.id].salary).toBe(newSalary(p, 4))
  })
})

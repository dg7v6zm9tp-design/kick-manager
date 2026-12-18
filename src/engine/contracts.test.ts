import { describe, expect, it } from 'vitest'
import { moraleOf } from './morale'
import { squadOf, teamById } from './query'
import { makeCareer, makePlayer } from './testkit'
import {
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
    expect([2, 3]).toContain(preferredYears(makePlayer('ZM', 60, 'x', { age: 26 })))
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

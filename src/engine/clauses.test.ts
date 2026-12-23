import { describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import { AI_CLAUSE_MAX, AI_CLAUSE_MIN, AI_CLAUSE_SHARE, assignClauses, clauseBlocker, clauseRisk, payClause, triggerClauses } from './clauses'
import { startNewSeason } from './newseason'
import { userLeague } from './query'
import { parseSave, serializeSave } from './save'
import { squadOf, teamById } from './season'
import { finishSeason, makeCareer } from './testkit'
import {
  acceptContractCounter,
  CLAUSE_OPTIONS,
  clauseAmount,
  clauseDiscount,
  contractAsk,
  contractDemand,
  MIN_SQUAD,
  offerContract,
} from './transfers'

function newGame(seed = 1): GameState {
  const g = makeCareer(seed, 3, 5)
  const user = teamById(g, g.userTeamId)
  user.balance = 500_000_000
  user.economy = 400_000_000
  return g
}

/** KI-Spieler der eigenen Liga mit Klausel */
function withClause(g: GameState) {
  const p = Object.values(g.players).find((x) => x.teamId && x.teamId !== g.userTeamId && x.releaseClause !== undefined && userLeague(g).teamIds.includes(x.teamId))
  if (!p) throw new Error('kein Spieler mit Klausel')
  return p
}

describe('Klausel im Vertrag', () => {
  it('jede Klausel senkt die Forderung, je niedriger die Klausel, desto mehr', () => {
    const g = newGame()
    const p = squadOf(g, g.userTeamId)[0]
    const none = contractDemand(p, 2)
    const demands = CLAUSE_OPTIONS.map((o) => contractDemand(p, 2, o.factor))
    expect(demands[0]).toBe(none)
    for (let i = 1; i < demands.length; i++) expect(demands[i]).toBeLessThanOrEqual(demands[i - 1])
    expect(demands.at(-1)!).toBeLessThan(none)
    expect(contractAsk(g, p, 2, 1.5)).toBeLessThan(contractAsk(g, p, 2))
    expect(clauseDiscount(2)).toBe(0.1)
    expect(clauseDiscount(7)).toBe(0)
    expect(clauseAmount({ marketValue: 1_000_000 }, 2)).toBe(2_000_000)
    expect(clauseAmount({ marketValue: 1_000_000 }, 0)).toBe(0)
  })

  it('Verlängerung mit Klausel schreibt sie in den Vertrag, ohne Klausel fällt eine alte weg', () => {
    const g = newGame()
    const p = squadOf(g, g.userTeamId)[0]
    g.players[p.id].contractYears = 0
    const salary = contractAsk(g, p, 2, 2)
    const res = offerContract(g, p.id, salary, 2, 2)
    expect(res.outcome).toBe('angenommen')
    const q = res.state.players[p.id]
    expect(q.releaseClause).toBe(clauseAmount(p, 2))
    expect(q.salary).toBe(salary)
    expect(res.message).toMatch(/Ausstiegsklausel/)

    const again = structuredClone(res.state)
    again.players[p.id].contractYears = 0
    const plain = offerContract(again, p.id, contractAsk(again, again.players[p.id], 2), 2)
    expect(plain.outcome).toBe('angenommen')
    expect(plain.state.players[p.id].releaseClause).toBeUndefined()
  })

  it('Gegenforderung behält die Klausel', () => {
    const g = newGame()
    const p = squadOf(g, g.userTeamId)[0]
    g.players[p.id].contractYears = 0
    const demand = contractDemand(g.players[p.id], 2, 1.5)
    const res = offerContract(g, p.id, Math.round(demand * 0.95), 2, 1.5)
    expect(res.outcome).toBe('gegenangebot')
    const talk = res.state.contractTalks.find((t) => t.playerId === p.id)!
    expect(talk.counter).toEqual({ salary: demand, years: 2, clause: 1.5 })
    const done = acceptContractCounter(res.state, p.id)
    expect(done.outcome).toBe('angenommen')
    expect(done.state.players[p.id].releaseClause).toBe(clauseAmount(g.players[p.id], 1.5))
  })
})

describe('Klauseln der KI-Spieler', () => {
  it('etwa jeder fünfte KI-Spieler der eigenen Liga hat eine Klausel über dem Marktwert', () => {
    const g = newGame()
    const ai = Object.values(g.players).filter((p) => p.teamId && p.teamId !== g.userTeamId && userLeague(g).teamIds.includes(p.teamId))
    const share = ai.filter((p) => p.releaseClause !== undefined).length / ai.length
    expect(share).toBeGreaterThan(AI_CLAUSE_SHARE - 0.08)
    expect(share).toBeLessThan(AI_CLAUSE_SHARE + 0.08)
    for (const p of ai) {
      if (p.releaseClause === undefined) continue
      expect(p.releaseClause).toBeGreaterThanOrEqual(Math.floor(p.marketValue * AI_CLAUSE_MIN * 0.95))
      expect(p.releaseClause).toBeLessThanOrEqual(Math.ceil(p.marketValue * AI_CLAUSE_MAX * 1.05) + 1_000)
    }
    // eigene Spieler bekommen keine Klausel ohne Vertragsgespräch
    expect(squadOf(g, g.userTeamId).some((p) => p.releaseClause !== undefined)).toBe(false)
    // erneutes Verteilen ändert nichts
    const before = structuredClone(g.players)
    assignClauses(g)
    expect(g.players).toEqual(before)
  })

  it('Klausel ziehen: fester Preis, auch für Stammspieler', () => {
    const g = newGame()
    const p = withClause(g)
    const seller = p.teamId!
    const fee = p.releaseClause!
    const before = teamById(g, g.userTeamId).balance
    const sellerBefore = teamById(g, seller).balance
    const res = payClause(g, p.id)
    expect(res.outcome).toBe('angenommen')
    const q = res.state.players[p.id]
    expect(q.teamId).toBe(g.userTeamId)
    expect(q.releaseClause).toBeUndefined()
    expect(teamById(res.state, g.userTeamId).balance).toBe(before - fee)
    expect(teamById(res.state, seller).balance).toBe(sellerBefore + fee)
    expect(res.state.news.at(-1)?.text).toMatch(/Ausstiegsklausel/)
  })

  it('blockiert ohne Klausel, bei geschlossenem Fenster und leerer Kasse', () => {
    const g = newGame()
    const p = withClause(g)
    const closed = structuredClone(g)
    closed.season.played = 1
    expect(clauseBlocker(closed, closed.players[p.id])).toMatch(/Transferfenster/)
    const poor = structuredClone(g)
    teamById(poor, poor.userTeamId).balance = 0
    expect(clauseBlocker(poor, poor.players[p.id])).toMatch(/Kontostand/)
    const plain = Object.values(g.players).find((x) => x.teamId && x.teamId !== g.userTeamId && x.releaseClause === undefined)!
    expect(clauseBlocker(g, plain)).toMatch(/keine Ausstiegsklausel/)
    expect(payClause(g, plain.id).outcome).toBe('fehler')
  })
})

describe('Klauseln eigener Spieler', () => {
  it('Risiko steigt, je näher die Klausel am Marktwert liegt', () => {
    const mv = 1_000_000
    expect(clauseRisk({ marketValue: mv })).toBe(0)
    expect(clauseRisk({ marketValue: mv, releaseClause: 3 * mv })).toBe(0)
    expect(clauseRisk({ marketValue: mv, releaseClause: 2 * mv })).toBeCloseTo(0.25)
    expect(clauseRisk({ marketValue: mv, releaseClause: 1.5 * mv })).toBeCloseTo(0.5)
    expect(clauseRisk({ marketValue: mv, releaseClause: 0.5 * mv })).toBe(0.75)
  })

  it('Vereine ziehen niedrige Klauseln: der Spieler geht, das Geld kommt', () => {
    const g = newGame()
    const squad = squadOf(g, g.userTeamId)
    for (const p of squad) p.releaseClause = Math.round(p.marketValue * 0.5)
    const before = teamById(g, g.userTeamId).balance
    const texts = triggerClauses(g)
    expect(texts.length).toBeGreaterThan(0)
    expect(squadOf(g, g.userTeamId).length).toBeLessThan(squad.length)
    expect(squadOf(g, g.userTeamId).length).toBeGreaterThanOrEqual(MIN_SQUAD)
    expect(teamById(g, g.userTeamId).balance).toBeGreaterThan(before)
    expect(texts[0]).toMatch(/zieht die Ausstiegsklausel/)
    // gleicher Stand, gleiches Ergebnis
    const again = structuredClone(g)
    expect(triggerClauses(again)).toEqual(triggerClauses(structuredClone(again)))
  })

  it('hohe Klauseln werden nie gezogen', () => {
    const g = newGame()
    for (const p of squadOf(g, g.userTeamId)) p.releaseClause = p.marketValue * 3
    const size = squadOf(g, g.userTeamId).length
    expect(triggerClauses(g)).toEqual([])
    expect(squadOf(g, g.userTeamId)).toHaveLength(size)
  })

  it('im Sommer werden Klauseln gezogen und KI-Spieler bekommen ihre', () => {
    // Klauseln erst zum Saisonende setzen: sonst ziehen sie schon in der Winterpause
    // und der Kader steht im Sommer an der Mindestgröße
    const end = finishSeason(newGame(2))
    // Verträge laufen weiter: Auslaufende gehen im Sommer ohnehin
    for (const p of squadOf(end, end.userTeamId)) Object.assign(p, { releaseClause: Math.round(p.marketValue * 0.8), contractYears: 2 })
    const next = startNewSeason(end)
    expect(next.news.some((n) => n.text.includes('zieht die Ausstiegsklausel'))).toBe(true)
    const ai = Object.values(next.players).filter((p) => p.teamId && p.teamId !== next.userTeamId && userLeague(next).teamIds.includes(p.teamId))
    expect(ai.some((p) => p.releaseClause !== undefined)).toBe(true)
  })

  it('Klauseln überstehen Speichern und Laden', () => {
    const g = newGame()
    const p = withClause(g)
    const { state } = parseSave(serializeSave(g, '2026-01-01T00:00:00.000Z'))
    expect(state.players[p.id].releaseClause).toBe(p.releaseClause)
  })
})

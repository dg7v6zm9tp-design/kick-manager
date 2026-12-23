import { describe, expect, it } from 'vitest'
import type { GameState, Player } from '../types'
import { startNewSeason } from './newseason'
import {
  acceptPreCounter,
  aiPreContracts,
  incomingPreContracts,
  nextSquadSize,
  offerPreContract,
  outgoingPreContracts,
  PRE_DEADLINE,
  PRE_STAR_GAP,
  preContractAsk,
  preContractBlocker,
  preContractDemand,
  preContractFee,
  preContractPhase,
} from './precontract'
import { squadOf, teamById, userLeague, winterBreak } from './query'
import { finishSeason, makeCareer } from './testkit'
import { buyBlocker, COUNTER_SHARE, contractAsk, extensionBlocker, MAX_SQUAD, offerContract } from './transfers'
import { nextSeasonPayroll } from './wages'
import { teamRating } from './world'

/** Karriere in der Winterpause, mit genug Geld */
function winter(seed = 3): GameState {
  const g = makeCareer(seed, 8, 3)
  const wb = winterBreak(g)
  g.season.played = wb
  userLeague(g).played = wb
  teamById(g, g.userTeamId).balance = 5_000_000
  return g
}

/** Ein fremder Spieler, dessen Vertrag ausläuft und der zum eigenen Niveau passt */
function target(g: GameState): Player {
  const rating = teamRating(g, g.userTeamId)
  const p = Object.values(g.players).find(
    (x) => x.teamId && x.teamId !== g.userTeamId && !teamById(g, x.teamId).youthOf && !x.loan && x.age < 30 && x.strength < rating + PRE_STAR_GAP - 2,
  )!
  p.contractYears = 0
  return p
}

describe('Vorabvertrag für fremde Spieler', () => {
  it('erst ab der Winterpause und nur bei auslaufendem Vertrag', () => {
    const g = makeCareer(3, 8, 3)
    const p = target(g)
    expect(preContractPhase(g)).toBe(false)
    expect(preContractBlocker(g, p, 2)).toMatch(/ab der Winterpause/)
    const w = winter()
    const q = target(w)
    expect(preContractPhase(w)).toBe(true)
    expect(preContractBlocker(w, q, 2)).toBeNull()
    q.contractYears = 1
    expect(preContractBlocker(w, q, 2)).toMatch(/ausläuft/)
    const own = squadOf(w, w.userTeamId)[0]
    expect(preContractBlocker(w, own, 2)).toMatch(/anderer Vereine/)
  })

  it('Verhandlung: Absage, Gegenforderung, Unterschrift mit Handgeld', () => {
    const g = winter()
    const p = target(g)
    const demand = preContractDemand(g, p, 2)
    expect(preContractAsk(g, p, 2)).toBeGreaterThan(demand)
    const low = offerPreContract(g, p.id, Math.round(demand * 0.7), 2)
    expect(low.outcome).toBe('abgelehnt')
    const near = offerPreContract(low.state, p.id, Math.ceil(demand * COUNTER_SHARE), 2)
    expect(near.outcome).toBe('gegenangebot')
    const done = acceptPreCounter(near.state, p.id)
    expect(done.outcome).toBe('angenommen')
    const s = done.state
    expect(incomingPreContracts(s)).toHaveLength(1)
    expect(incomingPreContracts(s)[0]).toMatchObject({ playerId: p.id, toId: g.userTeamId, fromId: p.teamId, salary: demand, years: 2 })
    expect(teamById(s, s.userTeamId).balance).toBe(5_000_000 - preContractFee(p))
    expect(s.players[p.id].teamId).toBe(p.teamId)
    // gebunden: kein zweiter Vertrag, kein Kauf, kein Wechsel innerhalb der KI
    expect(preContractBlocker(s, s.players[p.id], 2)).toMatch(/schon unterschrieben/)
    // Gehälter der neuen Saison zählen den Zugang schon mit
    expect(nextSeasonPayroll(s)).toBe(nextSeasonPayroll(g) + demand)
    expect(nextSquadSize(s)).toBe(nextSquadSize(g) + 1)
  })

  it('zu große Stars und ein voller Kader der neuen Saison verhindern ihn', () => {
    const g = winter()
    const p = target(g)
    p.strength = teamRating(g, g.userTeamId) + PRE_STAR_GAP
    expect(preContractBlocker(g, p, 2)).toMatch(/größeren Verein/)
    const h = winter()
    const q = target(h)
    for (const x of squadOf(h, h.userTeamId)) x.contractYears = 2
    while (nextSquadSize(h) < MAX_SQUAD) {
      const extra = structuredClone(squadOf(h, h.userTeamId)[0])
      extra.id = `extra${nextSquadSize(h)}`
      h.players[extra.id] = extra
    }
    expect(preContractBlocker(h, q, 2)).toMatch(/zu groß/)
  })

  it('zur neuen Saison wechselt er ablösefrei, die Laufzeit beginnt dann', () => {
    const g = winter()
    const p = target(g)
    const from = p.teamId!
    const signed = offerPreContract(g, p.id, preContractDemand(g, p, 3), 3).state
    const end = finishSeason(signed)
    // er spielt die Saison noch bei seinem Verein zu Ende
    expect(end.players[p.id].teamId).toBe(from)
    const next = startNewSeason(end)
    const q = next.players[p.id]
    expect(q.teamId).toBe(next.userTeamId)
    expect(q.contractYears).toBe(2)
    expect(q.salary).toBe(preContractDemand(g, p, 3))
    expect(next.preContracts).toEqual([])
    expect(next.news.some((n) => n.text.includes('per Vorabvertrag ablösefrei'))).toBe(true)
    // die alte Saison steht in seiner Laufbahn noch beim alten Verein
    expect(q.career?.find((l) => l[0] === end.season.number)?.[1]).toBe(from)
    expect(next.transferLog.some((t) => t.player.endsWith(p.lastName) && t.toId === next.userTeamId && t.fee === 0)).toBe(true)
  })

  it('wer bei der KI unterschrieben hat, ist für Käufe gesperrt', () => {
    const g = winter()
    const p = target(g)
    const club = Object.values(g.teams).find((t) => t.id !== p.teamId && t.id !== g.userTeamId && !t.youthOf)!
    g.preContracts = [{ playerId: p.id, name: 'X', position: p.position, fromId: p.teamId!, toId: club.id, salary: 1000, years: 2, season: 1 }]
    g.season.played = 0
    expect(buyBlocker(g, p, 0)).toMatch(/Vorabvertrag bei/)
  })
})

describe('KI-Vereine werben um eigene Auslaufende', () => {
  function ownExpiring(g: GameState): Player {
    const p = squadOf(g, g.userTeamId).sort((a, b) => b.strength - a.strength)[0]
    p.contractYears = 0
    return p
  }

  it('melden sich ab der Winterpause, vorher nicht', () => {
    const before = makeCareer(3, 8, 3)
    for (const p of squadOf(before, before.userTeamId)) p.contractYears = 0
    aiPreContracts(before)
    expect(before.preInterest ?? []).toHaveLength(0)
    const g = winter()
    for (const p of squadOf(g, g.userTeamId)) p.contractYears = 0
    for (let i = 0; i < 4; i++) {
      aiPreContracts(g)
      g.season.played++
    }
    expect((g.preInterest?.length ?? 0) + outgoingPreContracts(g).length).toBeGreaterThan(0)
    expect(g.news.some((n) => n.text.includes('ablösefrei holen'))).toBe(true)
  })

  it('ohne Verlängerung bis zur Frist unterschreibt er dort; die Forderung steigt aufs Angebot', () => {
    const g = winter()
    const p = ownExpiring(g)
    const club = g.teams.find((t) => t.id !== g.userTeamId && !t.youthOf)!
    const offer = Math.round(contractAsk(g, p, 2) * 1.4)
    g.preInterest = [{ playerId: p.id, teamId: club.id, salary: offer, years: 2, deadline: g.season.played + PRE_DEADLINE }]
    // wer verlängern will, muss mindestens das Angebot bieten
    expect(contractAsk(g, p, 2)).toBeGreaterThanOrEqual(offer)
    expect(offerContract(g, p.id, offer - 1_000, 2).outcome).not.toBe('angenommen')
    // Frist verstreicht
    g.season.played += PRE_DEADLINE
    aiPreContracts(g)
    expect(outgoingPreContracts(g)).toHaveLength(1)
    expect(outgoingPreContracts(g)[0]).toMatchObject({ playerId: p.id, toId: club.id, salary: offer })
    expect(extensionBlocker(g, g.players[p.id], 2)).toMatch(/Vorabvertrag/)
  })

  it('rechtzeitig verlängert: die Anfrage ist erledigt', () => {
    const g = winter()
    const p = ownExpiring(g)
    const club = g.teams.find((t) => t.id !== g.userTeamId && !t.youthOf)!
    g.preInterest = [{ playerId: p.id, teamId: club.id, salary: p.salary, years: 2, deadline: g.season.played + PRE_DEADLINE }]
    const r = offerContract(g, p.id, contractAsk(g, p, 2), 2)
    expect(r.outcome).toBe('angenommen')
    expect(r.state.preInterest).toEqual([])
    r.state.season.played += PRE_DEADLINE
    aiPreContracts(r.state)
    expect(outgoingPreContracts(r.state)).toHaveLength(0)
  })

  it('zur neuen Saison geht er zum neuen Verein', () => {
    const g = winter()
    const p = ownExpiring(g)
    const club = g.teams.find((t) => t.id !== g.userTeamId && !t.youthOf && userLeague(g).teamIds.includes(t.id))!
    g.preContracts = [{ playerId: p.id, name: 'X', position: p.position, fromId: g.userTeamId, toId: club.id, salary: 50_000, years: 3, season: 1 }]
    const end = finishSeason(g)
    const next = startNewSeason(end)
    const q = next.players[p.id]
    // er bleibt nur im Spielstand, wenn sein neuer Verein weiter mit Kader simuliert wird
    if (q) {
      expect(q.teamId).toBe(club.id)
      expect(q.salary).toBe(50_000)
    }
    expect(squadOf(next, next.userTeamId).some((x) => x.id === p.id)).toBe(false)
    // seine Einsätze bleiben im Vereinsmuseum
    if (end.players[p.id].stats.apps > 0) expect(next.legends?.[g.userTeamId]?.some((l) => l.id === p.id)).toBe(true)
    expect(next.news.some((n) => n.text.includes(`wechselt per Vorabvertrag ablösefrei zu ${club.name}`))).toBe(true)
  })
})

describe('Kadergröße', () => {
  it('bis zu 30 Spieler', () => {
    expect(MAX_SQUAD).toBe(30)
  })
})

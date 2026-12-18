import { describe, expect, it } from 'vitest'
import { acceptJob } from './jobs'
import { createRng } from './rng'
import { ESTIMATE_HALF_WIDTH, MAX_SCOUTS, potentialView, SCOUT_DURATION, startScouting } from './scouting'
import { applyCards, buildMatchSide, squadOf, teamById, userLeague } from './season'
import {
  coCohesion,
  keeperBoost,
  keeperTraining,
  payStaff,
  physioDuration,
  physioInjury,
  physioRecovery,
  setStaff,
  staffBlocker,
  staffLevel,
  staffPayroll,
  staffSalary,
  STAFF_RATES,
  STAFF_ROLES,
} from './staff'
import { makeCareer } from './testkit'
import type { GameState } from '../types'

function rich(seed = 1): GameState {
  const g = makeCareer(seed)
  teamById(g, g.userTeamId).balance = 1_000_000_000
  return g
}

function hire(g: GameState, levels: Partial<Record<(typeof STAFF_ROLES)[number], number>>): GameState {
  let s = g
  for (const [role, level] of Object.entries(levels)) s = setStaff(s, role as (typeof STAFF_ROLES)[number], level!).state
  return s
}

const foreign = (g: GameState) =>
  userLeague(g)
    .teamIds.filter((id) => id !== g.userTeamId)
    .flatMap((id) => squadOf(g, id))
    .filter((p) => p.age < 29)

describe('Trainerstab', () => {
  it('ohne Mitarbeiter ist alles neutral', () => {
    const g = makeCareer(1)
    for (const r of STAFF_ROLES) expect(staffLevel(g, r)).toBe(0)
    expect(coCohesion(0)).toBe(1)
    expect(keeperBoost(0)).toBe(1)
    expect(physioInjury(0)).toBe(1)
    expect(physioRecovery(0)).toBe(1)
    expect(physioDuration(6, 0)).toBe(6)
    expect(staffPayroll(g)).toBe(0)
  })

  it('einstellen, Stufe wechseln, entlassen', () => {
    const g = rich()
    const res = setStaff(g, 'co', 2)
    expect(res.outcome).toBe('angenommen')
    expect(res.state.staff.co?.level).toBe(2)
    expect(res.state.staff.co?.name).toMatch(/\S+ \S+/)
    expect(setStaff(res.state, 'co', 2).outcome).toBe('fehler')
    const fired = setStaff(res.state, 'co', 0)
    expect(fired.state.staff.co).toBeUndefined()
  })

  it('ohne Geld keine Einstellung', () => {
    const g = makeCareer(2)
    teamById(g, g.userTeamId).balance = 0
    expect(staffBlocker(g, 'physio', 1)).toMatch(/Geld/)
    expect(staffBlocker(g, 'physio', 0)).toMatch(/schon/)
  })

  it('Gehalt nach Stufe, je Ligaspieltag als Mitarbeiter-Gehalt gebucht', () => {
    const g = hire(rich(3), { co: 3, physio: 1 })
    const budget = teamById(g, g.userTeamId).salaryBudget
    expect(staffSalary(g, 3)).toBeCloseTo(budget * STAFF_RATES[3], -3)
    const before = g.ledger.length
    payStaff(g)
    const entry = g.ledger.slice(before).find((e) => e.kind === 'personal')
    expect(entry).toBeDefined()
    const rounds = userLeague(g).matchdays.length
    expect(Math.abs(entry!.amount * rounds + staffPayroll(g))).toBeLessThan(staffPayroll(g) * 0.1 + 1000)
  })

  it('Co-Trainer, Torwarttrainer und Physio wirken im Spiel', () => {
    const base = rich(4)
    const opp = userLeague(base).teamIds.find((id) => id !== base.userTeamId)!
    const m0 = buildMatchSide(base, base.userTeamId, opp, true, createRng(1)).mods!
    const g = hire(base, { co: 3, torwart: 2, physio: 3 })
    const m1 = buildMatchSide(g, g.userTeamId, opp, true, createRng(1)).mods!
    expect(m1.cohesion! / m0.cohesion!).toBeCloseTo(coCohesion(3))
    expect(m1.keeper).toBeCloseTo(keeperBoost(2))
    expect(m1.injury! / m0.injury!).toBeCloseTo(physioInjury(3))
  })

  it('Physio verkürzt Ausfälle eigener Spieler', () => {
    expect(physioDuration(9, 3)).toBeLessThan(9)
    expect(physioDuration(1, 3)).toBe(1)
    const g = hire(rich(5), { physio: 3 })
    const own = squadOf(g, g.userTeamId)[3]
    const other = squadOf(g, userLeague(g).teamIds.find((id) => id !== g.userTeamId)!)[3]
    let ownSum = 0
    let otherSum = 0
    for (let seed = 0; seed < 60; seed++) {
      const s = structuredClone(g)
      applyCards(s, [{ minute: 10, type: 'injury', side: 'home', playerId: own.id, score: [0, 0] }], createRng(seed))
      applyCards(s, [{ minute: 10, type: 'injury', side: 'away', playerId: other.id, score: [0, 0] }], createRng(seed))
      ownSum += s.players[own.id].injuredMatches
      otherSum += s.players[other.id].injuredMatches
    }
    expect(ownSum).toBeLessThan(otherSum * 0.75)
  })

  it('Torwarttrainer entwickelt Torhüter', () => {
    const g = hire(rich(6), { torwart: 3 })
    const keeper = squadOf(g, g.userTeamId).find((p) => p.position === 'TW')!
    keeper.potential = keeper.strength + 10
    keeper.age = 24
    const start = keeper.strength
    const rng = createRng(3)
    for (let i = 0; i < 40; i++) keeperTraining(g, rng)
    expect(g.players[keeper.id].strength).toBeGreaterThan(start)
    const none = rich(6)
    expect(keeperTraining(none, createRng(1))).toEqual([])
  })

  it('Chefscout: mehr Aufträge, schnellere Berichte, engere Schätzung', () => {
    const base = rich(7)
    const g = hire(base, { scout: 2 })
    const targets = foreign(g).filter((p) => !potentialView(g, p).exact)
    let s = g
    for (const p of targets.slice(0, MAX_SCOUTS + 2)) {
      const r = startScouting(s, p.id)
      expect(r.outcome).toBe('angenommen')
      s = r.state
    }
    expect(s.scouting[targets[0].id].readyAt).toBe(s.season.played + SCOUT_DURATION - 1)
    for (const p of targets.slice(0, 20)) {
      const wide = potentialView(base, p)
      const narrow = potentialView(g, p)
      expect(narrow.hi - narrow.lo).toBeLessThanOrEqual(wide.hi - wide.lo)
      expect(narrow.hi - narrow.lo).toBeLessThanOrEqual(2 * (ESTIMATE_HALF_WIDTH - 4))
      expect(p.potential).toBeGreaterThanOrEqual(narrow.lo)
      expect(p.potential).toBeLessThanOrEqual(narrow.hi)
    }
  })

  it('beim Jobwechsel bleibt der Stab beim alten Verein', () => {
    const g = hire(rich(8), { co: 1 })
    g.seasonEnded = true
    const target = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    g.jobOffers = [{ teamId: target, text: '' }]
    expect(acceptJob(g, target).staff).toEqual({})
  })
})

import { describe, expect, it } from 'vitest'
import {
  ESTIMATE_HALF_WIDTH,
  knowsPotential,
  MAX_SCOUTS,
  potentialText,
  potentialView,
  SCOUT_DURATION,
  scoutFee,
  startScouting,
} from './scouting'
import { squadOf, teamById, userLeague } from './season'
import { makeCareer, playRound } from './testkit'
import { youthSquad } from './youth'
import type { GameState } from '../types'

/** junge Spieler anderer Vereine der eigenen Liga */
function foreignYoung(g: GameState) {
  return userLeague(g)
    .teamIds.filter((id) => id !== g.userTeamId)
    .flatMap((id) => squadOf(g, id))
    .filter((p) => p.age < 29)
}

describe('Potenzial', () => {
  it('eigene Spieler und U19: genau bekannt', () => {
    const g = makeCareer(1, 8)
    for (const p of [...squadOf(g, g.userTeamId), ...youthSquad(g)]) {
      const v = potentialView(g, p)
      expect(v.exact).toBe(true)
      expect(v.value).toBe(p.potential)
      expect(potentialText(v)).toBe(`${p.potential}`)
    }
  })

  it('fremde Spieler: feste Spanne, die den wahren Wert enthält', () => {
    const g = makeCareer(1, 8)
    for (const p of foreignYoung(g)) {
      const v = potentialView(g, p)
      expect(v.exact).toBe(false)
      expect(v.lo).toBeLessThanOrEqual(p.potential)
      expect(v.hi).toBeGreaterThanOrEqual(p.potential)
      expect(v.lo).toBeGreaterThanOrEqual(p.strength)
      expect(v.hi - v.lo).toBeLessThanOrEqual(2 * ESTIMATE_HALF_WIDTH)
      expect(potentialView(g, p)).toEqual(v)
      expect(potentialText(v)).toMatch(/^\d+–\d+$/)
    }
  })
})

describe('Scouting', () => {
  it('Bericht nach zwei Spieltagen, kostet Geld, Meldung kommt', () => {
    let g = makeCareer(2, 8)
    const p = foreignYoung(g)[0]
    const before = teamById(g, g.userTeamId).balance
    const r = startScouting(g, p.id)
    expect(r.outcome).toBe('angenommen')
    g = r.state
    expect(teamById(g, g.userTeamId).balance).toBe(before - scoutFee(g))
    expect(g.ledger.some((e) => e.kind === 'scouting')).toBe(true)
    expect(knowsPotential(g, p)).toBe(false)
    expect(potentialView(g, p).pendingAt).toBe(SCOUT_DURATION)
    // doppelt geht nicht
    expect(startScouting(g, p.id).outcome).toBe('fehler')
    for (let i = 0; i < SCOUT_DURATION; i++) g = playRound(g)
    expect(knowsPotential(g, g.players[p.id])).toBe(true)
    expect(potentialView(g, g.players[p.id]).exact).toBe(true)
    expect(g.news.some((n) => n.text.startsWith(`Scout-Bericht ${p.firstName} ${p.lastName}`))).toBe(true)
  })

  it(`höchstens ${MAX_SCOUTS} Aufträge gleichzeitig`, () => {
    let g = makeCareer(2, 8)
    teamById(g, g.userTeamId).balance = 1_000_000
    const targets = foreignYoung(g).slice(0, MAX_SCOUTS + 1)
    for (const p of targets.slice(0, MAX_SCOUTS)) g = startScouting(g, p.id).state
    const r = startScouting(g, targets[MAX_SCOUTS].id)
    expect(r.outcome).toBe('fehler')
  })

  it('eigene Spieler muss man nicht scouten', () => {
    const g = makeCareer(2, 8)
    expect(startScouting(g, squadOf(g, g.userTeamId)[0].id).outcome).toBe('fehler')
  })
})

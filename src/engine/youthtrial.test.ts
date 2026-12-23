import { describe, expect, it } from 'vitest'
import { academyCapacity, academyLevel } from './academy'
import { teamById } from './query'
import { playMatchday } from './season'
import { makeCareer } from './testkit'
import type { GameState } from '../types'
import {
  createTrial,
  freeYouthPlaces,
  groupOfAge,
  openTrial,
  signTrial,
  snatchChance,
  TRIAL_DEADLINE,
  TRIAL_SPREAD,
  trialBlocker,
  trialBonus,
  trialMatchday,
  YOUTH_MIN_GROUP,
  youthIdOf,
  youthSquad,
} from './youth'

/** Platz in der Akademie schaffen und Geld geben */
function roomy(g: GameState): GameState {
  const s = structuredClone(g)
  teamById(s, s.userTeamId).balance = 50_000_000
  for (const p of youthSquad(s).slice(0, 10)) delete s.players[p.id]
  return s
}

describe('Sichtungstag', () => {
  it('Kandidaten: 13 bis 16 Jahre, Potenzial als Spanne um den wahren Wert', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const g = makeCareer(seed, 4)
      const t = g.youthTrial!
      expect(t.season).toBe(g.season.number)
      expect(t.deadline).toBe(TRIAL_DEADLINE)
      expect(t.signed).toEqual([])
      expect(t.lost).toEqual([])
      for (const c of t.candidates) {
        expect(c.player.age).toBeGreaterThanOrEqual(13)
        expect(c.player.age).toBeLessThanOrEqual(16)
        expect(c.player.teamId).toBeNull()
        // Kandidaten gehören noch nicht zum Spiel
        expect(g.players[c.player.id]).toBeUndefined()
        expect(c.potLo).toBeLessThanOrEqual(c.player.potential)
        expect(c.potHi).toBeGreaterThanOrEqual(c.player.potential)
        expect(c.potHi - c.potLo).toBeLessThanOrEqual(3 * TRIAL_SPREAD[g.youthScout] + 1)
        expect(c.bonus).toBeGreaterThanOrEqual(250)
      }
      // nach Potenzial sortiert
      const mid = t.candidates.map((c) => c.potLo + c.potHi)
      expect([...mid].sort((a, b) => b - a)).toEqual(mid)
    }
  })

  it('besseres Jugendscouting: mehr Kandidaten, genauere Schätzung', () => {
    expect(TRIAL_SPREAD[3]).toBeLessThan(TRIAL_SPREAD[0])
    const trial = (scout: number) => {
      const g = structuredClone(makeCareer(3, 4))
      g.youthScout = scout
      return createTrial(g, { next: (prefix) => `${prefix}${g.nextId++}` })
    }
    const width = (t: ReturnType<typeof trial>) => t.candidates.reduce((s, c) => s + c.potHi - c.potLo, 0) / t.candidates.length
    const low = trial(0)
    const high = trial(3)
    expect(high.candidates.length).toBe(low.candidates.length + 6)
    expect(width(high)).toBeLessThan(width(low))
    expect(width(high)).toBeLessThanOrEqual(2 * TRIAL_SPREAD[3] + 1)
  })

  it('umworbene Talente kosten mehr und sind schneller weg', () => {
    const club = { economy: 2_000_000 }
    expect(trialBonus(club, 70, true)).toBeGreaterThan(trialBonus(club, 70, false))
    expect(trialBonus(club, 75, false)).toBeGreaterThan(trialBonus(club, 55, false))
    const g = makeCareer(1, 4)
    const c = g.youthTrial!.candidates[0]
    expect(snatchChance({ ...c, rival: 'FC X' })).toBeGreaterThan(snatchChance({ ...c, rival: undefined }))
  })

  it('Zusagen: Förderprämie, Talent kommt in seinen Jahrgang', () => {
    const g = roomy(makeCareer(2, 4))
    const before = teamById(g, g.userTeamId).balance
    const c = g.youthTrial!.candidates[0]
    const r = signTrial(g, 0)
    expect(r.outcome).toBe('angenommen')
    const p = r.state.players[c.player.id]
    expect(p.teamId).toBe(youthIdOf(g.userTeamId, groupOfAge(p.age)))
    expect(teamById(r.state, r.state.userTeamId).balance).toBe(before - c.bonus)
    expect(r.state.ledger.at(-1)).toMatchObject({ kind: 'akademie', amount: -c.bonus })
    expect(r.state.youthTrial!.candidates).toHaveLength(g.youthTrial!.candidates.length - 1)
    expect(r.state.youthTrial!.signed).toHaveLength(1)
    expect(youthSquad(r.state)).toHaveLength(youthSquad(g).length + 1)
    // das Original bleibt unverändert
    expect(g.players[c.player.id]).toBeUndefined()
  })

  it('nicht ohne Platz, nicht ohne Geld, nicht nach der Frist', () => {
    const full = structuredClone(makeCareer(2, 4))
    teamById(full, full.userTeamId).balance = 50_000_000
    const cap = academyCapacity(academyLevel(full))
    let s = full
    while (freeYouthPlaces(s) > 0 && openTrial(s)) s = signTrial(s, 0).state
    if (openTrial(s)) {
      expect(youthSquad(s).length).toBeGreaterThanOrEqual(cap)
      expect(trialBlocker(s, 0)).toContain('voll')
      expect(signTrial(s, 0).outcome).toBe('fehler')
    }
    const poor = roomy(makeCareer(2, 4))
    teamById(poor, poor.userTeamId).balance = 0
    expect(trialBlocker(poor, 0)).toContain('Geld')
    const late = roomy(makeCareer(2, 4))
    late.season.played = TRIAL_DEADLINE
    expect(openTrial(late)).toBeNull()
    expect(signTrial(late, 0).outcome).toBe('fehler')
  })

  it('andere Vereine schnappen zu, nach der Frist sind alle weg und der Breitensport füllt auf', () => {
    let g = structuredClone(makeCareer(4, 2))
    const total = g.youthTrial!.candidates.length
    expect(total).toBeGreaterThan(0)
    // U15 ausdünnen: nach der Frist füllen Kinder aus dem Breitensport auf
    for (const p of youthSquad(g, 'U15').slice(5)) delete g.players[p.id]
    // Pokalrunden zählen nicht: bis zum 3. Ligaspieltag spielen
    while (g.season.played < TRIAL_DEADLINE) g = playMatchday(g)
    const t = g.youthTrial!
    expect(t.candidates).toHaveLength(0)
    expect(t.lost).toHaveLength(total)
    for (const l of t.lost) expect(l.club.length).toBeGreaterThan(0)
    expect(g.news.some((n) => n.text.startsWith('Der Sichtungstag ist vorbei'))).toBe(true)
    expect(openTrial(g)).toBeNull()
    expect(t.closed).toBe(true)
    expect(youthSquad(g, 'U15').length).toBeGreaterThanOrEqual(YOUTH_MIN_GROUP)
    expect(g.news.some((n) => n.text.includes('Breitensport'))).toBe(true)
    // nur einmal
    const before = youthSquad(g).length
    g = playMatchday(g)
    expect(youthSquad(g).length).toBeLessThanOrEqual(before)
  })

  it('Wegschnappen ist reproduzierbar und lässt den Spielverlauf unberührt', () => {
    const a = makeCareer(5, 3)
    const b = structuredClone(a)
    b.youthTrial!.candidates = []
    const ra = playMatchday(a)
    const rb = playMatchday(b)
    // gleiche Ergebnisse, egal ob Kandidaten da sind
    const res = (s: GameState) => s.leagues.flatMap((l) => l.matchdays.flat().map((m) => (m.result ? `${m.result.homeGoals}:${m.result.awayGoals}` : '')))
    expect(res(ra)).toEqual(res(rb))
    // gleiches Wegschnappen bei gleichem Stand
    const x = structuredClone(a)
    const y = structuredClone(a)
    x.season.played = 1
    y.season.played = 1
    trialMatchday(x)
    trialMatchday(y)
    expect(x.youthTrial).toEqual(y.youthTrial)
  })
})

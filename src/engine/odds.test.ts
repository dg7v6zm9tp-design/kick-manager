import { describe, expect, it } from 'vitest'
import { addRuns, emptyTally, matchOdds, nextMatchOddsInput, oddsOf, percents, type OddsInput } from './odds'
import { advance, createMatch, runToEnd } from './match'
import { matchSeed, nextMatchFor } from './season'
import { finishSeason, makeCareer, makeSide, makeSquad } from './testkit'

const RUNS = 200

function duel(home: number, away: number, knockout = false): OddsInput {
  const start = createMatch(makeSide('h', makeSquad('h', home)), makeSide('a', makeSquad('a', away)), 11, { knockout })
  return { start, side: 'home', seed: 5 }
}

describe('Siegchance', () => {
  it('Anteile ergeben zusammen 1, die Ausgangslage bleibt unverändert', () => {
    const input = duel(60, 60)
    const before = JSON.stringify(input.start)
    const o = matchOdds(input, RUNS)
    expect(o.runs).toBe(RUNS)
    expect(o.win + o.draw + o.loss).toBeCloseTo(1, 10)
    expect(o.win).toBeGreaterThan(0.2)
    expect(o.draw).toBeGreaterThan(0.1)
    expect(o.loss).toBeGreaterThan(0.1)
    expect(JSON.stringify(input.start)).toBe(before)
    expect(o.knockout).toBe(false)
  })

  it('gleiche Lage, gleiche Prognose – auch in Häppchen gerechnet', () => {
    const input = duel(62, 58)
    const whole = matchOdds(input, RUNS)
    const tally = emptyTally()
    for (let from = 0; from < RUNS; from += 30) addRuns(input, tally, from, Math.min(30, RUNS - from))
    expect(oddsOf(tally, false)).toEqual(whole)
    expect(matchOdds(input, RUNS)).toEqual(whole)
  })

  it('das stärkere Team ist Favorit, Heimvorteil zählt, aus Sicht des Gastes gespiegelt', () => {
    const strong = matchOdds(duel(70, 55), RUNS)
    expect(strong.win).toBeGreaterThan(0.6)
    expect(strong.win).toBeGreaterThan(strong.loss * 3)
    expect(strong.goals[0]).toBeGreaterThan(strong.goals[1])
    const evenInput = duel(60, 60)
    const even = matchOdds(evenInput, RUNS)
    expect(even.win).toBeGreaterThan(even.loss)
    // dieselbe Partie aus Sicht des Gastes
    const guest = matchOdds({ ...evenInput, side: 'away' }, RUNS)
    expect(guest.win).toBeCloseTo(even.loss, 10)
    expect(guest.loss).toBeCloseTo(even.win, 10)
  })

  it('live: wer kurz vor Schluss klar führt, gewinnt fast sicher', () => {
    const input = duel(60, 60)
    const st = structuredClone(input.start)
    while (st.minute < 85) advance(st)
    st.score = [3, 0]
    const o = matchOdds({ ...input, start: st }, RUNS)
    expect(o.win).toBeGreaterThan(0.97)
    expect(o.goals[0]).toBeGreaterThanOrEqual(3)
    // nach dem Abpfiff steht der Ausgang fest
    const end = runToEnd(structuredClone(st))
    const done = matchOdds({ ...input, start: end }, 20)
    const own = end.score[0] - end.score[1]
    expect(own > 0 ? done.win : own === 0 ? done.draw : done.loss).toBe(1)
  })

  it('K.-o.-Spiel: Weiterkommen, Verlängerung zählt als Remis der regulären Spielzeit', () => {
    const o = matchOdds(duel(64, 58, true), RUNS)
    expect(o.knockout).toBe(true)
    expect(o.draw).toBeCloseTo(o.extra, 10)
    expect(o.advance).toBeGreaterThan(o.win)
    expect(o.advance).toBeLessThan(1)
    expect(o.advance).toBeGreaterThan(0.5)
  })

  it('Prozente ergeben immer genau 100', () => {
    expect(percents([1 / 3, 1 / 3, 1 / 3])).toEqual([34, 33, 33])
    expect(percents([0.455, 0.27, 0.275]).reduce((a, b) => a + b, 0)).toBe(100)
    expect(percents([1, 0, 0])).toEqual([100, 0, 0])
  })
})

describe('Nächstes eigenes Spiel', () => {
  it('baut die Partie wie beim Anpfiff, mit eigenem Seed für die Prognose', () => {
    const g = makeCareer(4, 8, 2)
    const input = nextMatchOddsInput(g)!
    const m = nextMatchFor(g, g.userTeamId)!
    expect(input.side).toBe(m.homeId === g.userTeamId ? 'home' : 'away')
    expect(input.start[input.side].teamId).toBe(g.userTeamId)
    expect(input.start.minute).toBe(0)
    expect(input.seed).not.toBe(matchSeed(g, m))
    const o = matchOdds(input, 100)
    expect(o.win + o.draw + o.loss).toBeCloseTo(1, 10)
  })

  it('eine bessere Mannschaft hebt die eigene Chance', () => {
    const g = makeCareer(4, 8, 2)
    const base = matchOdds(nextMatchOddsInput(g)!, RUNS)
    const better = structuredClone(g)
    for (const p of Object.values(better.players)) if (p.teamId === g.userTeamId) p.strength += 12
    const boosted = matchOdds(nextMatchOddsInput(better)!, RUNS)
    expect(boosted.win).toBeGreaterThan(base.win + 0.1)
  })

  it('keine Prognose nach Saisonende oder ohne Verein', () => {
    const end = finishSeason(makeCareer(4, 8, 2))
    expect(nextMatchOddsInput(end)).toBeNull()
    const jobless = structuredClone(makeCareer(4, 8, 2))
    jobless.gameOver = true
    expect(nextMatchOddsInput(jobless)).toBeNull()
  })
})

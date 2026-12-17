// Prüft, dass Aufstellung und Taktik sich messbar auf Ergebnisse auswirken.
import { describe, expect, it } from 'vitest'
import { FORMATIONS } from '../data/formations'
import { autoLineup, chooseBench } from './lineup'
import { createMatch, runToEnd, type MatchSide } from './match'
import { createRng } from './rng'
import { BALANCED, makeSide, makeSquad } from './testkit'

function points(sideA: () => MatchSide, sideB: () => MatchSide, n = 600) {
  const rng = createRng(42)
  let pts = 0
  let gf = 0
  let ga = 0
  for (let k = 0; k < n; k++) {
    const home = k % 2 === 0
    const st = runToEnd(createMatch(home ? sideA() : sideB(), home ? sideB() : sideA(), rng.int(0, 0xffffffff)))
    const [a, b] = home ? st.score : [st.score[1], st.score[0]]
    gf += a
    ga += b
    pts += a > b ? 3 : a === b ? 1 : 0
  }
  return { ppg: pts / n, gf: gf / n, ga: ga / n }
}

describe('Aufstellung und Taktik wirken sich aus', () => {
  const squadA = makeSquad('a', 70)
  const squadB = makeSquad('b', 70)
  const opponent = () => makeSide('b', squadB)

  it('Spieler auf falschen Positionen kosten Punkte', () => {
    const best = () => makeSide('a', squadA)
    const bad = (): MatchSide => {
      // Stürmer in die Abwehr, Verteidiger in den Sturm
      const lineup = autoLineup(squadA, '4-4-2')
      const slots = FORMATIONS['4-4-2']
      const defenders = lineup.filter((_, i) => slots[i].pos === 'IV')
      const strikers = lineup.filter((_, i) => slots[i].pos === 'ST')
      const swapped = lineup.map((id, i) => {
        if (slots[i].pos === 'IV') return strikers[defenders.indexOf(id)] ?? id
        if (slots[i].pos === 'ST') return defenders[strikers.indexOf(id)] ?? id
        return id
      })
      return { teamId: 'a', tactics: BALANCED, lineup: swapped, bench: chooseBench(squadA, swapped), players: squadA }
    }
    const good = points(best, opponent)
    const poor = points(bad, opponent)
    expect(good.ppg).toBeGreaterThan(poor.ppg + 0.2)
  })

  it('defensive Ausrichtung kassiert weniger Gegentore', () => {
    const defensive = points(() => makeSide('a', squadA, { formation: '5-3-2', style: 'defensiv', pressing: 'niedrig' }), opponent)
    const offensive = points(() => makeSide('a', squadA, { formation: '4-3-3', style: 'offensiv', pressing: 'hoch' }), opponent)
    expect(defensive.ga).toBeLessThan(offensive.ga)
    expect(offensive.gf).toBeGreaterThan(defensive.gf)
  })
})

import { describe, expect, it } from 'vitest'
import { COMMENTARY } from '../data/commentary'
import type { MatchEvent, MatchEventType } from '../types'
import { buildTicker, type TickerContext } from './commentary'
import { createMatch, runToEnd } from './match'
import { makeSide, makeSquad } from './testkit'

const ctx: TickerContext = {
  home: 'Waldbach',
  away: 'Rotenfels',
  stadium: 'Waldbacher Arena',
  round: 'Spieltag 3',
  name: (id) => (id ? `Spieler-${id}` : 'Unbekannt'),
}

describe('Tickertexte', () => {
  it('hat mindestens 10 Varianten pro Ereignistyp', () => {
    for (const [type, list] of Object.entries(COMMENTARY)) {
      expect(list.length, type).toBeGreaterThanOrEqual(10)
      expect(new Set(list).size, type).toBe(list.length)
    }
  })

  it('ersetzt alle Platzhalter', () => {
    const st = runToEnd(createMatch(makeSide('h', makeSquad('h', 70)), makeSide('a', makeSquad('a', 70)), 4))
    const lines = buildTicker(st.events, ctx, 4)
    expect(lines).toHaveLength(st.events.length)
    for (const l of lines) expect(l).not.toMatch(/\{\w+\}/)
  })

  it('wiederholt keine Variante, solange es unbenutzte gibt', () => {
    const types: MatchEventType[] = ['goal', 'miss', 'save', 'yellow', 'sub']
    for (const type of types) {
      const n = COMMENTARY[type].length
      const events: MatchEvent[] = Array.from({ length: n }, (_, i) => ({ minute: i + 1, type, side: 'home', playerId: 'x', score: [0, 0] }))
      const lines = buildTicker(events, { ...ctx, name: () => 'X' }, 9)
      expect(new Set(lines).size, type).toBe(n)
    }
  })

  it('ist deterministisch', () => {
    const events: MatchEvent[] = [
      { minute: 0, type: 'kickoff', side: null, score: [0, 0] },
      { minute: 12, type: 'goal', side: 'home', playerId: 'a', assistId: 'b', score: [1, 0] },
    ]
    expect(buildTicker(events, ctx, 'seed')).toEqual(buildTicker(events, ctx, 'seed'))
    expect(buildTicker(events, ctx, 'seed')[1]).toContain('1:0')
    expect(buildTicker(events, ctx, 'seed')[1]).toContain('Spieler-b')
  })
})

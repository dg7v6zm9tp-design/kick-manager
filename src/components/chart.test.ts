import { describe, expect, it } from 'vitest'
import { moneyTick, niceTicks, shortSeason } from './chart'

describe('Diagrammhilfen', () => {
  it('wählt runde Teilstriche, die den Bereich abdecken', () => {
    expect(niceTicks(52, 78)).toEqual([50, 60, 70, 80])
    expect(niceTicks(0, 2_300_000)).toEqual([0, 1_000_000, 2_000_000, 3_000_000])
    expect(niceTicks(60, 61)).toEqual([60, 60.5, 61])
    for (const [lo, hi] of [[3, 97], [40, 44], [0, 900], [0, 12_345_678]]) {
      const t = niceTicks(lo, hi)
      expect(t[0]).toBeLessThanOrEqual(lo)
      expect(t.at(-1)).toBeGreaterThanOrEqual(hi)
      expect(t.length).toBeGreaterThanOrEqual(2)
      expect(t.length).toBeLessThanOrEqual(7)
    }
    // leerer Bereich wird aufgespannt
    expect(niceTicks(50, 50).length).toBeGreaterThanOrEqual(2)
  })

  it('kürzt Geldbeträge und Saisons', () => {
    expect(moneyTick(0)).toBe('0')
    expect(moneyTick(800)).toBe('800')
    expect(moneyTick(250_000)).toBe('250 Tsd.')
    expect(moneyTick(2_500_000)).toBe('2,5 Mio.')
    expect(shortSeason('2025/26')).toBe('25/26')
    expect(shortSeason('jetzt')).toBe('jetzt')
  })
})

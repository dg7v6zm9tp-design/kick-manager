import { describe, expect, it } from 'vitest'
import { formatMoney, formatPrice, marketValue, roundMoney, salaryFor } from './value'

describe('Marktwert', () => {
  it('steigt mit der Stärke', () => {
    expect(marketValue(80, 26)).toBeGreaterThan(marketValue(70, 26))
    expect(marketValue(70, 26)).toBeGreaterThan(marketValue(60, 26))
  })

  it('fällt bei älteren Spielern', () => {
    expect(marketValue(75, 26)).toBeGreaterThan(marketValue(75, 31))
    expect(marketValue(75, 31)).toBeGreaterThan(marketValue(75, 35))
  })

  it('bewertet Potenzial junger Spieler', () => {
    expect(marketValue(65, 19, 85)).toBeGreaterThan(marketValue(65, 19, 66))
  })

  it('liegt in realistischen Größenordnungen je Spielklasse', () => {
    expect(marketValue(85, 26)).toBeGreaterThan(40_000_000)
    expect(marketValue(85, 26)).toBeLessThan(120_000_000)
    expect(marketValue(52, 26)).toBeLessThan(1_000_000)
    expect(marketValue(28, 26)).toBeLessThan(20_000)
  })

  it('ist nie null oder negativ', () => {
    expect(marketValue(1, 36)).toBeGreaterThan(0)
  })
})

describe('Gehalt und Geld', () => {
  it('Gehalt steigt mit der Stärke', () => {
    expect(salaryFor(80, 26)).toBeGreaterThan(salaryFor(60, 26))
    expect(salaryFor(20, 20)).toBeGreaterThanOrEqual(1_000)
    expect(salaryFor(20, 20)).toBeLessThan(10_000)
    expect(salaryFor(85, 26)).toBeGreaterThan(1_000_000)
  })

  it('rundet auf glatte Beträge', () => {
    expect(roundMoney(1_234_567)).toBe(1_250_000)
    expect(roundMoney(123_456)).toBe(120_000)
    expect(roundMoney(12_345)).toBe(12_500)
    expect(roundMoney(-5)).toBe(0)
  })

  it('formatiert Beträge deutsch', () => {
    expect(formatMoney(1_250_000)).toBe('1,25 Mio. €')
    expect(formatMoney(450_000)).toBe('450 Tsd. €')
    expect(formatMoney(-2_000_000)).toBe('−2 Mio. €')
  })
})

describe('formatPrice', () => {
  it('zeigt Cent nur, wenn nötig', () => {
    expect(formatPrice(6)).toBe('6 €')
    expect(formatPrice(9.5)).toBe('9,50 €')
  })
})

import { describe, expect, it } from 'vitest'
import { createRng, hashSeed } from './rng'

describe('rng', () => {
  it('liefert bei gleichem Seed die gleichen Zahlen', () => {
    const a = createRng(42)
    const b = createRng(42)
    const seqA = Array.from({ length: 50 }, () => a.random())
    const seqB = Array.from({ length: 50 }, () => b.random())
    expect(seqA).toEqual(seqB)
  })

  it('liefert bei unterschiedlichem Seed andere Zahlen', () => {
    const a = createRng(1)
    const b = createRng(2)
    expect(a.random()).not.toEqual(b.random())
  })

  it('akzeptiert Text als Seed', () => {
    expect(createRng('kick').random()).toEqual(createRng('kick').random())
    expect(hashSeed('kick')).not.toEqual(hashSeed('manager'))
  })

  it('random() liegt in [0, 1)', () => {
    const r = createRng(7)
    for (let i = 0; i < 10000; i++) {
      const x = r.random()
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })

  it('int(min,max) bleibt in den Grenzen und trifft beide Enden', () => {
    const r = createRng(3)
    const seen = new Set<number>()
    for (let i = 0; i < 2000; i++) {
      const x = r.int(1, 6)
      expect(Number.isInteger(x)).toBe(true)
      expect(x).toBeGreaterThanOrEqual(1)
      expect(x).toBeLessThanOrEqual(6)
      seen.add(x)
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('int() ist annähernd gleichverteilt', () => {
    const r = createRng(11)
    const counts = [0, 0, 0, 0]
    for (let i = 0; i < 40000; i++) counts[r.int(0, 3)]++
    for (const c of counts) expect(c).toBeGreaterThan(9500)
  })

  it('pick() wählt nur Elemente aus dem Array', () => {
    const r = createRng(5)
    const items = ['TW', 'IV', 'ST'] as const
    for (let i = 0; i < 100; i++) expect(items).toContain(r.pick(items))
    expect(() => r.pick([])).toThrow()
  })

  it('Zustand lässt sich speichern und fortsetzen', () => {
    const a = createRng(99)
    a.random()
    a.random()
    const saved = a.getState()
    const next = a.random()
    const b = createRng(saved)
    expect(b.random()).toEqual(next)
  })

  it('weighted() bevorzugt schwere Elemente', () => {
    const r = createRng(8)
    let heavy = 0
    for (let i = 0; i < 1000; i++) if (r.weighted(['a', 'b'], (x) => (x === 'a' ? 9 : 1)) === 'a') heavy++
    expect(heavy).toBeGreaterThan(850)
  })

  it('shuffle() behält alle Elemente', () => {
    const r = createRng(4)
    const arr = [1, 2, 3, 4, 5, 6, 7, 8]
    expect(r.shuffle(arr).sort()).toEqual(arr)
  })

  it('normal() hat ungefähr den gewünschten Mittelwert', () => {
    const r = createRng(12)
    let sum = 0
    for (let i = 0; i < 5000; i++) sum += r.normal(10, 2)
    expect(sum / 5000).toBeGreaterThan(9.8)
    expect(sum / 5000).toBeLessThan(10.2)
  })
})

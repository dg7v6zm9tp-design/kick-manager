/**
 * Seedbarer Zufallsgenerator (mulberry32).
 * Der komplette Zustand ist eine einzige 32-Bit-Zahl und lässt sich
 * speichern und wiederherstellen – Spiele bleiben so reproduzierbar.
 */
export interface Rng {
  /** Gleitkommazahl in [0, 1) */
  random(): number
  /** Ganzzahl in [min, max] (beide inklusive) */
  int(min: number, max: number): number
  /** Zufälliges Element eines nicht-leeren Arrays */
  pick<T>(array: readonly T[]): T
  /** true mit Wahrscheinlichkeit p */
  chance(p: number): boolean
  /** Normalverteilte Zahl (Box-Muller) */
  normal(mean?: number, sd?: number): number
  /** Element nach Gewichten wählen */
  weighted<T>(items: readonly T[], weight: (item: T) => number): T
  /** Neue Liste in zufälliger Reihenfolge */
  shuffle<T>(array: readonly T[]): T[]
  /** Aktueller interner Zustand (zum Speichern) */
  getState(): number
}

/** Macht aus einem beliebigen String einen 32-Bit-Seed. */
export function hashSeed(text: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

export function createRng(seed: number | string): Rng {
  let state = (typeof seed === 'string' ? hashSeed(seed) : seed) >>> 0

  const random = (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  const int = (min: number, max: number): number => {
    if (max < min) throw new Error(`int(): max (${max}) < min (${min})`)
    return min + Math.floor(random() * (max - min + 1))
  }

  const pick = <T,>(array: readonly T[]): T => {
    if (array.length === 0) throw new Error('pick(): leeres Array')
    return array[Math.floor(random() * array.length)]
  }

  const normal = (mean = 0, sd = 1): number => {
    const u = 1 - random()
    const v = random()
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
  }

  const weighted = <T,>(items: readonly T[], weight: (item: T) => number): T => {
    if (items.length === 0) throw new Error('weighted(): leeres Array')
    const weights = items.map((it) => Math.max(0, weight(it)))
    const total = weights.reduce((a, b) => a + b, 0)
    if (total <= 0) return pick(items)
    let r = random() * total
    for (let i = 0; i < items.length; i++) {
      r -= weights[i]
      if (r < 0) return items[i]
    }
    return items[items.length - 1]
  }

  const shuffle = <T,>(array: readonly T[]): T[] => {
    const out = array.slice()
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }

  return {
    random,
    int,
    pick,
    chance: (p) => random() < p,
    normal,
    weighted,
    shuffle,
    getState: () => state,
  }
}

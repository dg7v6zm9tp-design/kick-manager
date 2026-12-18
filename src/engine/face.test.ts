import { describe, expect, it } from 'vitest'
import { faceOf, mixColor, SKIN_TONES, type Face } from './face'

const person = (id: string, age = 25, firstName = 'Jonas', lastName = 'Berger') => ({ id, firstName, lastName, age })
const many = (n: number, age = 25): Face[] => Array.from({ length: n }, (_, i) => faceOf(person(`p${i}`, age, `Vor${i}`, `Nach${i}`)))

describe('Gesichter', () => {
  it('ist für denselben Spieler immer gleich', () => {
    expect(faceOf(person('p7'))).toEqual(faceOf(person('p7')))
  })

  it('unterscheidet sich nach ID und Name', () => {
    const a = faceOf(person('p7'))
    expect(faceOf(person('p8'))).not.toEqual(a)
    expect(faceOf(person('p7', 25, 'Lukas'))).not.toEqual(a)
  })

  it('verteilt Merkmale breit', () => {
    const faces = many(600)
    const count = <K extends keyof Face>(key: K) => new Set(faces.map((f) => f[key])).size
    expect(count('skin')).toBe(SKIN_TONES.length)
    expect(count('hair')).toBeGreaterThanOrEqual(10)
    expect(count('head')).toBe(5)
    expect(count('eyes')).toBe(4)
    expect(count('nose')).toBe(4)
    expect(count('mouth')).toBe(4)
    expect(count('beard')).toBe(6)
    expect(count('hairColor')).toBeGreaterThanOrEqual(7)
    // kein Merkmal dominiert: jede Frisur höchstens ein Drittel
    const byHair = new Map<string, number>()
    for (const f of faces) byHair.set(f.hair, (byHair.get(f.hair) ?? 0) + 1)
    expect(Math.max(...byHair.values())).toBeLessThan(faces.length / 3)
    // praktisch keine zwei Gesichter gleich
    expect(new Set(faces.map((f) => JSON.stringify(f))).size).toBeGreaterThan(590)
  })

  it('hält die Grundzüge über die Jahre fest', () => {
    for (let i = 0; i < 50; i++) {
      const young = faceOf(person(`p${i}`, 19))
      const old = faceOf(person(`p${i}`, 34))
      expect(old.skin).toBe(young.skin)
      expect(old.head).toBe(young.head)
      expect(old.eyes).toBe(young.eyes)
      expect(old.eyeColor).toBe(young.eyeColor)
      expect(old.nose).toBe(young.nose)
      expect(old.hair).toBe(young.hair)
    }
  })

  it('lässt Jugendlichen keinen Bart und mit 18 höchstens Stoppeln wachsen', () => {
    for (const f of many(300, 16)) expect(f.beard).toBe('kein')
    for (const f of many(300, 17)) expect(f.beard).toBe('kein')
    for (const f of many(300, 18)) expect(['kein', 'stoppeln']).toContain(f.beard)
    expect(many(300, 25).some((f) => f.beard === 'voll')).toBe(true)
  })

  it('rasiert Jugendlichen keine Glatze', () => {
    for (const f of many(400, 17)) expect(f.hair).not.toBe('glatze')
    expect(many(400, 27).some((f) => f.hair === 'glatze')).toBe(true)
  })

  it('lässt Ältere ergrauen, Haare zurückweichen und Falten bekommen', () => {
    const young = many(300, 22)
    const old = many(300, 36)
    expect(young.every((f) => f.grey === 0 && f.recede === 0 && f.wrinkles === 0)).toBe(true)
    expect(old.filter((f) => f.grey > 0).length).toBeGreaterThan(100)
    expect(old.some((f) => f.recede === 2)).toBe(true)
    expect(old.every((f) => f.wrinkles === 2)).toBe(true)
    expect(faceOf(person('x', 31)).wrinkles).toBe(1)
  })

  it('ergraut allmählich', () => {
    for (let i = 0; i < 100; i++) {
      const greys = [28, 30, 32, 34, 36].map((age) => faceOf(person(`p${i}`, age)).grey)
      for (let k = 1; k < greys.length; k++) expect(greys[k]).toBeGreaterThanOrEqual(greys[k - 1])
    }
  })

  it('weist Geheimratsecken nur Frisuren mit Haaransatz zu', () => {
    for (const f of many(400, 36)) {
      if (['glatze', 'afro', 'lang', 'dutt', 'zoepfe'].includes(f.hair)) expect(f.recede).toBe(0)
    }
  })

  it('mischt Farben', () => {
    expect(mixColor('#000000', '#ffffff', 0)).toBe('#000000')
    expect(mixColor('#000000', '#ffffff', 1)).toBe('#ffffff')
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080')
  })
})

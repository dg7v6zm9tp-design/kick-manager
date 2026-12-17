import { describe, expect, it } from 'vitest'
import { createIdSource, estimatedPayroll, generateFreeAgents, generateSchedule, generateSquad, setupTeam, SQUAD_SIZE } from './generator'
import { positionGroup } from './lineup'
import { createRng } from './rng'

const squad = (seed: number, base = 60) => generateSquad(createRng(seed), createIdSource(), 'x', base)

describe('generateSquad', () => {
  it('erzeugt 22 Spieler für den Verein', () => {
    const players = squad(1)
    expect(players).toHaveLength(SQUAD_SIZE)
    for (const p of players) expect(p.teamId).toBe('x')
  })

  it('verteilt die Positionen 3 TW, 7 Abwehr, 7 Mittelfeld, 5 Sturm', () => {
    const players = squad(2)
    const count = (g: string) => players.filter((p) => positionGroup(p.position) === g).length
    expect(count('Tor')).toBe(3)
    expect(count('Abwehr')).toBe(7)
    expect(count('Mittelfeld')).toBe(7)
    expect(count('Sturm')).toBe(5)
  })

  it('gleicher Seed erzeugt den gleichen Kader', () => {
    expect(squad(77)).toEqual(squad(77))
    expect(squad(77)).not.toEqual(squad(78))
  })

  it('vergibt eindeutige Trikotnummern', () => {
    const shirts = squad(3).map((p) => p.shirt)
    expect(new Set(shirts).size).toBe(shirts.length)
  })

  it('folgt der Grundstärke – von der A-Klasse bis zur Bundesliga', () => {
    const avg = (base: number) => squad(4, base).reduce((s, p) => s + p.strength, 0) / SQUAD_SIZE
    expect(avg(18)).toBeLessThan(25)
    expect(avg(84)).toBeGreaterThan(75)
  })

  it('hält Spielerwerte in den erlaubten Grenzen', () => {
    for (const base of [12, 50, 88]) {
      for (const p of squad(5, base)) {
        expect(p.strength).toBeGreaterThanOrEqual(1)
        expect(p.strength).toBeLessThanOrEqual(100)
        expect(p.age).toBeGreaterThanOrEqual(17)
        expect(p.age).toBeLessThanOrEqual(36)
        expect(p.form).toBeGreaterThanOrEqual(1)
        expect(p.form).toBeLessThanOrEqual(10)
        expect(p.marketValue).toBeGreaterThan(0)
        expect(p.potential).toBeGreaterThanOrEqual(p.strength)
      }
    }
  })

  it('setupTeam stellt eine volle Startelf auf', () => {
    const players = squad(6)
    const { lineup } = setupTeam(players)
    expect(lineup.filter(Boolean)).toHaveLength(11)
    expect(new Set(lineup).size).toBe(11)
  })

  it('Gehaltssumme steigt mit der Stärke', () => {
    expect(estimatedPayroll(20)).toBeLessThan(estimatedPayroll(50))
    expect(estimatedPayroll(50)).toBeLessThan(estimatedPayroll(80))
    expect(estimatedPayroll(20)).toBeLessThan(200_000)
    expect(estimatedPayroll(85)).toBeGreaterThan(50_000_000)
  })
})

describe('generateFreeAgents', () => {
  it('erzeugt vereinslose Spieler rund um das Niveau', () => {
    const free = generateFreeAgents(createRng(7), createIdSource(), 30, 30)
    expect(free).toHaveLength(30)
    for (const p of free) expect(p.teamId).toBeNull()
    const avg = free.reduce((s, p) => s + p.strength, 0) / free.length
    expect(avg).toBeGreaterThan(25)
    expect(avg).toBeLessThan(35)
  })
})

describe('generateSchedule', () => {
  const ids = Array.from({ length: 10 }, (_, i) => `t${i}`)
  const schedule = generateSchedule(ids, createRng(10), createIdSource())

  it('hat 18 Spieltage mit je 5 Spielen', () => {
    expect(schedule).toHaveLength(18)
    for (const md of schedule) expect(md).toHaveLength(5)
  })

  it('funktioniert für 14, 16, 18 und 20 Vereine', () => {
    for (const n of [14, 16, 18, 20]) {
      const s = generateSchedule(Array.from({ length: n }, (_, i) => `t${i}`), createRng(n), createIdSource())
      expect(s).toHaveLength(2 * (n - 1))
      for (const md of s) expect(md).toHaveLength(n / 2)
    }
  })

  it('jedes Team spielt pro Spieltag genau einmal', () => {
    for (const md of schedule) {
      const teams = md.flatMap((m) => [m.homeId, m.awayId])
      expect(new Set(teams).size).toBe(10)
    }
  })

  it('jedes Team spielt genau zweimal gegen jedes andere, je einmal daheim', () => {
    const all = schedule.flat()
    for (const a of ids) {
      for (const b of ids) {
        if (a === b) continue
        expect(all.filter((m) => m.homeId === a && m.awayId === b)).toHaveLength(1)
      }
    }
  })

  it('verteilt Heim- und Auswärtsspiele ausgeglichen', () => {
    const all = schedule.flat()
    for (const t of ids) {
      expect(all.filter((m) => m.homeId === t)).toHaveLength(9)
      const firstHalfHome = schedule.slice(0, 9).flat().filter((m) => m.homeId === t).length
      expect(firstHalfHome).toBeGreaterThanOrEqual(4)
      expect(firstHalfHome).toBeLessThanOrEqual(5)
    }
  })

  it('hat keine langen Heim- oder Auswärtsserien', () => {
    for (const t of ids) {
      let streak = 0
      let last: boolean | null = null
      let maxStreak = 0
      for (const md of schedule) {
        const m = md.find((x) => x.homeId === t || x.awayId === t)!
        const home = m.homeId === t
        streak = home === last ? streak + 1 : 1
        last = home
        maxStreak = Math.max(maxStreak, streak)
      }
      expect(maxStreak).toBeLessThanOrEqual(3)
    }
  })

  it('gleicher Seed ergibt den gleichen Spielplan', () => {
    const again = generateSchedule(ids, createRng(10), createIdSource())
    expect(again).toEqual(schedule)
  })
})

import { describe, expect, it } from 'vitest'
import { createIdSource, generateClubNames, generateLeague, generateSchedule, LEAGUE_SIZE, SQUAD_SIZE } from './generator'
import { positionGroup } from './lineup'
import { createRng } from './rng'

const league = (seed: number) => generateLeague(createRng(seed), createIdSource())

describe('generateLeague', () => {
  it('erzeugt 10 Vereine mit je 22 Spielern', () => {
    const { teams, players } = league(1)
    expect(teams).toHaveLength(LEAGUE_SIZE)
    for (const t of teams) {
      const squad = Object.values(players).filter((p) => p.teamId === t.id)
      expect(squad).toHaveLength(SQUAD_SIZE)
    }
  })

  it('verteilt die Positionen 3 TW, 7 Abwehr, 7 Mittelfeld, 5 Sturm', () => {
    const { teams, players } = league(2)
    for (const t of teams) {
      const squad = Object.values(players).filter((p) => p.teamId === t.id)
      const count = (g: string) => squad.filter((p) => positionGroup(p.position) === g).length
      expect(count('Tor')).toBe(3)
      expect(count('Abwehr')).toBe(7)
      expect(count('Mittelfeld')).toBe(7)
      expect(count('Sturm')).toBe(5)
    }
  })

  it('gleicher Seed erzeugt die gleiche Liga', () => {
    expect(league(77)).toEqual(league(77))
    expect(league(77)).not.toEqual(league(78))
  })

  it('hat eindeutige Vereinsnamen, Kürzel und Trikotnummern', () => {
    const { teams, players } = league(3)
    expect(new Set(teams.map((t) => t.name)).size).toBe(LEAGUE_SIZE)
    expect(new Set(teams.map((t) => t.abbr)).size).toBe(LEAGUE_SIZE)
    for (const t of teams) {
      const shirts = Object.values(players)
        .filter((p) => p.teamId === t.id)
        .map((p) => p.shirt)
      expect(new Set(shirts).size).toBe(shirts.length)
    }
  })

  it('verteilt die Teamstärken vom Favoriten bis zum Absteiger', () => {
    const { teams, players } = league(4)
    const avg = teams.map((t) => {
      const ids = t.lineup.filter((x): x is string => !!x)
      return ids.reduce((s, id) => s + players[id].strength, 0) / ids.length
    })
    expect(Math.max(...avg) - Math.min(...avg)).toBeGreaterThan(18)
  })

  it('hält Spielerwerte in den erlaubten Grenzen', () => {
    const { players } = league(5)
    for (const p of Object.values(players)) {
      expect(p.strength).toBeGreaterThanOrEqual(1)
      expect(p.strength).toBeLessThanOrEqual(100)
      expect(p.age).toBeGreaterThanOrEqual(17)
      expect(p.age).toBeLessThanOrEqual(36)
      expect(p.form).toBeGreaterThanOrEqual(1)
      expect(p.form).toBeLessThanOrEqual(10)
      expect(p.marketValue).toBeGreaterThan(0)
      expect(p.potential).toBeGreaterThanOrEqual(p.strength)
    }
  })

  it('stellt für jeden Verein eine volle Startelf auf', () => {
    const { teams, players } = league(6)
    for (const t of teams) {
      expect(t.lineup.filter(Boolean)).toHaveLength(11)
      expect(new Set(t.lineup).size).toBe(11)
      for (const id of t.lineup) expect(players[id!].teamId).toBe(t.id)
    }
  })

  it('erzeugt vereinslose Spieler', () => {
    const { players } = league(7)
    expect(Object.values(players).filter((p) => p.teamId === null).length).toBeGreaterThan(10)
  })
})

describe('generateClubNames', () => {
  it('liefert eindeutige Namen', () => {
    const names = generateClubNames(createRng(9), 10)
    expect(new Set(names.map((n) => n.shortName)).size).toBe(10)
  })
})

describe('generateSchedule', () => {
  const ids = Array.from({ length: 10 }, (_, i) => `t${i}`)
  const schedule = generateSchedule(ids, createRng(10), createIdSource())

  it('hat 18 Spieltage mit je 5 Spielen', () => {
    expect(schedule).toHaveLength(18)
    for (const md of schedule) expect(md).toHaveLength(5)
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

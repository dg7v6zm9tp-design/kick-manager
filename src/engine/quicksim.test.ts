import { describe, expect, it } from 'vitest'
import type { League } from '../types'
import { createIdSource, generateSchedule } from './generator'
import { advanceLeague, penaltyShootout, poisson, quickScore } from './quicksim'
import { createRng } from './rng'

describe('Schnellsimulation', () => {
  it('Poisson-Tore haben den richtigen Mittelwert', () => {
    const rng = createRng(1)
    let sum = 0
    for (let i = 0; i < 5000; i++) sum += poisson(rng, 1.4)
    expect(sum / 5000).toBeGreaterThan(1.3)
    expect(sum / 5000).toBeLessThan(1.5)
  })

  it('gleich starke Teams: Heimvorteil, realistische Remisquote und Torzahl', () => {
    const rng = createRng(2)
    let home = 0
    let draw = 0
    let goals = 0
    for (let i = 0; i < 4000; i++) {
      const [h, a] = quickScore(rng, 50, 50)
      if (h > a) home++
      else if (h === a) draw++
      goals += h + a
    }
    expect(home / 4000).toBeGreaterThan(0.38)
    expect(draw / 4000).toBeGreaterThan(0.2)
    expect(draw / 4000).toBeLessThan(0.32)
    expect(goals / 4000).toBeGreaterThan(2.4)
    expect(goals / 4000).toBeLessThan(3.1)
  })

  it('der Stärkere gewinnt meistens, Überraschungen bleiben möglich', () => {
    const rng = createRng(3)
    let wins = 0
    let upsets = 0
    for (let i = 0; i < 2000; i++) {
      const [h, a] = quickScore(rng, 65, 50)
      if (h > a) wins++
      if (h < a) upsets++
    }
    expect(wins / 2000).toBeGreaterThan(0.55)
    expect(upsets / 2000).toBeGreaterThan(0.05)
    expect(upsets / 2000).toBeLessThan(0.25)
  })

  it('Elfmeterschießen endet nie unentschieden', () => {
    const rng = createRng(4)
    for (let i = 0; i < 500; i++) {
      const [a, b] = penaltyShootout(rng, 60, 60)
      expect(a).not.toBe(b)
    }
  })

  it('spielt eine Liga bis zum gewünschten Spieltag', () => {
    const ids = Array.from({ length: 14 }, (_, i) => `t${i}`)
    const league: League = {
      id: 'l',
      level: 8,
      name: 'Test',
      short: 'Test',
      kind: 'liga',
      teamIds: ids,
      matchdays: generateSchedule(ids, createRng(5), createIdSource()),
      played: 0,
    }
    const teams = ids.map((id) => ({ id, rating: 30 }))
    advanceLeague({ players: {}, teams: teams as never }, league, 5, createRng(6))
    expect(league.played).toBe(5)
    expect(league.matchdays.slice(0, 5).flat().every((m) => m.result)).toBe(true)
    expect(league.matchdays[5].every((m) => !m.result)).toBe(true)
    advanceLeague({ players: {}, teams: teams as never }, league, 99, createRng(6))
    expect(league.played).toBe(26)
  })
})

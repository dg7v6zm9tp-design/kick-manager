import { describe, expect, it } from 'vitest'
import { chanceOf, forecastLeague, forecastSim, forecastZones, likelyPlace, percentText } from './forecast'
import { userLeague } from './query'
import { leagueTable } from './table'
import { finishSeason, makeCareer, playRound } from './testkit'
import { teamRating } from './world'

describe('Ligaprognose', () => {
  it('jeder Verein landet irgendwo, jeder Platz ist besetzt', () => {
    const g = makeCareer(4, 6, 2)
    const fc = forecastLeague(g, userLeague(g), 400)
    const n = userLeague(g).teamIds.length
    expect(fc.teamIds).toHaveLength(n)
    for (const id of fc.teamIds) {
      const sum = fc.places[id].reduce((a, b) => a + b, 0)
      expect(sum).toBeCloseTo(1, 10)
      expect(fc.avgPlace[id]).toBeGreaterThanOrEqual(1)
      expect(fc.avgPlace[id]).toBeLessThanOrEqual(n)
    }
    for (let p = 0; p < n; p++) {
      const sum = fc.teamIds.reduce((a, id) => a + fc.places[id][p], 0)
      expect(sum).toBeCloseTo(1, 10)
    }
  })

  it('vor der Saison: die stärkste Mannschaft hat die besten Chancen, die schwächste die schlechtesten', () => {
    const g = makeCareer(4, 6, 2)
    const fc = forecastLeague(g, userLeague(g), 600)
    const byRating = [...fc.teamIds].sort((a, b) => teamRating(g, b) - teamRating(g, a))
    const best = byRating[0]
    const worst = byRating[byRating.length - 1]
    expect(fc.avgPlace[best]).toBeLessThan(fc.avgPlace[worst])
    expect(chanceOf(fc, best, [1])).toBeGreaterThan(chanceOf(fc, worst, [1]))
    // niemand ist schon vor dem ersten Spieltag sicher Meister
    expect(Math.max(...fc.teamIds.map((id) => chanceOf(fc, id, [1])))).toBeLessThan(0.95)
  })

  it('nach Saisonende steht alles fest', () => {
    const g = finishSeason(makeCareer(4, 6, 2))
    const fc = forecastLeague(g, userLeague(g), 50)
    expect(fc.open).toBe(0)
    leagueTable(g, userLeague(g)).forEach((row, i) => {
      expect(fc.places[row.teamId][i]).toBe(1)
      expect(likelyPlace(fc, row.teamId)).toBe(i + 1)
      expect(fc.avgPoints[row.teamId]).toBe(row.points)
    })
  })

  it('startet bei der aktuellen Tabelle und ist je Spieltag reproduzierbar', () => {
    let g = makeCareer(4, 6, 2)
    for (let i = 0; i < 5; i++) g = playRound(g)
    const a = forecastLeague(g, userLeague(g), 200)
    const b = forecastLeague(g, userLeague(g), 200)
    expect(a).toEqual(b)
    const table = leagueTable(g, userLeague(g))
    for (const row of table) expect(a.avgPoints[row.teamId]).toBeGreaterThanOrEqual(row.points)
    expect(a.open).toBeLessThan(forecastLeague(makeCareer(4, 6, 2), undefined, 10).open)
  })

  it('in Häppchen gerechnet ergibt sich dasselbe wie in einem Stück', () => {
    const g = makeCareer(4, 6, 2)
    const sim = forecastSim(g)
    for (let i = 0; i < 6; i++) sim.add(25)
    expect(sim.done).toBe(150)
    expect(sim.result()).toEqual(forecastLeague(g, userLeague(g), 150))
  })

  it('Zonen je Liga: Meister immer, Aufstieg und Abstieg nach Klasse', () => {
    const bl = forecastZones(1, 18).map((z) => z.zone)
    expect(bl).toEqual(['meister', 'europa', 'relegation', 'ab'])
    expect(forecastZones(1, 18).find((z) => z.zone === 'europa')!.places).toEqual([1, 2, 3, 4])
    const second = forecastZones(2, 18)
    expect(second.find((z) => z.zone === 'auf')!.places).toEqual([1, 2])
    expect(second.some((z) => z.zone === 'relegation')).toBe(true)
  })

  it('Prozente: kleine Chancen bleiben sichtbar', () => {
    expect(percentText(0)).toBe('0 %')
    expect(percentText(0.004)).toBe('< 1 %')
    expect(percentText(0.456)).toBe('46 %')
    expect(percentText(0.996)).toBe('> 99 %')
    expect(percentText(1)).toBe('100 %')
  })
})

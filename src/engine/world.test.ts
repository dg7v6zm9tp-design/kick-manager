import { describe, expect, it } from 'vitest'
import { BEZIRKE } from '../data/germany'
import { createIdSource } from './generator'
import { createLeagueSetup } from './game'
import { userLeague } from './query'
import { createRng } from './rng'
import { makeCareer } from './testkit'
import { createWorld, leagueNames, LEVELS, levelDef, newAmateurTeam, POOL_BAYERN, POOL_EXTERN, senior, teamRating } from './world'
import { youthIdOf } from './youth'

describe('Ligensystem', () => {
  it('reicht von der Bundesliga bis zur A-Klasse mit den richtigen Größen', () => {
    const { teams, leagues } = createWorld(createRng(1), createIdSource(), 'oberbayern')
    expect(leagues.map((l) => l.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    for (const l of leagues) {
      expect(l.teamIds, l.name).toHaveLength(levelDef(l.level).size)
      for (const id of l.teamIds) expect(teams.find((t) => t.id === id)!.leagueId).toBe(l.id)
    }
    expect(leagues.map((l) => l.name)).toEqual([
      'Bundesliga',
      '2. Bundesliga',
      '3. Liga',
      'Regionalliga Bayern',
      'Bayernliga Süd',
      'Landesliga Südost',
      'Bezirksliga Oberbayern',
      'Kreisliga Zugspitze',
      'Kreisklasse Zugspitze',
      'A-Klasse Zugspitze',
    ])
  })

  it('nutzt echte Vereine, Farben und Stadien in den oberen Ligen', () => {
    const { teams, leagues } = createWorld(createRng(2), createIdSource(), 'mittelfranken')
    const bl = teams.filter((t) => leagues[0].teamIds.includes(t.id))
    const bayern = bl.find((t) => t.name === 'FC Bayern München')!
    expect(bayern.colors.primary).toBe('#dc052d')
    expect(bayern.stadium).toEqual({ name: 'Allianz Arena', capacity: 75024 })
    expect(leagues[4].name).toBe('Bayernliga Nord')
    expect(teams.filter((t) => t.leagueId === POOL_EXTERN).length).toBeGreaterThan(10)
    // die andere Bayernliga-Staffel wartet als Nachrücker-Pool
    expect(teams.filter((t) => t.leagueId === POOL_BAYERN).some((t) => t.name === 'TSV Kottern')).toBe(true)
  })

  it('erzeugt Amateurvereine aus echten Orten des Bezirks mit eindeutigen Namen', () => {
    for (const b of BEZIRKE) {
      const { teams, leagues } = createWorld(createRng(3), createIdSource(), b.id)
      const amateurs = teams.filter((t) => leagues.slice(5).some((l) => l.teamIds.includes(t.id)))
      expect(new Set(amateurs.map((t) => t.name)).size, b.name).toBe(amateurs.length)
      const places = new Set(b.places)
      const fromBezirk = amateurs.filter((t) => places.has(t.shortName.replace(/ II$/, '')))
      expect(fromBezirk.length, b.name).toBe(amateurs.length)
    }
  })

  it('Stärken passen zur Spielklasse', () => {
    const { teams, leagues } = createWorld(createRng(4), createIdSource(), 'schwaben')
    for (const l of leagues) {
      const [lo, hi] = levelDef(l.level).strength
      for (const id of l.teamIds) {
        const r = teams.find((t) => t.id === id)!.rating
        expect(r, l.name).toBeGreaterThanOrEqual(lo - 1)
        expect(r, l.name).toBeLessThanOrEqual(hi + 1)
      }
    }
  })

  it('Ligennamen folgen dem bayerischen Aufbau', () => {
    const b = BEZIRKE.find((x) => x.id === 'unterfranken')!
    expect(leagueNames(5, b).name).toBe('Bayernliga Nord')
    expect(leagueNames(7, b).name).toBe('Bezirksliga Unterfranken')
    expect(leagueNames(10, b).name).toBe(`A-Klasse ${b.kreis}`)
    expect(LEVELS).toHaveLength(10)
  })

  it('gleicher Seed erzeugt die gleiche Welt', () => {
    expect(createLeagueSetup(9, 'oberpfalz')).toEqual(createLeagueSetup(9, 'oberpfalz'))
  })
})

describe('Detailgrad', () => {
  it('nur Vereine der eigenen Liga haben Spieler', () => {
    const g = makeCareer(5, 7)
    const own = new Set(userLeague(g).teamIds)
    for (const id of own) expect(Object.values(g.players).filter((p) => p.teamId === id).length).toBe(22)
    // außerhalb der eigenen Liga hat nur die eigene U19 Spieler
    for (const p of Object.values(g.players)) if (p.teamId) expect(own.has(p.teamId) || p.teamId === youthIdOf(g.userTeamId)).toBe(true)
    // andere Vereine haben eine Stärke ohne Kader
    const other = g.teams.find((t) => !own.has(t.id) && !t.youthOf)!
    expect(teamRating(g, other.id)).toBe(other.rating)
  })

  it('neue Amateurvereine bekommen freie Orte', () => {
    const g = makeCareer(6, 9)
    const team = newAmateurTeam(g, 9, createRng(1), { next: (p) => `${p}x` })
    expect(g.teams.some((t) => t.name === team.name)).toBe(false)
    expect(senior(g)).toHaveLength(10)
  })
})

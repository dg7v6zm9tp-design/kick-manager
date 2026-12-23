import { describe, expect, it } from 'vitest'
import { ALL_REAL_CLUBS, OBERLIGA_CLUBS, REGIONALLIGEN } from '../data/germany'
import { REGIONS } from '../data/regions'
import { OBERLIGEN, VERBAENDE } from '../data/verbaende'
import { createIdSource } from './generator'
import { createLeagueSetup } from './game'
import { userLeague } from './query'
import { createRng } from './rng'
import { makeCareer } from './testkit'
import { createWorld, destinationName, leagueNames, LEVELS, levelDef, newAmateurTeam, placeAbbr, poolLeagueName, POOL_EXTERN, POOL_OBERLIGA, regionById, senior, teamRating } from './world'
import { youthIdsOf } from './youth'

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
    expect(teams.filter((t) => t.leagueId === POOL_OBERLIGA).some((t) => t.name === 'TSV Kottern')).toBe(true)
    // alle anderen Regionalligen bilden den Pool der 3. Liga
    expect(teams.filter((t) => t.leagueId === POOL_EXTERN)).toHaveLength(72)
  })

  it('erzeugt Amateurvereine aus echten Orten der Region mit eindeutigen Namen', () => {
    for (const b of REGIONS) {
      const { teams, leagues } = createWorld(createRng(3), createIdSource(), b.id)
      const amateurs = teams.filter((t) => leagues.slice(5).some((l) => l.teamIds.includes(t.id)))
      expect(new Set(amateurs.map((t) => t.name)).size, b.name).toBe(amateurs.length)
      const places = new Set(b.places)
      const fromBezirk = amateurs.filter((t) => places.has(t.shortName.replace(/ (II|III|IV)$/, '')))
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
    const b = regionById('unterfranken')
    expect(leagueNames(5, b).name).toBe('Bayernliga Nord')
    expect(leagueNames(7, b).name).toBe('Bezirksliga Unterfranken')
    expect(leagueNames(10, b).name).toBe(`A-Klasse ${b.kreis}`)
    expect(LEVELS).toHaveLength(10)
  })

  it('gleicher Seed erzeugt die gleiche Welt', () => {
    expect(createLeagueSetup(9, 'oberpfalz')).toEqual(createLeagueSetup(9, 'oberpfalz'))
  })
})

describe('Alle Bundesländer', () => {
  it('jede Regionalliga und Oberliga hat 18 echte Vereine mit eindeutigen Namen', () => {
    for (const [id, clubs] of Object.entries(REGIONALLIGEN)) expect(clubs, id).toHaveLength(18)
    for (const o of OBERLIGEN) {
      const clubs = OBERLIGA_CLUBS[o.id]
      expect(clubs, o.name).toHaveLength(18)
      // Oberliga-Vereine gehören zu ihrer Oberliga
      for (const c of clubs) expect(c.oberliga, c.name).toBe(o.id)
    }
    const names = ALL_REAL_CLUBS.map((c) => c.name)
    expect(new Set(names).size).toBe(names.length)
    const shorts = ALL_REAL_CLUBS.map((c) => c.short)
    expect(new Set(shorts).size).toBe(shorts.length)
    for (const c of ALL_REAL_CLUBS) {
      expect(VERBAENDE.some((v) => v.id === c.verband), c.name).toBe(true)
      expect(OBERLIGEN.some((o) => o.id === c.oberliga), c.name).toBe(true)
      expect(c.colors.every((x) => /^#[0-9a-f]{6}$/.test(x)), c.name).toBe(true)
    }
  })

  it('Regionalliga-Vereine spielen in einer Oberliga ihrer Regionalliga', () => {
    for (const [rl, clubs] of Object.entries(REGIONALLIGEN)) {
      for (const c of clubs) expect(OBERLIGEN.find((o) => o.id === c.oberliga)!.rl, c.name).toBe(rl)
    }
  })

  it('jeder Landesverband hat Regionen, jede Oberliga Regionen', () => {
    for (const v of VERBAENDE) expect(REGIONS.some((r) => r.verband === v.id), v.name).toBe(true)
    for (const o of OBERLIGEN) expect(REGIONS.some((r) => r.oberliga === o.id), o.name).toBe(true)
    for (const r of REGIONS) {
      expect(r.places.length, r.name).toBeGreaterThanOrEqual(55)
      expect(new Set(r.places).size, r.name).toBe(r.places.length)
    }
    expect(new Set(REGIONS.map((r) => r.id)).size).toBe(REGIONS.length)
  })

  it('jede Region erzeugt ein vollständiges Ligensystem mit passenden Namen', () => {
    for (const r of REGIONS) {
      const { teams, leagues } = createWorld(createRng(7), createIdSource(), r.id)
      expect(leagues.map((l) => l.level), r.id).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
      for (const l of leagues) {
        expect(l.teamIds, `${r.id} ${l.name}`).toHaveLength(levelDef(l.level).size)
        expect(l.name, r.id).not.toMatch(/[{}]/)
      }
      const ol = OBERLIGEN.find((o) => o.id === r.oberliga)!
      expect(leagues[4].name).toBe(ol.name)
      expect(leagues[3].name).toBe(leagueNames(4, r).name)
      // Pools: 4 andere Regionalligen, die anderen Oberligen derselben Regionalliga
      expect(teams.filter((t) => t.leagueId === POOL_EXTERN), r.id).toHaveLength(72)
      const others = OBERLIGEN.filter((o) => o.rl === ol.rl && o.id !== ol.id).length
      expect(teams.filter((t) => t.leagueId === POOL_OBERLIGA), r.id).toHaveLength(18 * others)
      // keine doppelten Namen im ganzen System
      const names = teams.map((t) => t.name)
      expect(new Set(names).size, r.id).toBe(names.length)
    }
  })

  it('Ligennamen folgen den Landesverbänden', () => {
    expect(leagueNames(4, regionById('ruhrgebiet')).name).toBe('Regionalliga West')
    expect(leagueNames(5, regionById('ruhrgebiet')).name).toBe('Oberliga Westfalen')
    expect(leagueNames(6, regionById('ruhrgebiet')).name).toBe('Westfalenliga Staffel 2')
    expect(leagueNames(6, regionById('berlin')).name).toBe('Berlin-Liga')
    expect(leagueNames(5, regionById('berlin')).name).toBe('NOFV-Oberliga Nord')
    expect(leagueNames(8, regionById('suedhessen')).name).toBe('Kreisoberliga Frankfurt')
    expect(leagueNames(6, regionById('hannover')).name).toBe('Landesliga Hannover')
    expect(leagueNames(4, regionById('hamburg')).name).toBe('Regionalliga Nord')
    expect(leagueNames(10, regionById('oberbayern')).name).toBe('A-Klasse Zugspitze')
  })

  it('Pool-Vereine kennen ihre Liga', () => {
    const { teams } = createWorld(createRng(8), createIdSource(), 'koeln')
    const wsv = teams.find((t) => t.name === 'Wuppertaler SV')!
    expect(wsv.leagueId).toBe('l4')
    const lippstadt = teams.find((t) => t.name === 'SV Lippstadt 08')!
    expect(poolLeagueName(lippstadt)).toBe('Oberliga Westfalen')
    const lok = teams.find((t) => t.name === '1. FC Lokomotive Leipzig')!
    expect(poolLeagueName(lok)).toBe('Regionalliga Nordost')
    const state = { leagues: [], bezirk: 'koeln' }
    expect(destinationName(state, lippstadt, POOL_OBERLIGA)).toBe('Oberliga Westfalen')
    expect(destinationName(state, lippstadt, 'raus')).toBe('Kreisliga D')
  })

  it('Kürzel aus Ortsnamen', () => {
    expect(placeAbbr('Bad Tölz')).toBe('BTÖ')
    expect(placeAbbr('Peiting')).toBe('PEI')
    expect(placeAbbr('Homberg (Efze)')).toBe('HOM')
  })
})

describe('Detailgrad', () => {
  it('nur Vereine der eigenen Liga haben Spieler', () => {
    const g = makeCareer(5, 7)
    const own = new Set(userLeague(g).teamIds)
    for (const id of own) expect(Object.values(g.players).filter((p) => p.teamId === id).length).toBe(22)
    // außerhalb der eigenen Liga hat nur die eigene Jugend Spieler
    for (const p of Object.values(g.players)) if (p.teamId) expect(own.has(p.teamId) || youthIdsOf(g.userTeamId).includes(p.teamId)).toBe(true)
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

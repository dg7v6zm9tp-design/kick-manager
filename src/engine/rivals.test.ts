import { describe, expect, it } from 'vitest'
import { regionById } from '../data/regions'
import type { GameState, Team } from '../types'
import { fansAfterLeagueMatch, fansOf } from './fans'
import { leagueById, teamById, userLeague } from './query'
import {
  announceDerby,
  cityWords,
  DERBY_CROWD,
  derbyBetween,
  derbyCrowd,
  derbyMoodFactor,
  derbyOf,
  derbyRecord,
  recordDerby,
  rivalsOf,
  sharedCity,
} from './rivals'
import { createRng } from './rng'
import { attendanceFor } from './season'
import { finishSeason, makeCareer } from './testkit'

const g0 = makeCareer(1, 8)
const byShort = (g: GameState, short: string): Team => g.teams.find((t) => t.shortName === short && !t.youthOf && !t.country)!

describe('Stadt im Vereinsnamen', () => {
  it('erkennt dieselbe Stadt, auch in Adjektivform', () => {
    expect(sharedCity('FC Bayern München', 'TSV 1860 München')).toBe('München')
    expect(sharedCity('VfB Stuttgart', 'Stuttgarter Kickers')).toBe('Stuttgart')
    expect(sharedCity('Werder Bremen', 'Bremer SV')).toBe('Bremen')
    expect(sharedCity('Würzburger Kickers', 'Würzburger FV')).toBe('Würzburg')
  })

  it('Vereinsformen und Beinamen sind keine Stadt', () => {
    expect(sharedCity('Borussia Dortmund', 'Borussia Mönchengladbach')).toBeNull()
    expect(sharedCity('Eintracht Frankfurt', 'Eintracht Braunschweig')).toBeNull()
    expect(cityWords('1. FC Union Berlin').map((w) => w.word)).toEqual(['Berlin'])
    expect(sharedCity('SSV Jahn Regensburg', 'SpVgg Jahn Forchheim')).toBeNull()
  })
})

describe('Derbys', () => {
  it('bekannte Derbys sind Erzrivalen', () => {
    const d = derbyBetween(g0, byShort(g0, 'Dortmund'), byShort(g0, 'Schalke'))
    expect(d).toEqual({ name: 'Revierderby', intensity: 3, kind: 'klassiker' })
    // bekannter Name vor der Stadtregel
    expect(derbyBetween(g0, byShort(g0, 'Bayern'), byShort(g0, '1860'))?.name).toBe('Münchner Stadtderby')
    expect(derbyBetween(g0, byShort(g0, 'Köln'), byShort(g0, 'Viktoria Köln'))).toMatchObject({ name: 'Stadtderby Köln', intensity: 3 })
  })

  it('zweite Mannschaften: kein Derby gegen den eigenen Verein, sonst nur ein kleines', () => {
    expect(derbyBetween(g0, byShort(g0, 'Nürnberg'), byShort(g0, 'Nürnberg II'))).toBeNull()
    expect(derbyBetween(g0, byShort(g0, 'Bayern II'), byShort(g0, 'Türkgücü'))).toMatchObject({ intensity: 1, kind: 'stadt' })
    expect(derbyBetween(g0, byShort(g0, 'Fürth II'), byShort(g0, 'Nürnberg'))).toBeNull()
  })

  it('Landesderby nur in den Profiligen', () => {
    const g = structuredClone(g0)
    const a = byShort(g, 'Bayern')
    const b = byShort(g, 'Augsburg')
    expect(derbyBetween(g, a, b)).toMatchObject({ name: 'Bayern-Derby', intensity: 1, kind: 'land' })
    const rl = g.leagues.find((l) => l.kind === 'liga' && l.level === 4)!
    b.leagueId = rl.id
    expect(derbyBetween(g, a, b)).toBeNull()
  })

  it('Amateurvereine: Nachbarorte der Region sind Lokalrivalen', () => {
    const places = regionById(g0.bezirk).places
    const base = teamById(g0, g0.userTeamId)
    const at = (i: number, suffix = ''): Team => ({ ...base, id: `t${i}${suffix}`, name: `SV ${places[i]}${suffix}`, shortName: `${places[i]}${suffix}`, verband: 'by' })
    expect(derbyBetween(g0, at(10), at(11))).toMatchObject({ name: 'Lokalderby', intensity: 2 })
    expect(derbyBetween(g0, at(10), at(12))).not.toBeNull()
    expect(derbyBetween(g0, at(10), at(20))).toBeNull()
    // derselbe Ortsverein (zweite Mannschaft)
    expect(derbyBetween(g0, at(10), at(10, ' II'))).toBeNull()
  })

  it('Europapokal- und Jugendmannschaften haben keine Derbys', () => {
    const a = byShort(g0, 'Dortmund')
    expect(derbyBetween(g0, a, { ...byShort(g0, 'Schalke'), country: 'ENG' })).toBeNull()
    expect(derbyBetween(g0, a, { ...byShort(g0, 'Schalke'), youthOf: 'x' })).toBeNull()
  })

  it('Rivalen des eigenen Vereins: stärkste und aus der eigenen Liga zuerst', () => {
    const rivals = rivalsOf(g0)
    expect(rivals.length).toBeGreaterThan(0)
    for (let i = 1; i < rivals.length; i++) expect(rivals[i - 1].derby.intensity).toBeGreaterThanOrEqual(rivals[i].derby.intensity)
    const league = userLeague(g0)
    expect(rivals.filter((r) => r.sameLeague).every((r) => league.teamIds.includes(r.team.id))).toBe(true)
  })
})

/** Eigener Verein mit einem Rivalen in der eigenen Liga */
function withRival(): { g: GameState; rivalId: string } {
  const g = structuredClone(g0)
  const rival = rivalsOf(g).find((r) => r.sameLeague)!
  return { g, rivalId: rival.team.id }
}

describe('Wirkung', () => {
  it('mehr Zuschauer im Derby', () => {
    const { g, rivalId } = withRival()
    const home = teamById(g, g.userTeamId)
    home.stadium.capacity = 1_000_000
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId && !derbyOf(g, g.userTeamId, id))!
    const d = derbyOf(g, g.userTeamId, rivalId)!
    expect(derbyCrowd(g, g.userTeamId, rivalId)).toBeCloseTo(1 + DERBY_CROWD * d.intensity)
    expect(derbyCrowd(g, g.userTeamId, other)).toBe(1)
    // gleiche Zufallszahlen, gleicher Gegnerruf: nur der Derbyfaktor unterscheidet
    const rival = { ...teamById(g, rivalId), reputation: teamById(g, other).reputation }
    g.teams = g.teams.map((t) => (t.id === rivalId ? rival : t))
    const derby = attendanceFor(g, home, rival, createRng(5))
    const normal = attendanceFor(g, home, teamById(g, other), createRng(5))
    expect(derby).toBeGreaterThan(normal)
  })

  it('Fans reagieren stärker', () => {
    const { g, rivalId } = withRival()
    const a = structuredClone(g)
    fansAfterLeagueMatch(a, { own: 2, opp: 0, opponentId: rivalId, home: true })
    expect(fansOf(a).log[0].text).toMatch(/^Derbysieg gegen/)
    expect(derbyMoodFactor(derbyOf(g, g.userTeamId, rivalId))).toBeGreaterThan(1)
    expect(derbyMoodFactor(null)).toBe(1)
  })

  it('Bilanz, Vorstand, Meldung und Doppelschlag', () => {
    const { g, rivalId } = withRival()
    g.boardConfidence = 50
    const d = recordDerby(g, { own: 2, opp: 1, opponentId: rivalId, home: true, comp: 'Liga', league: true })!
    expect(d).not.toBeNull()
    expect(g.boardConfidence).toBe(50 + d.intensity)
    let r = derbyRecord(g, g.userTeamId, rivalId)!
    expect(r).toMatchObject({ played: 1, won: 1, goalsFor: 2, goalsAgainst: 1 })
    expect(g.news.at(-1)!.text).toMatch(/^Derbysieg!/)
    recordDerby(g, { own: 1, opp: 0, opponentId: rivalId, home: false, comp: 'Liga', league: true })
    expect(g.stats.derbyDoubles).toBe(1)
    expect(g.news.at(-1)!.text).toMatch(/Beide Derbys der Saison/)
    recordDerby(g, { own: 0, opp: 3, opponentId: rivalId, home: true, comp: 'Pokal', league: false })
    r = derbyRecord(g, g.userTeamId, rivalId)!
    expect(r).toMatchObject({ played: 3, won: 2, lost: 1, unbeaten: 0 })
    expect(g.stats).toMatchObject({ derbies: 3, derbyWins: 2, bestDerbyRun: 2 })
    // kein Derby: nichts
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId && !derbyOf(g, g.userTeamId, id))!
    expect(recordDerby(g, { own: 1, opp: 0, opponentId: other, home: true, comp: 'Liga', league: true })).toBeNull()
  })

  it('Vorbericht einmal vor dem Derby', () => {
    const { g, rivalId } = withRival()
    const league = userLeague(g)
    const i = league.matchdays.findIndex((md) => md.some((m) => [m.homeId, m.awayId].includes(g.userTeamId) && [m.homeId, m.awayId].includes(rivalId)))
    league.played = i
    g.season.played = i
    expect(announceDerby(g)).toMatch(/^Derbyzeit/)
    expect(announceDerby(g)).toBeNull()
  })

  it('eine Saison: Derbys werden gezählt', () => {
    const { g, rivalId } = withRival()
    const end = finishSeason(g)
    const r = derbyRecord(end, end.userTeamId, rivalId)!
    expect(r.played).toBeGreaterThanOrEqual(2)
    expect(end.stats.derbies).toBeGreaterThanOrEqual(r.played)
    expect(leagueById(end, teamById(end, rivalId).leagueId)).toBeDefined()
  })
})

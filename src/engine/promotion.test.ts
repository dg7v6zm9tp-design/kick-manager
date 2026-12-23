import { beforeAll, describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import { startNewSeason } from './newseason'
import { mayPromote, playoff, computeTransition } from './promotion'
import { leagueById, squadOf, teamById, userLeague } from './query'
import { createRng } from './rng'
import { leagueTable } from './table'
import { finishSeason, makeCareer } from './testkit'
import { homeLeagues, leagueIdOf, levelDef, LOWEST_LEVEL, OUT, POOL_EXTERN, POOL_OBERLIGA, regionalligaOf, senior } from './world'
import { YOUTH_LEAGUE_IDS, youthIdsOf } from './youth'
import { POOL_EUROPA } from './euro'

/** Ergebnisse der eigenen Liga so setzen, dass der eigene Verein alles gewinnt bzw. verliert */
function rig(state: GameState, win: boolean): GameState {
  const s = structuredClone(state)
  for (const m of userLeague(s).matchdays.flat()) {
    if (m.homeId !== s.userTeamId && m.awayId !== s.userTeamId) continue
    const userHome = m.homeId === s.userTeamId
    m.result = { homeGoals: userHome === win ? 3 : 0, awayGoals: userHome === win ? 0 : 3 }
  }
  return s
}

let end: GameState
beforeAll(() => {
  end = finishSeason(makeCareer(31))
}, 30_000)

describe('Auf- und Abstieg', () => {
  it('die Besten steigen auf, die Schwächsten ab', () => {
    const t = end.transition!
    for (const l of senior(end)) {
      const table = leagueTable(end, l).map((r) => r.teamId)
      const def = levelDef(l.level)
      if (l.level > 1) {
        const eligible = table.filter((id) => mayPromote(teamById(end, id), l.level - 1))
        for (const id of eligible.slice(0, def.up)) expect(t.moves[id], l.name).toBe(leagueIdOf(l.level - 1))
      }
      const last = table[table.length - 1]
      if (l.level === LOWEST_LEVEL) {
        if (last !== end.userTeamId) expect(t.moves[last]).toBe(OUT)
      } else if (l.level === 3) {
        expect([leagueIdOf(4), POOL_EXTERN]).toContain(t.moves[last])
        expect(t.moves[last]).toBe(regionalligaOf(teamById(end, last)) === 'bayern' ? leagueIdOf(4) : POOL_EXTERN)
      } else if (l.level === 4) {
        expect([leagueIdOf(5), POOL_OBERLIGA]).toContain(t.moves[last])
      } else {
        expect(t.moves[last], l.name).toBe(leagueIdOf(l.level + 1))
      }
    }
  })

  it('Relegation zwischen Bundesliga/2. Liga und 2. Liga/3. Liga', () => {
    const t = end.transition!
    expect(t.playoffs).toHaveLength(2)
    for (const p of t.playoffs) {
      expect([p.upperId, p.lowerId]).toContain(p.winnerId)
      expect(p.legs).toHaveLength(2)
      const upper = p.legs[0][1] + p.legs[1][0]
      const lower = p.legs[0][0] + p.legs[1][1]
      if (upper === lower) expect(p.penalties).toBeDefined()
      else {
        expect(p.penalties).toBeUndefined()
        expect(p.winnerId).toBe(upper > lower ? p.upperId : p.lowerId)
      }
      const winnerStays = p.winnerId === p.upperId
      expect(t.moves[p.upperId] === undefined).toBe(winnerStays)
    }
  })

  it('Relegation ist reproduzierbar', () => {
    const [a, b] = userLeague(end).teamIds
    expect(playoff(end, createRng(5), a, b, 'x')).toEqual(playoff(end, createRng(5), a, b, 'x'))
  })

  it('zweite Mannschaften steigen nicht über die 3. Liga hinaus', () => {
    const reserve = end.teams.find((t) => t.reserve)!
    expect(mayPromote(reserve, 2)).toBe(false)
    expect(mayPromote(reserve, 3)).toBe(true)
    expect(mayPromote({ ...reserve, reserve: false }, 2)).toBe(true)
  })

  it('nach dem Saisonwechsel haben alle Ligen wieder ihre Sollgröße', () => {
    const next = startNewSeason(end)
    const seen = new Set<string>()
    for (const l of senior(next)) {
      expect(l.teamIds, l.name).toHaveLength(levelDef(l.level).size)
      for (const id of l.teamIds) {
        expect(seen.has(id)).toBe(false)
        seen.add(id)
        expect(teamById(next, id).leagueId).toBe(l.id)
      }
    }
    for (const t of next.teams) expect([...senior(next).map((l) => l.id), POOL_EXTERN, POOL_OBERLIGA, POOL_EUROPA, ...YOUTH_LEAGUE_IDS]).toContain(t.leagueId)
    for (const [id, to] of Object.entries(end.transition!.moves)) {
      if (to === OUT) expect(next.teams.some((t) => t.id === id)).toBe(false)
      else expect(teamById(next, id).leagueId).toBe(to)
    }
  })

  it('Abstieg aus der 3. Liga, Verein aus einer anderen Region: Regionalliga der gewählten Region', { timeout: 90_000 }, () => {
    let g = makeCareer(4, 3, 0)
    for (let pick = 1; regionalligaOf(teamById(g, g.userTeamId)) === homeLeagues(g.bezirk).rl; pick++) g = makeCareer(4, 3, pick)
    const rigged = rig(finishSeason(g), false)
    rigged.transition = computeTransition(rigged, createRng(1))
    expect(rigged.transition.userMove).toBe('ab')
    expect(rigged.transition.moves[rigged.userTeamId]).toBe(leagueIdOf(4))
    const next = startNewSeason(rigged)
    expect(userLeague(next).level).toBe(4)
  })

  it('eigener Aufstieg: neue Liga, Kader bleibt, Gegner bekommen Kader', () => {
    const rigged = rig(end, true)
    rigged.transition = computeTransition(rigged, createRng(1))
    expect(rigged.transition.userMove).toBe('auf')
    expect(rigged.transition.moves[rigged.userTeamId]).toBe(leagueIdOf(7))
    const ownSquad = squadOf(rigged, rigged.userTeamId).map((p) => p.id)
    const next = startNewSeason(rigged)
    const league = userLeague(next)
    expect(league.level).toBe(7)
    const kept = squadOf(next, next.userTeamId).filter((p) => ownSquad.includes(p.id))
    expect(kept.length).toBeGreaterThan(12)
    for (const id of league.teamIds) expect(squadOf(next, id).length).toBeGreaterThanOrEqual(18)
    // die alte Liga wird nur noch schnell simuliert
    expect(Object.values(next.players).every((p) => !p.teamId || league.teamIds.includes(p.teamId) || youthIdsOf(next.userTeamId).includes(p.teamId))).toBe(true)
    expect(next.news.some((n) => n.text.includes(league.name))).toBe(true)
  })

  it('eigener Abstieg führt eine Klasse tiefer', () => {
    const rigged = rig(end, false)
    rigged.transition = computeTransition(rigged, createRng(2))
    expect(rigged.transition.userMove).toBe('ab')
    expect(leagueById(rigged, rigged.transition.moves[rigged.userTeamId])!.level).toBe(9)
  })

  it('aus der A-Klasse steigt der eigene Verein nie ab', () => {
    const bottom = finishSeason(makeCareer(32, 10, 13))
    const rigged = rig(bottom, false)
    const t = computeTransition(rigged, createRng(3))
    expect(t.moves[rigged.userTeamId]).toBeUndefined()
    expect(t.userMove).toBeNull()
    expect(Object.values(t.moves).filter((to) => to === OUT).length).toBeGreaterThanOrEqual(2)
  }, 30_000)
})

describe('Auf- und Abstieg außerhalb Bayerns', () => {
  let west: GameState
  beforeAll(() => {
    west = finishSeason(makeCareer(32, 4, 0, 'ruhrgebiet'))
  }, 30_000)

  it('Absteiger landen in ihrer eigenen Regionalliga bzw. Oberliga', () => {
    const t = west.transition!
    for (const [id, to] of Object.entries(t.moves)) {
      const team = teamById(west, id)
      const from = leagueById(west, team.leagueId)!.level
      if (from === 3 && to !== leagueIdOf(2)) expect(to, team.name).toBe(regionalligaOf(team) === 'west' ? leagueIdOf(4) : POOL_EXTERN)
      if (from === 4 && to !== leagueIdOf(3) && id !== west.userTeamId) expect(to, team.name).toBe(team.oberliga === 'wf' ? leagueIdOf(5) : POOL_OBERLIGA)
    }
  })

  it('die neue Saison füllt alle Ligen aus der eigenen Regionalliga auf', () => {
    const next = startNewSeason(west)
    for (const l of senior(next)) expect(l.teamIds, l.name).toHaveLength(levelDef(l.level).size)
    expect(leagueById(next, leagueIdOf(4))!.name).toBe('Regionalliga West')
    expect(leagueById(next, leagueIdOf(5))!.name).toBe('Oberliga Westfalen')
    // Neulinge der Regionalliga kommen aus Westfalen, vom Niederrhein oder vom Mittelrhein
    for (const id of leagueById(next, leagueIdOf(4))!.teamIds) {
      const team = teamById(next, id)
      expect(['wf', 'nr', 'mr'], team.name).toContain(team.oberliga)
    }
  })
})

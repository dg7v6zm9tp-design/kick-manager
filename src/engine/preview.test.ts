import { beforeAll, describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import { startNewSeason } from './newseason'
import { dangerCount, FAVOURITES, makePreview, previewNews, previewOf, reviewPreview, tipPool, upside } from './preview'
import { squadOf, userLeague } from './query'
import { leagueTable } from './table'
import { finishSeason, makeCareer, playRound } from './testkit'
import { teamRating } from './world'

let start: GameState
let mid: GameState
let next: GameState
beforeAll(() => {
  start = makeCareer(9, 7)
  mid = start
  for (let i = 0; i < 8; i++) mid = playRound(mid)
  next = startNewSeason(finishSeason(start))
}, 60_000)

describe('Prognose', () => {
  it('wird zum Karrierestart gespeichert und als Meldung verkündet', () => {
    const p = start.preview!
    const league = userLeague(start)
    expect(p.season).toBe(1)
    expect(p.leagueId).toBe(league.id)
    expect([...p.order].sort()).toEqual([...league.teamIds].sort())
    expect(start.news.some((n) => n.text.startsWith('Saisonvorschau:'))).toBe(true)
    expect(previewNews(start, p)).toContain(`Platz ${p.order.indexOf(start.userTeamId) + 1}`)
  })

  it('folgt der Mannschaftsstärke, ist reproduzierbar', () => {
    const p = makePreview(start)
    expect(makePreview(start)).toEqual(p)
    const ratings = p.order.map((id) => teamRating(start, id))
    const firstHalf = ratings.slice(0, ratings.length / 2).reduce((a, b) => a + b, 0)
    const secondHalf = ratings.slice(ratings.length / 2).reduce((a, b) => a + b, 0)
    expect(firstHalf).toBeGreaterThan(secondHalf)
    // der Stärkste ist unter den Favoriten
    const strongest = [...p.order].sort((a, b) => teamRating(start, b) - teamRating(start, a))[0]
    expect(p.order.slice(0, FAVOURITES)).toContain(strongest)
  })

  it('Geheimtipp aus dem Mittelfeld mit der meisten Luft nach oben', () => {
    const p = makePreview(start)
    const middle = tipPool(p.order, p.danger)
    expect(middle[0]).toBe(p.order[FAVOURITES + 1])
    expect(p.order.indexOf(middle[middle.length - 1])).toBe(p.order.length - p.danger - 3)
    expect(p.tip).not.toBeNull()
    expect(middle).toContain(p.tip)
    const best = Math.max(...middle.map((id) => upside(squadOf(start, id))))
    expect(upside(squadOf(start, p.tip!))).toBeCloseTo(best)
  })

  it('neue Saison: neue Prognose nach dem Sommerfenster', () => {
    expect(next.preview?.season).toBe(next.season.number)
    expect(next.preview?.leagueId).toBe(userLeague(next).id)
    expect(next.news.filter((n) => n.season === next.season.number && n.text.startsWith('Saisonvorschau:'))).toHaveLength(1)
  })

  it('ältere Spielstände ohne Prognose bekommen sie nachträglich', () => {
    const g = structuredClone(mid)
    g.preview = undefined
    const r = previewOf(g)
    expect(r.late).toBe(true)
    expect(r.preview.order).toHaveLength(userLeague(g).teamIds.length)
    expect(previewOf(mid).late).toBe(false)
    expect(previewOf(mid).preview).toBe(mid.preview)
  })
})

describe('Hilfen', () => {
  it('upside: Potenzial der Talente minus Stärke der Besten', () => {
    const squad = Array.from({ length: 14 }, () => ({ strength: 50, potential: 60 }))
    expect(upside(squad)).toBe(10)
    expect(upside(squad.slice(0, 5))).toBe(0)
  })

  it('dangerCount: feste Abstiegsplätze, 2 bis 4', () => {
    expect(dangerCount(1, 18)).toBe(2)
    expect(dangerCount(3, 20)).toBe(4)
    for (let level = 1; level <= 10; level++) {
      const n = dangerCount(level, 16)
      expect(n).toBeGreaterThanOrEqual(2)
      expect(n).toBeLessThanOrEqual(4)
    }
  })
})

describe('Abgleich', () => {
  it('vor dem ersten Spieltag nichts zu vergleichen', () => {
    expect(reviewPreview(start, start.preview!)).toBeNull()
  })

  it('vergleicht getippte und tatsächliche Plätze', () => {
    const r = reviewPreview(mid, mid.preview!)!
    const table = leagueTable(mid, userLeague(mid))
    expect(r.rows).toHaveLength(table.length)
    for (const row of r.rows) {
      expect(row.predicted).toBe(mid.preview!.order.indexOf(row.teamId) + 1)
      expect(row.actual).toBe(table.findIndex((t) => t.teamId === row.teamId) + 1)
      expect(row.diff).toBe(row.predicted - row.actual)
    }
    expect(r.avgError).toBeCloseTo(r.rows.reduce((s, x) => s + Math.abs(x.diff), 0) / r.rows.length)
    expect(r.exact).toBe(r.rows.filter((x) => x.diff === 0).length)
    expect(r.favouriteHit).toBe(mid.preview!.order.slice(0, FAVOURITES).includes(table[0].teamId))
    expect(r.dangerHits).toBeGreaterThanOrEqual(0)
    expect(r.dangerHits).toBeLessThanOrEqual(mid.preview!.danger)
    expect(r.user?.teamId).toBe(mid.userTeamId)
    expect(r.tip?.teamId).toBe(mid.preview!.tip)
    expect(r.verdict).toMatch(/^Die Experten lagen /)
  })
})

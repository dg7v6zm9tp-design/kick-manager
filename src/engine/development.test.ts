import { beforeAll, describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import {
  devDelta,
  developmentSummary,
  playerTrend,
  playerTrendKinds,
  recordDevelopment,
  resetDevelopment,
  seasonDevelopment,
  summerDevelopment,
  trackedPlayers,
} from './development'
import { startNewSeason } from './newseason'
import { squadOf } from './query'
import { finishSeason, makeCareer, playRound } from './testkit'
import { youthSquad } from './youth'

let start: GameState
let mid: GameState
let ended: GameState
let next: GameState
beforeAll(() => {
  start = makeCareer(4, 8)
  mid = start
  for (let i = 0; i < 6; i++) mid = playRound(mid)
  ended = finishSeason(start)
  next = startNewSeason(ended)
}, 120_000)

describe('Aufzeichnung', () => {
  it('hält zum Karrierestart Kader und U19 mit Spieltag 0 fest, sonst niemanden', () => {
    const tracked = trackedPlayers(start)
    expect(youthSquad(start).length).toBeGreaterThan(0)
    for (const p of tracked) {
      expect(p.dev).toEqual([[0, p.strength, p.marketValue, p.form, Math.round(p.morale ?? 60), 0]])
    }
    const ids = new Set(tracked.map((p) => p.id))
    expect(Object.values(start.players).filter((p) => p.dev && !ids.has(p.id))).toEqual([])
  })

  it('schreibt nach jedem Ligaspieltag Werte und Noten mit', () => {
    const squad = squadOf(mid, mid.userTeamId)
    for (const p of squad) {
      const last = p.dev!.at(-1)!
      expect(last[0]).toBe(6)
      expect(last[1]).toBe(p.strength)
      expect(last[2]).toBe(p.marketValue)
      expect(last[3]).toBe(p.form)
      expect(p.dev!.map((d) => d[0])).toEqual([...new Set(p.dev!.map((d) => d[0]))].sort((a, b) => a - b))
    }
    // benotete Einsätze stimmen mit der Saisonstatistik überein
    for (const p of squad) {
      const graded = p.dev!.filter((d) => d[5] > 0)
      expect(graded.length).toBe(p.stats.graded ?? 0)
      expect(graded.reduce((s, d) => s + d[5], 0)).toBeCloseTo(p.stats.gradeSum ?? 0, 5)
    }
  })

  it('ersetzt denselben Spieltag und behält die Note; ohne Verein nichts', () => {
    const g = structuredClone(mid)
    const p = squadOf(g, g.userTeamId).find((x) => x.dev!.some((d) => d[0] === 6 && d[5] > 0))!
    const grade = p.dev!.find((d) => d[0] === 6)![5]
    p.strength += 3
    recordDevelopment(g, 6)
    const row = p.dev!.filter((d) => d[0] === 6)
    expect(row).toHaveLength(1)
    expect(row[0][1]).toBe(p.strength)
    expect(row[0][5]).toBe(grade)
    g.gameOver = true
    const before = p.dev!.length
    recordDevelopment(g, 7)
    expect(p.dev).toHaveLength(before)
  })

  it('beginnt zur neuen Saison neu: nur Spieltag 0 nach der Sommerentwicklung', () => {
    for (const p of trackedPlayers(next)) {
      expect(p.dev).toHaveLength(1)
      expect(p.dev![0].slice(0, 3)).toEqual([0, p.strength, p.marketValue])
    }
    const ids = new Set(trackedPlayers(next).map((p) => p.id))
    expect(Object.values(next.players).some((p) => p.dev && !ids.has(p.id))).toBe(false)
    const g = structuredClone(mid)
    resetDevelopment(g)
    expect(squadOf(g, g.userTeamId).every((p) => p.dev!.length === 1)).toBe(true)
  })
})

describe('Übersicht', () => {
  it('Saison: Saisonstart bis heute, sortiert nach Stärkegewinn', () => {
    const g = structuredClone(mid)
    const squad = squadOf(g, g.userTeamId)
    squad[3].strength += 4
    squad[5].strength -= 2
    const rows = seasonDevelopment(g)
    expect(rows).toHaveLength(squad.length)
    expect(rows[0].player.id).toBe(squad[3].id)
    expect(devDelta(rows[0], 'staerke')).toBeGreaterThanOrEqual(4)
    for (let i = 1; i < rows.length; i++) expect(devDelta(rows[i - 1], 'staerke')).toBeGreaterThanOrEqual(devDelta(rows[i], 'staerke'))
    const row = rows.find((r) => r.player.id === squad[3].id)!
    expect(row.startMd).toBe(0)
    expect(row.from.strength).toBe(squad[3].dev![0][1])
    // Neuzugang ohne Verlauf: beginnt beim aktuellen Stand
    delete squad[0].dev
    const fresh = seasonDevelopment(g).find((r) => r.player.id === squad[0].id)!
    expect(fresh.startMd).toBe(g.season.played)
    expect(devDelta(fresh, 'staerke')).toBe(0)
    expect(seasonDevelopment(g, 'u19').length).toBe(youthSquad(g).length)
  })

  it('Kennzahlen: Schnitt, Marktwert, Auf- und Absteiger', () => {
    const g = structuredClone(mid)
    const squad = squadOf(g, g.userTeamId)
    for (const p of squad) p.dev = [[0, p.strength, p.marketValue, 5, 60, 0]]
    squad[0].strength += 2
    squad[1].strength -= 1
    squad[1].marketValue -= 1000
    const sum = developmentSummary(seasonDevelopment(g))
    expect(sum.up).toBe(1)
    expect(sum.down).toBe(1)
    expect(sum.best!.player.id).toBe(squad[0].id)
    expect(sum.worst!.player.id).toBe(squad[1].id)
    expect(sum.avgTo - sum.avgFrom).toBeCloseTo(1 / squad.length, 5)
    expect(sum.valueTo - sum.valueFrom).toBe(-1000)
    expect(developmentSummary([])).toMatchObject({ count: 0, avgFrom: 0, up: 0 })
  })

  it('Sommer: Ende der Vorsaison bis Saisonstart, junge wachsen, alte bauen ab', () => {
    const rows = summerDevelopment(next)
    expect(rows.length).toBeGreaterThan(10)
    for (const r of rows) {
      const g = r.player.growth!.find((x) => x[0] === next.season.number - 1)!
      expect(r.from).toEqual({ strength: g[1], value: g[2] })
      expect(r.to.strength).toBe(r.player.dev![0][1])
      expect(r.startMd).toBe(-1)
    }
    const young = rows.filter((r) => r.player.age <= 21 && r.player.potential > r.from.strength)
    const old = rows.filter((r) => r.player.age >= 32)
    if (young.length) expect(young.reduce((s, r) => s + devDelta(r, 'staerke'), 0)).toBeGreaterThan(0)
    if (old.length) expect(old.reduce((s, r) => s + devDelta(r, 'staerke'), 0)).toBeLessThan(0)
    expect(summerDevelopment(start)).toEqual([])
  })
})

describe('Verlauf je Spieler', () => {
  it('Stärke und Marktwert mit Saisonstart als Bezug, Note umgekehrt und nur benotet', () => {
    const p = squadOf(mid, mid.userTeamId).find((x) => x.dev!.some((d) => d[5] > 0))!
    const s = playerTrend(mid, p, 'staerke')
    expect(s.points.map((x) => x.matchday)).toEqual(p.dev!.map((d) => d[0]))
    expect(s.reference).toEqual({ value: p.dev![0][1], label: 'Saisonstart' })
    expect(s.points[0].note).toBe('Saisonstart')
    expect(s.points[1].note).toMatch(/^\d+:\d+ (gegen|bei) |spielfrei/)
    expect(s.rounds).toBeGreaterThan(6)
    const n = playerTrend(mid, p, 'note')
    expect(n.invert).toBe(true)
    expect(n.points.every((x) => x.value >= 1 && x.value <= 6 && x.matchday > 0)).toBe(true)
    expect(n.reference!.value).toBe(3.5)
    expect(playerTrend(mid, p, 'moral').reference!.value).toBe(25)
    expect(playerTrend(mid, p, 'form').domain).toEqual([1, 10])
    expect(playerTrendKinds(mid, p)).toEqual(['staerke', 'marktwert', 'form', 'moral', 'note'])
  })

  it('U19 nur Stärke und Marktwert; ohne Verlauf leer', () => {
    const y = youthSquad(mid)[0]
    expect(playerTrendKinds(mid, y)).toEqual(['staerke', 'marktwert'])
    const g = structuredClone(mid)
    const p = squadOf(g, g.userTeamId)[0]
    delete p.dev
    expect(playerTrend(g, p, 'staerke').points).toEqual([])
    expect(playerTrend(g, p, 'staerke').reference).toBeUndefined()
  })
})

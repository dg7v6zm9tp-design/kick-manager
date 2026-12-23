import { describe, expect, it } from 'vitest'
import type { GameState, Player } from '../types'
import { better, compareCandidates, comparePlayers, compareScore, scorerRate } from './compare'
import { positionGroup } from './lineup'
import { squadOf, userLeague } from './query'
import { makeCareer, playRound } from './testkit'
import { youthIdsOf, youthSquad } from './youth'

let g: GameState = makeCareer(3)
for (let i = 0; i < 4; i++) g = playRound(g)
const own = squadOf(g, g.userTeamId)
const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
const foreign = squadOf(g, other)

const row = (sections: ReturnType<typeof comparePlayers>, title: string, label: string) =>
  sections.find((s) => s.title.startsWith(title))!.rows.find((r) => r.label === label)!

describe('better', () => {
  it('höher oder niedriger besser, Gleichstand und fehlende Werte neutral', () => {
    expect(better(5, 3)).toBe('a')
    expect(better(3, 5)).toBe('b')
    expect(better(2.5, 3, true)).toBe('a')
    expect(better(4, 4)).toBeNull()
    expect(better(null, 4)).toBeNull()
  })
})

describe('comparePlayers', () => {
  it('drei Abschnitte, Stärke und Note richtig markiert', () => {
    const [a, b] = [...own].sort((x, y) => y.strength - x.strength)
    const s = comparePlayers(g, a, b)
    expect(s.map((x) => x.title)).toEqual(['Werte', `Saison ${g.season.label}`, 'Karriere'])
    const strength = row(s, 'Werte', 'Stärke')
    expect(strength.a).toBe(String(a.strength))
    expect(strength.better).toBe(a.strength > b.strength ? 'a' : a.strength < b.strength ? 'b' : null)
    expect(row(s, 'Werte', 'Alter').better).toBeNull()
    expect(row(s, 'Werte', 'Marktwert').better).toBeNull()
    const x: Player = { ...a, stats: { ...a.stats, gradeSum: 250, graded: 1 } }
    const y: Player = { ...b, stats: { ...b.stats, gradeSum: 400, graded: 1 } }
    expect(row(comparePlayers(g, x, y), 'Saison', 'Ø Note').better).toBe('a')
  })

  it('geschätztes Potenzial nur ohne Überschneidung als besser markiert', () => {
    const mine = own[0]
    const theirs = foreign[0]
    const s = comparePlayers(g, mine, theirs)
    const pot = row(s, 'Werte', 'Potenzial')
    expect(pot.a).toBe(String(mine.potential))
    expect(pot.b).toMatch(/^ca\. \d+–\d+$/)
    const [lo, hi] = pot.b.slice(4).split('–').map(Number)
    const expected = hi < mine.potential ? 'a' : lo > mine.potential ? 'b' : null
    expect(pot.better).toBe(expected)
  })

  it('Karriere zählt die laufende Saison mit', () => {
    const p = own.find((x) => x.stats.apps > 0)!
    const q: Player = { ...p, career: [[0, g.userTeamId, 20, 5, 3]] }
    const s = comparePlayers(g, q, p)
    expect(row(s, 'Karriere', 'Einsätze').a).toBe(String(20 + p.stats.apps))
    expect(row(s, 'Karriere', 'Einsätze').better).toBe('a')
  })

  it('compareScore zählt die Vorsprünge', () => {
    const s = comparePlayers(g, own[0], own[1])
    const score = compareScore(s)
    const all = s.flatMap((x) => x.rows)
    expect(score.a).toBe(all.filter((r) => r.better === 'a').length)
    expect(score.b).toBe(all.filter((r) => r.better === 'b').length)
  })

  it('Scorer je Spiel erst ab drei Einsätzen', () => {
    const p = own[0]
    expect(scorerRate({ stats: { ...p.stats, apps: 2, goals: 2, assists: 0 } })).toBeNull()
    expect(scorerRate({ stats: { ...p.stats, apps: 4, goals: 2, assists: 2 } })).toBe(1)
  })
})

describe('compareCandidates', () => {
  it('Kader: eigene Spieler und Jugend, ohne den Spieler selbst, Stärkste zuerst', () => {
    const p = own[0]
    const list = compareCandidates(g, p, { scope: 'kader', limit: 500 })
    expect(list.some((x) => x.id === p.id)).toBe(false)
    expect(list.every((x) => x.teamId === g.userTeamId || youthIdsOf(g.userTeamId).includes(x.teamId!))).toBe(true)
    expect(list.length).toBe(own.length - 1 + youthSquad(g).length)
    for (let i = 1; i < list.length; i++) expect(list[i - 1].strength).toBeGreaterThanOrEqual(list[i].strength)
  })

  it('Liga: andere Vereine, Positionsgruppe und Namensfilter', () => {
    const p = own.find((x) => x.position === 'ST')!
    const list = compareCandidates(g, p, { scope: 'liga', group: 'Sturm', limit: 500 })
    expect(list.some((x) => x.teamId === other)).toBe(true)
    expect(list.every((x) => positionGroup(x.position) === 'Sturm')).toBe(true)
    const target = foreign[0]
    const byName = compareCandidates(g, p, { scope: 'liga', query: target.lastName.toUpperCase(), limit: 500 })
    expect(byName.some((x) => x.id === target.id)).toBe(true)
    expect(byName.every((x) => `${x.firstName} ${x.lastName}`.toLowerCase().includes(target.lastName.toLowerCase()))).toBe(true)
    expect(compareCandidates(g, p, { scope: 'liga', limit: 5 })).toHaveLength(5)
  })
})

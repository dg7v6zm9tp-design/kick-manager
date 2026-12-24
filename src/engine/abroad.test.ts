import { describe, expect, it } from 'vitest'
import { ABROAD_COUNTRIES, abroadCountry } from '../data/abroad'
import { NAME_POOLS } from '../data/names'
import type { GameState } from '../types'
import {
  abroadMatchday,
  abroadNewSeason,
  abroadOf,
  createFinds,
  dropFind,
  estimateWidth,
  maxMissions,
  missionBlocker,
  recallScout,
  sendScout,
  signAbroad,
  signAbroadBlocker,
  tripCost,
  tripDays,
} from './abroad'
import { squadOf, teamById, userLeague } from './query'
import { setStaff } from './staff'
import { finishSeason, makeCareer, playRound } from './testkit'
import { levelMean } from './world'
import { createRng } from './rng'

function rich(g: GameState): GameState {
  const s = structuredClone(g)
  teamById(s, s.userTeamId).balance = 50_000_000
  return s
}

/** Reise starten und bis zum Bericht spielen */
function withReport(seed = 1, country = 'NED', focus: 'talente' | 'schnaeppchen' | 'verstaerkung' = 'talente'): GameState {
  let s = sendScout(rich(makeCareer(seed, 6)), country, focus).state
  const ready = s.abroad!.missions[0].readyAt
  while (s.season.played < ready) s = playRound(s)
  return s
}

describe('Länder', () => {
  it('alle Länder haben Namenslisten und sinnvolle Werte', () => {
    expect(ABROAD_COUNTRIES.length).toBeGreaterThanOrEqual(20)
    for (const c of ABROAD_COUNTRIES) {
      expect(NAME_POOLS[c.id], c.id).toBeDefined()
      expect(c.days).toBeGreaterThanOrEqual(2)
      expect(c.adapt).toBeLessThanOrEqual(2)
    }
  })
})

describe('Reisen', () => {
  it('kostet Geld, belegt einen Scout, Dauer nach Land und Chefscout', () => {
    const g = rich(makeCareer(1, 6))
    const c = abroadCountry('BRA')!
    expect(maxMissions(g)).toBe(1)
    const balance = teamById(g, g.userTeamId).balance
    const r = sendScout(g, 'BRA', 'talente', 'ST')
    expect(r.outcome).toBe('angenommen')
    const m = abroadOf(r.state).missions[0]
    expect(m).toMatchObject({ country: 'BRA', focus: 'talente', position: 'ST', readyAt: c.days })
    expect(teamById(r.state, r.state.userTeamId).balance).toBe(balance - tripCost(g, c))
    expect(r.state.ledger.at(-1)!.kind).toBe('scouting')
    expect(missionBlocker(r.state, 'NED')).toMatch(/Alle Scouts sind unterwegs/)
    // Chefscout: mehr Reisen, kürzer, genauer
    const staffed = setStaff(g, 'scout', 3).state
    expect(maxMissions(staffed)).toBe(4)
    expect(tripDays(staffed, c)).toBe(c.days - 1)
    expect(estimateWidth(staffed, c)).toBeLessThan(estimateWidth(g, c))
    const two = sendScout(sendScout(staffed, 'BRA', 'talente').state, 'BRA', 'talente')
    expect(two.message).toMatch(/schon ein Scout/)
    // abbrechen
    expect(abroadOf(recallScout(r.state, m.id).state).missions).toHaveLength(0)
  })

  it('ohne Geld keine Reise', () => {
    const g = makeCareer(1, 6)
    teamById(g, g.userTeamId).balance = 0
    expect(missionBlocker(g, 'AUT')).toMatch(/fehlt das Geld/)
  })
})

describe('Berichte', () => {
  it('nach der Reise: Spieler aus dem Land, Spannen enthalten die wahren Werte', () => {
    const s = withReport(1, 'NED', 'talente')
    const a = abroadOf(s)
    expect(a.missions).toHaveLength(0)
    expect(a.finds.length).toBeGreaterThanOrEqual(3)
    expect(s.news.some((n) => n.text.startsWith('Scoutbericht aus Niederlande'))).toBe(true)
    for (const f of a.finds) {
      const p = f.player
      expect(s.players[p.id]).toBeUndefined()
      expect(p.nation).toBe('NED')
      expect(p.age).toBeLessThanOrEqual(20)
      expect(p.strength).toBeGreaterThanOrEqual(f.strength[0])
      expect(p.strength).toBeLessThanOrEqual(f.strength[1])
      expect(p.potential).toBeGreaterThanOrEqual(f.potential[0])
      expect(p.potential).toBeLessThanOrEqual(f.potential[1])
      expect(f.fee).toBeGreaterThan(0)
      expect(f.potential[0]).toBeGreaterThanOrEqual(f.strength[0])
      expect(f.potential[1]).toBeGreaterThanOrEqual(f.strength[1])
    }
  })

  it('Schwerpunkte: Talente jung mit Potenzial, Schnäppchen billig, Verstärkungen stark', () => {
    const g = rich(makeCareer(2, 6))
    const ids = { next: (p: string) => `${p}t${g.nextId++}` }
    const rng = createRng('test')
    const mean = levelMean(userLeague(g).level)
    const make = (focus: 'talente' | 'schnaeppchen' | 'verstaerkung') =>
      createFinds(g, { id: 'm', country: 'POL', focus, season: 1, readyAt: 0, cost: 0 }, ids, rng)
    const talents = make('talente')
    const bargains = make('schnaeppchen')
    const strong = make('verstaerkung')
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
    expect(avg(talents.map((f) => f.player.potential - f.player.strength))).toBeGreaterThan(8)
    expect(avg(strong.map((f) => f.player.strength))).toBeGreaterThan(mean)
    expect(avg(bargains.map((f) => f.fee / f.player.marketValue))).toBeLessThan(avg(strong.map((f) => f.fee / f.player.marketValue)))
  })

  it('Position vorgeben', () => {
    const g = rich(makeCareer(2, 6))
    const ids = { next: (p: string) => `${p}t${g.nextId++}` }
    const finds = createFinds(g, { id: 'm', country: 'AUT', focus: 'schnaeppchen', position: 'TW', season: 1, readyAt: 0, cost: 0 }, ids, createRng('x'))
    expect(finds.every((f) => f.player.position === 'TW')).toBe(true)
  })

  it('Konkurrenz schlägt zu, Berichte laufen mit dem Transferfenster ab', () => {
    let s = withReport(3, 'POL', 'schnaeppchen')
    const n = abroadOf(s).finds.length
    for (let i = 0; i < 12; i++) {
      s = structuredClone(s)
      s.season.played++
      abroadMatchday(s)
    }
    expect(abroadOf(s).finds.length).toBeLessThanOrEqual(n)
    // nach dem Winterfenster ist alles weg
    const late = structuredClone(s)
    late.season.played = 40
    abroadMatchday(late)
    expect(abroadOf(late).finds).toHaveLength(0)
  })
})

describe('Verpflichten', () => {
  it('nur im Transferfenster; dann mit Ablöse, Gehalt und Eingewöhnung in den Kader', () => {
    const s = withReport(1, 'NED', 'talente')
    const f = abroadOf(s).finds[0]
    expect(signAbroadBlocker(s, f)).toMatch(/Transferfenster/)
    // Fenster offen (Winterpause simulieren)
    const open = structuredClone(s)
    open.season.played = 0
    const before = squadOf(open, open.userTeamId).length
    const balance = teamById(open, open.userTeamId).balance
    const r = signAbroad(open, f.id)
    expect(r.outcome).toBe('angenommen')
    const p = r.state.players[f.player.id]
    expect(p).toMatchObject({ teamId: open.userTeamId, salary: f.salary, contractYears: 3, nation: 'NED' })
    expect(squadOf(r.state, open.userTeamId)).toHaveLength(before + 1)
    expect(teamById(r.state, open.userTeamId).balance).toBe(balance - f.fee)
    expect(abroadOf(r.state).finds.some((x) => x.id === f.id)).toBe(false)
    expect(r.state.transferLog!.at(-1)!.fromName).toContain('Niederlande')
    expect(r.state.achievements.auslandstransfer).toBeDefined()
    expect(r.message).toMatch(/^Transfer aus Niederlande/)
  })

  it('ablegen, Sommerpause und Jobwechsel', () => {
    const s = withReport(1, 'AUT', 'schnaeppchen')
    const f = abroadOf(s).finds[0]
    expect(abroadOf(dropFind(s, f.id).state).finds).toHaveLength(abroadOf(s).finds.length - 1)
    // offene Reise wird in der Sommerpause geliefert
    const end = finishSeason(sendScout(rich(makeCareer(1, 6)), 'SWE', 'verstaerkung').state)
    const pending = structuredClone(end)
    pending.abroad!.missions.push({ id: 'x', country: 'DEN', focus: 'talente', season: end.season.number, readyAt: 99, cost: 0 })
    const ids = { next: (p: string) => `${p}${pending.nextId++}` }
    const news = abroadNewSeason(pending, ids)
    expect(news.some((t) => t.includes('Dänemark'))).toBe(true)
    expect(pending.abroad!.missions).toHaveLength(0)
  })
})

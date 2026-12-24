import { describe, expect, it } from 'vitest'
import type { GameState, Legend } from '../types'
import { fansOf } from './fans'
import {
  alumniOf,
  HISTORIC_COUNT,
  hireLegend,
  hireLegendBlocker,
  historicAlumni,
  LEGEND_FAN_BOOST,
  LEGEND_MAX_AGE,
  LEGEND_MIN_APPS,
  legendLevel,
  legendOnStaff,
  legendRoles,
  legendsOnStaff,
} from './legends'
import { startNewSeason } from './newseason'
import { squadOf, teamById } from './query'
import { LEGEND_FIRE_MOOD, memberSalary, setStaff, staffPayroll, staffSalary, youthCoachBonus, youthCoachGrowth } from './staff'
import { finishSeason, makeCareer } from './testkit'
import { youthSquad } from './youth'

function rich(g: GameState): GameState {
  const s = structuredClone(g)
  teamById(s, s.userTeamId).balance = 50_000_000
  return s
}

/** Spielstand mit einer echten, schon zurückgetretenen Legende im Museum */
function withRetired(apps = 160, goals = 30, age = 36): GameState {
  const s = rich(makeCareer(1, 8))
  const legend: Legend = { id: 'ex-1', firstName: 'Max', lastName: 'Treu', position: 'IV', age, apps, goals, from: 1, to: 1 }
  s.legends = { [s.userTeamId]: [legend] }
  return s
}

describe('Ehemalige', () => {
  it('erfundene Vereinsikonen: fest je Spielstand und Verein, vor Spielbeginn', () => {
    const g = makeCareer(1, 8)
    const a = historicAlumni(g, g.userTeamId)
    expect(a).toHaveLength(HISTORIC_COUNT)
    expect(historicAlumni(g, g.userTeamId)).toEqual(a)
    expect(historicAlumni(g, 'anderer-verein')).not.toEqual(a)
    for (const x of a) {
      expect(x.historic).toBe(true)
      expect(x.to).toBeLessThanOrEqual(0)
      expect(x.from).toBeLessThan(x.to)
      expect(x.age).toBeGreaterThanOrEqual(36)
    }
    // mit jeder Saison ein Jahr älter
    const later = { ...g, season: { ...g.season, number: g.season.number + 5 } }
    expect(historicAlumni(later, g.userTeamId)[0].age).toBe(a[0].age + 5)
  })

  it('echte Legenden nach dem Karriereende, ab 40 Spielen, nicht zu alt', () => {
    const g = withRetired()
    const list = alumniOf(g)
    expect(list.some((a) => a.id === 'ex-1' && !a.historic)).toBe(true)
    for (let i = 1; i < list.length; i++) expect(list[i - 1].apps).toBeGreaterThanOrEqual(list[i].apps)
    expect(alumniOf(withRetired(LEGEND_MIN_APPS - 1)).some((a) => a.id === 'ex-1')).toBe(false)
    expect(alumniOf(withRetired(100, 10, LEGEND_MAX_AGE + 1)).some((a) => a.id === 'ex-1')).toBe(false)
    // noch aktiv: keine Rückkehr
    const active = withRetired()
    const p = squadOf(active, active.userTeamId)[0]
    active.legends![active.userTeamId][0].id = p.id
    expect(alumniOf(active).some((a) => a.id === p.id)).toBe(false)
  })

  it('Stufe nach Einsätzen und Toren, Torwarttrainer nur für frühere Torhüter', () => {
    expect(legendLevel({ apps: 60, goals: 5 })).toBe(1)
    expect(legendLevel({ apps: 130, goals: 5 })).toBe(2)
    expect(legendLevel({ apps: 190, goals: 70 })).toBe(3)
    expect(legendLevel({ apps: 260, goals: 0 })).toBe(3)
    expect(legendRoles({ position: 'TW' })).toContain('torwart')
    expect(legendRoles({ position: 'ST' })).not.toContain('torwart')
    expect(legendRoles({ position: 'ST' })).toContain('jugend')
  })
})

describe('Rückkehr in den Trainerstab', () => {
  it('günstiger, Fans freuen sich, Meldung und Statistik', () => {
    const g = withRetired()
    const mood = fansOf(g).mood
    const r = hireLegend(g, 'ex-1', 'co')
    expect(r.outcome).toBe('angenommen')
    const m = r.state.staff.co!
    expect(m).toMatchObject({ name: 'Max Treu', level: 2, legendId: 'ex-1' })
    expect(memberSalary(r.state, 'co')).toBe(staffSalary(r.state, 2, 'co', true))
    expect(memberSalary(r.state, 'co')).toBeLessThan(staffSalary(r.state, 2, 'co'))
    expect(staffPayroll(r.state)).toBe(memberSalary(r.state, 'co'))
    expect(fansOf(r.state).mood).toBeCloseTo(Math.min(100, mood + LEGEND_FAN_BOOST), 1)
    expect(r.state.news.some((n) => n.text.startsWith('Rückkehr einer Legende: Max Treu'))).toBe(true)
    expect(r.state.stats.legendHires).toBe(1)
    expect(legendOnStaff(r.state, 'ex-1')).toBe('co')
    expect(legendsOnStaff(r.state)).toBe(1)
    expect(r.state.achievements.heimkehr).toBeDefined()
  })

  it('nur eine Aufgabe je Legende, Torwarttrainer nur als früherer Torhüter', () => {
    const g = hireLegend(withRetired(), 'ex-1', 'co').state
    const a = alumniOf(g).find((x) => x.id === 'ex-1')
    expect(hireLegendBlocker(g, a, 'jugend')).toMatch(/arbeitet schon als Co-Trainer/)
    expect(hireLegendBlocker(g, a, 'torwart')).toMatch(/kein Torhüter/)
    expect(hireLegend(g, 'gibt-es-nicht', 'co').outcome).toBe('fehler')
  })

  it('ersetzt den bisherigen Mitarbeiter; eine Legende zu entlassen kostet Stimmung', () => {
    let g = setStaff(withRetired(), 'jugend', 1).state
    const before = g.staff.jugend!.name
    g = hireLegend(g, 'ex-1', 'jugend').state
    expect(g.staff.jugend!.legendId).toBe('ex-1')
    expect(g.news.some((n) => n.text.startsWith('Rückkehr einer Legende') && n.text.includes(`${before} verlässt den Verein`))).toBe(true)
    const mood = fansOf(g).mood
    g = setStaff(g, 'jugend', 0).state
    expect(g.staff.jugend).toBeUndefined()
    expect(fansOf(g).mood).toBeCloseTo(mood - LEGEND_FIRE_MOOD, 1)
  })

  it('ohne Geld oder ohne Verein keine Rückkehr', () => {
    const g = withRetired()
    teamById(g, g.userTeamId).balance = 0
    const a = alumniOf(g).find((x) => x.id === 'ex-1')
    expect(hireLegendBlocker(g, a, 'co')).toMatch(/fehlt das Geld/)
    expect(hireLegendBlocker({ ...withRetired(), gameOver: true }, a, 'co')).toMatch(/Ohne Verein/)
  })
})

describe('Jugendtrainer', () => {
  it('Wirkung je Stufe, günstiger als andere Rollen', () => {
    expect(youthCoachGrowth(0)).toBe(0)
    expect(youthCoachGrowth(2)).toBe(0.5)
    expect(youthCoachBonus(3)).toBe(3)
    const g = rich(makeCareer(1, 8))
    expect(staffSalary(g, 2, 'jugend')).toBeLessThan(staffSalary(g, 2, 'co'))
  })

  it('Talente wachsen mit Jugendtrainer schneller', () => {
    const end = finishSeason(makeCareer(2, 8))
    const withCoach = structuredClone(end)
    withCoach.staff.jugend = { name: 'Test', level: 3 }
    const sum = (g: GameState) => youthSquad(g).reduce((s, p) => s + p.strength, 0)
    const ids = new Set(youthSquad(end).map((p) => p.id))
    const a = startNewSeason(end)
    const b = startNewSeason(withCoach)
    const same = (g: GameState) => ({ ...g, players: Object.fromEntries(Object.entries(g.players).filter(([id]) => ids.has(id))) }) as GameState
    expect(sum(same(b))).toBeGreaterThan(sum(same(a)))
  })
})

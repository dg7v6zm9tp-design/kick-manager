import { beforeAll, describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import { acceptJob, generateJobOffers } from './jobs'
import { startNewSeason } from './newseason'
import { leagueById, squadOf, teamById, userLeague } from './query'
import { createRng } from './rng'
import { finishSeason, makeCareer } from './testkit'

let end: GameState
beforeAll(() => {
  end = finishSeason(makeCareer(41, 8, 4))
}, 30_000)

const levelOf = (g: GameState, teamId: string) => {
  const t = teamById(g, teamId)
  return leagueById(g, g.transition?.moves[t.id] ?? t.leagueId)!.level
}

describe('Jobangebote', () => {
  it('nach einer Entlassung bieten gleich starke oder schwächere Vereine einen Job an', () => {
    const offers = generateJobOffers(end, 'entlassen', createRng(1))
    expect(offers.length).toBeGreaterThanOrEqual(2)
    const own = levelOf(end, end.userTeamId)
    for (const o of offers) {
      expect(o.teamId).not.toBe(end.userTeamId)
      expect(levelOf(end, o.teamId)).toBeGreaterThanOrEqual(own)
      expect(levelOf(end, o.teamId)).toBeLessThanOrEqual(own + 2)
      expect(o.text).toContain(teamById(end, o.teamId).name)
    }
    expect(new Set(offers.map((o) => o.teamId)).size).toBe(offers.length)
  })

  it('nach einem Aufstieg melden sich Vereine aus höheren Klassen', () => {
    const s = structuredClone(end)
    s.history[s.history.length - 1] = { ...s.history[s.history.length - 1], move: 'auf', place: 1, objectiveMet: true }
    const offers = generateJobOffers(s, 'erfolg', createRng(2))
    expect(offers.length).toBeGreaterThan(0)
    const own = levelOf(s, s.userTeamId)
    for (const o of offers) expect(levelOf(s, o.teamId)).toBeLessThanOrEqual(own)
  })

  it('nach einer mittelmäßigen Saison gibt es keine Angebote', () => {
    const s = structuredClone(end)
    s.history[s.history.length - 1] = { ...s.history[s.history.length - 1], move: null, place: 9, objectiveMet: false }
    expect(generateJobOffers(s, 'erfolg', createRng(3))).toEqual([])
  })

  it('ein angenommenes Angebot wechselt den Verein zur neuen Saison', () => {
    const s = structuredClone(end)
    s.gameOver = true
    s.jobOffers = generateJobOffers(s, 'entlassen', createRng(4))
    const offer = s.jobOffers[0]
    const taken = acceptJob(s, offer.teamId)
    expect(taken.userTeamId).toBe(offer.teamId)
    expect(taken.gameOver).toBe(false)
    expect(taken.jobOffers).toEqual([])
    expect(taken.news.slice(-2).map((n) => n.text).join(' ')).toContain('Neuer Job')
    const next = startNewSeason(taken)
    expect(next.userTeamId).toBe(offer.teamId)
    expect(userLeague(next).teamIds).toContain(offer.teamId)
    expect(squadOf(next, offer.teamId).length).toBeGreaterThanOrEqual(18)
    expect(next.season.objective.label).not.toBe('')
  })

  it('ohne passendes Angebot oder vor Saisonende ändert sich nichts', () => {
    expect(acceptJob(end, 'gibt-es-nicht')).toBe(end)
    const running = makeCareer(42)
    expect(acceptJob({ ...running, jobOffers: [{ teamId: running.teams[0].id, text: '' }] }, running.teams[0].id).userTeamId).toBe(running.userTeamId)
  })
})

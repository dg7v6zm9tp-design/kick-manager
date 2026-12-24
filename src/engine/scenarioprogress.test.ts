import { describe, expect, it } from 'vitest'
import type { Difficulty, ScenarioRun } from '../types'
import {
  attemptOf,
  attemptsFor,
  bestDifficulty,
  bestRun,
  emptyProgress,
  MAX_ATTEMPTS,
  MAX_STARS,
  mergeAttempt,
  overallProgress,
  parseProgress,
  starsFor,
  type ScenarioAttempt,
} from './scenarioprogress'
import { SCENARIOS } from './scenarios'

function attempt(id: string, d: Difficulty, status: ScenarioRun['status'], runId = `${id}:${d}:${status}`, seasons?: number): ScenarioAttempt {
  return { runId, id, difficulty: d, status, club: 'FC Test', at: '2026-01-01T00:00:00Z', ...(seasons ? { seasons } : {}) }
}

describe('Fortschritt über alle Spielstände', () => {
  it('Status steigt nur, gleicher Stand ändert nichts', () => {
    let p = emptyProgress()
    p = mergeAttempt(p, attempt('dorf', 'normal', 'laeuft', 'r1'))
    expect(p.attempts).toHaveLength(1)
    const same = mergeAttempt(p, attempt('dorf', 'normal', 'laeuft', 'r1'))
    expect(same).toBe(p)
    p = mergeAttempt(p, attempt('dorf', 'normal', 'geschafft', 'r1', 9))
    expect(p.attempts[0].status).toBe('geschafft')
    // ein älterer Spielstand setzt nichts zurück
    expect(mergeAttempt(p, attempt('dorf', 'normal', 'laeuft', 'r1'))).toBe(p)
    expect(mergeAttempt(p, attempt('dorf', 'normal', 'gescheitert', 'r1'))).toBe(p)
  })

  it('Sterne: bester Schwierigkeitsgrad zählt', () => {
    let p = emptyProgress()
    p = mergeAttempt(p, attempt('dorf', 'leicht', 'geschafft', 'a', 12))
    p = mergeAttempt(p, attempt('dorf', 'schwer', 'gescheitert', 'b'))
    expect(starsFor(p, 'dorf')).toBe(1)
    p = mergeAttempt(p, attempt('dorf', 'normal', 'geschafft', 'c', 10))
    p = mergeAttempt(p, attempt('dorf', 'leicht', 'geschafft', 'd', 8))
    expect(bestDifficulty(p, 'dorf')).toBe('normal')
    expect(starsFor(p, 'dorf')).toBe(2)
    expect(starsFor(p, 'meister')).toBe(0)
    expect(bestRun(p, 'dorf', 'leicht')!.seasons).toBe(8)
    expect(attemptsFor(p, 'dorf')).toEqual({ total: 4, won: 3, lost: 1, running: 0 })
  })

  it('Gesamtfortschritt mit Rang', () => {
    expect(MAX_STARS).toBe(SCENARIOS.length * 3)
    expect(overallProgress(emptyProgress())).toMatchObject({ stars: 0, solved: 0, title: 'Neuling' })
    let p = emptyProgress()
    for (const s of SCENARIOS) p = mergeAttempt(p, attempt(s.id, 'schwer', 'geschafft'))
    expect(overallProgress(p)).toMatchObject({ stars: MAX_STARS, share: 1, solved: SCENARIOS.length, perfect: SCENARIOS.length, title: 'Fußballlegende', next: null })
    let half = emptyProgress()
    for (const s of SCENARIOS.slice(0, 7)) half = mergeAttempt(half, attempt(s.id, 'schwer', 'geschafft'))
    const o = overallProgress(half)
    expect(o.stars).toBe(21)
    expect(o.title).toBe('Krisenmanager')
    expect(o.next!.title).toBe('Meistertrainer')
  })

  it('aus dem Spielstand und robust beim Lesen', () => {
    expect(attemptOf({}, 'x')).toBeNull()
    const a = attemptOf(
      {
        scenario: { id: 'pleite', runId: '1:pleite:schwer', difficulty: 'schwer', clubId: 't1', clubName: 'FC Pleite', startSeason: 1, deadline: 2, status: 'geschafft', ended: '2026/27', seasons: 2 },
      },
      'jetzt',
    )!
    expect(a).toMatchObject({ runId: '1:pleite:schwer', club: 'FC Pleite', status: 'geschafft', seasons: 2, at: 'jetzt' })
    expect(parseProgress(null).attempts).toEqual([])
    expect(parseProgress({ attempts: [a, { runId: 3 }, { ...a, difficulty: 'extrem' }] }).attempts).toEqual([a])
    expect(parseProgress(JSON.parse(JSON.stringify({ version: 1, attempts: [a] }))).attempts).toHaveLength(1)
  })

  it('begrenzt die Liste, Geschaffte bleiben', () => {
    let p = emptyProgress()
    p = mergeAttempt(p, attempt('dorf', 'schwer', 'geschafft', 'gold'))
    for (let i = 0; i < MAX_ATTEMPTS + 5; i++) p = mergeAttempt(p, attempt('meister', 'leicht', 'gescheitert', `r${i}`))
    expect(p.attempts).toHaveLength(MAX_ATTEMPTS)
    expect(p.attempts.some((x) => x.runId === 'gold')).toBe(true)
  })
})

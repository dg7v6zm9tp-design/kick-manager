import { describe, expect, it } from 'vitest'
import type { GameState, SeasonSummary } from '../types'
import { ACHIEVEMENT_GROUPS, ACHIEVEMENTS, achievementById, seasonsAtClub, unlockAchievements } from './achievements'
import { LAST_PLACE_GOAL } from './table'
import { finishSeason, makeCareer } from './testkit'

function summary(g: GameState, season: number, extra: Partial<SeasonSummary> = {}): SeasonSummary {
  return {
    season,
    label: `S${season}`,
    league: 'Testliga',
    level: 8,
    teamId: g.userTeamId,
    place: 5,
    points: 40,
    goalsFor: 40,
    goalsAgainst: 35,
    champion: 'Irgendwer',
    topScorer: null,
    objective: { targetPlace: 7, label: 'Obere Tabellenhälfte', kind: 'platz' },
    objectiveMet: true,
    move: null,
    ...extra,
  }
}

const unlocked = (g: GameState) => Object.keys(g.achievements)

describe('Erfolge', () => {
  it('haben eindeutige IDs, Texte und bekannte Gruppen', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length)
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(20)
    for (const a of ACHIEVEMENTS) {
      expect(ACHIEVEMENT_GROUPS).toContain(a.group)
      expect(a.title.length).toBeGreaterThan(2)
      expect(a.text).toMatch(/\.$/)
    }
    expect(achievementById('meister')?.title).toBe('Meister')
  })

  it('schaltet einmalig frei und meldet es', () => {
    const g = makeCareer(1)
    expect(unlockAchievements(g)).toEqual([])
    g.stats.wins = 1
    const fresh = unlockAchievements(g)
    expect(fresh.map((a) => a.id)).toEqual(['erster-sieg'])
    expect(g.achievements['erster-sieg']).toEqual({ season: g.season.label, matchday: g.season.played })
    expect(g.news.at(-1)).toMatchObject({ kind: 'erfolg' })
    expect(g.news.at(-1)!.text).toContain('Erster Sieg')
    expect(unlockAchievements(g)).toEqual([])
  })

  it('schaltet ohne Verein nichts frei', () => {
    const g = makeCareer(1)
    g.stats.wins = 3
    g.gameOver = true
    expect(unlockAchievements(g)).toEqual([])
    expect(unlocked(g)).toEqual([])
  })

  it('erkennt Serien über mehrere Saisons', () => {
    const g = makeCareer(2)
    g.history = [summary(g, 1, { move: 'auf' }), summary(g, 2), summary(g, 3, { move: 'auf' })]
    unlockAchievements(g)
    expect(unlocked(g)).toContain('aufstieg')
    expect(unlocked(g)).not.toContain('durchmarsch')
    expect(unlocked(g)).toContain('zielstrebig')
    g.history.push(summary(g, 4, { move: 'auf' }))
    unlockAchievements(g)
    expect(unlocked(g)).toContain('durchmarsch')
  })

  it('zählt Titel nur bei bis zum Ende betreuten Saisons', () => {
    const g = makeCareer(2)
    g.history = [summary(g, 1, { place: 1, dismissedAt: 10, dismissed: true })]
    unlockAchievements(g)
    expect(unlocked(g)).not.toContain('meister')
    g.history.push(summary(g, 2, { place: 1, objective: { targetPlace: 12, label: 'Klassenerhalt (Platz 12)', kind: 'klassenerhalt' } }))
    unlockAchievements(g)
    expect(unlocked(g)).toEqual(expect.arrayContaining(['meister', 'underdog']))
  })

  it('wertet den Titel als Außenseiter auch in der untersten Klasse', () => {
    const g = makeCareer(2)
    g.history = [summary(g, 1, { place: 1, level: 10, objective: { targetPlace: 13, label: LAST_PLACE_GOAL, kind: 'platz' } })]
    unlockAchievements(g)
    expect(unlocked(g)).toContain('underdog')
  })

  it('erkennt Torschützenkönig und Elf der Saison', () => {
    const g = makeCareer(2)
    const xi = Array.from({ length: 4 }, (_, i) => ({ playerId: `p${i}`, name: `P${i}`, teamId: g.userTeamId, position: 'ST' as const, apps: 20, goals: 5, assists: 1 }))
    g.history = [summary(g, 1, { topScorer: { name: 'Max Muster', team: 'X', goals: 21 }, ownTopScorer: { name: 'Max Muster', goals: 21 }, teamOfSeason: xi })]
    unlockAchievements(g)
    expect(unlocked(g)).toEqual(expect.arrayContaining(['torjaeger', 'starensemble']))
  })

  it('verlangt für den Weg vom Dorfplatz einen Start in der Kreisliga', () => {
    const g = makeCareer(2)
    g.history = [summary(g, 1, { level: 1 })]
    g.stats.startLevel = 7
    unlockAchievements(g)
    expect(unlocked(g)).toContain('oberhaus')
    expect(unlocked(g)).not.toContain('dorfplatz')
    g.stats.startLevel = 8
    unlockAchievements(g)
    expect(unlocked(g)).toContain('dorfplatz')
  })

  it('zählt Saisons beim aktuellen Verein', () => {
    const g = makeCareer(2)
    g.history = [summary(g, 1, { teamId: 'anderer' }), summary(g, 2), summary(g, 3)]
    expect(seasonsAtClub(g)).toBe(2)
    unlockAchievements(g)
    expect(unlocked(g)).toContain('jobwechsel')
    expect(unlocked(g)).not.toContain('vereinslegende')
    g.history.push(summary(g, 4), summary(g, 5), summary(g, 6))
    unlockAchievements(g)
    expect(unlocked(g)).toContain('vereinslegende')
  })

  it('werden im Spielverlauf freigeschaltet', () => {
    const g = finishSeason(makeCareer(4))
    expect(g.stats.wins).toBeGreaterThan(0)
    expect(g.achievements['erster-sieg']).toBeDefined()
    expect(g.news.some((n) => n.kind === 'erfolg' && n.text.includes('Erster Sieg'))).toBe(true)
  })
})

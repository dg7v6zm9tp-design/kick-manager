import { describe, expect, it } from 'vitest'
import type { GameState, MatchEvent, SeasonSummary } from '../types'
import { ACHIEVEMENT_GROUPS, ACHIEVEMENTS, achievementById, clubPath, euroStage, seasonsAtClub, stadiumBuilt, unlockAchievements } from './achievements'
import { userLeague } from './query'
import { matchFeats, recordUserMatch } from './stats'
import { LAST_PLACE_GOAL } from './table'
import { finishSeason, makeCareer, makePlayer } from './testkit'
import { recordTransfer } from './transfers'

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

  it('schenken beim Start keine Erfolge – auch nicht bei großen Vereinen', () => {
    for (const level of [1, 3, 5, 10]) {
      const g = makeCareer(4, level)
      const fresh = unlockAchievements(g).map((a) => a.id)
      // nur die erreichte Spielklasse selbst zählt sofort
      expect(fresh.every((id) => ['profi', 'zweite-liga', 'oberhaus'].includes(id))).toBe(true)
    }
  })

  it('zeigen den Fortschritt bei Zähl-Erfolgen', () => {
    const g = makeCareer(2)
    g.stats.wins = 37
    const a = achievementById('siege-100')!
    expect(a.progress!(g)).toEqual([37, 100])
    g.stats.wins = 140
    expect(a.progress!(g)).toEqual([100, 100])
    expect(a.done(g)).toBe(true)
    // ohne Zähler kein Fortschritt
    expect(achievementById('meister')!.progress).toBeUndefined()
  })

  it('erkennen Hattrick, Jokertor und Last-Minute-Siegtor', () => {
    const goal = (minute: number, side: 'home' | 'away', playerId: string, score: [number, number]): MatchEvent => ({ minute, type: 'goal', side, playerId, score })
    const events: MatchEvent[] = [
      goal(10, 'home', 'a', [1, 0]),
      goal(30, 'away', 'x', [1, 1]),
      goal(50, 'home', 'a', [2, 1]),
      { minute: 60, type: 'sub', side: 'home', playerId: 'b', inId: 'j', score: [2, 1] },
      goal(70, 'away', 'x', [2, 2]),
      goal(75, 'home', 'a', [3, 2]),
      goal(80, 'away', 'y', [3, 3]),
      goal(90, 'home', 'j', [4, 3]),
    ]
    const f = matchFeats(events, 'home')
    expect(f.goalsBy.get('a')).toBe(3)
    expect(f.joker).toBe(1)
    expect(f.lateWinner).toBe(true)
    // aus Sicht der Gäste: keine eigenen Hattricks, kein Siegtor
    const away = matchFeats(events, 'away')
    expect(away.joker).toBe(0)
    expect(away.lateWinner).toBe(false)
    // Siegtor früh, spätes Tor nur zum 3:1 → kein Last-Minute-Sieg
    const early = matchFeats([goal(20, 'home', 'a', [1, 0]), goal(89, 'home', 'a', [2, 0])], 'home')
    expect(early.lateWinner).toBe(false)

    const g = makeCareer(2)
    recordUserMatch(g, { own: 4, opp: 3, opponentId: 'x', comp: 'Liga', league: true, home: true, side: 'home', events })
    expect(g.stats).toMatchObject({ hatTricks: 1, maxPlayerGoals: 3, jokerGoals: 1, lateWinners: 1, maxMatchGoals: 7, seasonGames: 1, homeGames: 1, homeLosses: 0 })
    unlockAchievements(g)
    expect(unlocked(g)).toEqual(expect.arrayContaining(['hattrick', 'joker', 'last-minute']))
    expect(unlocked(g)).not.toContain('torfestival')
  })

  it('zählen Saisonbilanzen erst nach einer ganz betreuten Saison', () => {
    const g = makeCareer(2)
    const rounds = userLeague(g).matchdays.length
    g.stats.seasonGames = rounds
    g.stats.seasonLosses = 0
    unlockAchievements(g)
    expect(unlocked(g)).not.toContain('unbesiegt')
    g.seasonEnded = true
    g.stats.seasonGames = rounds - 1
    unlockAchievements(g)
    expect(unlocked(g)).not.toContain('unbesiegt')
    g.stats.seasonGames = rounds
    unlockAchievements(g)
    expect(unlocked(g)).toContain('unbesiegt')
  })

  it('zählen eigene Transfers, Leihen und Eigengewächse', () => {
    const g = makeCareer(2)
    const p = makePlayer('ST', 40, g.userTeamId, { homegrown: g.userTeamId })
    recordTransfer(g, p, g.userTeamId, 'fremd', 1_500_000)
    recordTransfer(g, p, 'fremd', g.userTeamId, 6_000_000)
    recordTransfer(g, p, null, g.userTeamId, 0)
    recordTransfer(g, p, 'fremd', g.userTeamId, 50_000, false, true)
    // Wechsel zwischen fremden Vereinen zählen nicht
    recordTransfer(g, p, 'a', 'b', 30_000_000)
    expect(g.stats).toMatchObject({ sales: 1, bestSale: 1_500_000, homegrownSale: 1_500_000, buys: 1, bestBuy: 6_000_000, freeSignings: 1, loans: 1, seasonSignings: 3 })
    expect(g.transferLog.at(-2)!.loan).toBe(true)
    unlockAchievements(g)
    expect(unlocked(g)).toEqual(expect.arrayContaining(['erster-einkauf', 'koenigstransfer', 'geschaeftssinn', 'ausbildung-lohnt', 'ablosefrei', 'leihgeschaeft']))
    expect(unlocked(g)).not.toContain('rekordtransfer')
  })

  it('werten nur eigene Stadionausbauten', () => {
    const g = makeCareer(2)
    const st = g.teams.find((t) => t.id === g.userTeamId)!.stadium
    st.capacity = 12_000
    st.built = 0
    expect(stadiumBuilt(g, 10_000)).toBe(false)
    st.built = 1_000
    expect(stadiumBuilt(g, 10_000)).toBe(false)
    st.built = 3_000
    expect(stadiumBuilt(g, 10_000)).toBe(true)
    expect(stadiumBuilt(g, 40_000)).toBe(false)
  })

  it('erkennen Wandervogel und Heimkehrer', () => {
    const g = makeCareer(2)
    g.history = [summary(g, 1, { teamId: 'a' }), summary(g, 2, { teamId: 'a' }), summary(g, 3, { teamId: 'b' })]
    expect(clubPath(g)).toEqual(['a', 'b', g.userTeamId])
    unlockAchievements(g)
    expect(unlocked(g)).toContain('wandervogel')
    expect(unlocked(g)).not.toContain('heimkehrer')
    g.history.push(summary(g, 4, { teamId: g.userTeamId }), summary(g, 5, { teamId: 'a' }))
    g.history.push(summary(g, 6))
    unlockAchievements(g)
    expect(unlocked(g)).toContain('heimkehrer')
  })

  it('lesen die Europapokal-Runde und Titel aus den Saisonbilanzen', () => {
    expect(euroStage('Meisterpokal: Ligaphase (Platz 20)')).toBe(-1)
    expect(euroStage('Europapokal: Achtelfinale')).toBe(1)
    expect(euroStage('Konferenzpokal: Finale')).toBe(4)
    expect(euroStage('Konferenzpokal: Sieger')).toBe(5)
    const g = makeCareer(2)
    g.history = [summary(g, 1, { euro: 'Konferenzpokal: Halbfinale' }), summary(g, 2, { place: 1, cup: 'DFB-Pokal: Sieger', euro: 'Konferenzpokal: Sieger' })]
    unlockAchievements(g)
    expect(unlocked(g)).toEqual(expect.arrayContaining(['euro-ko', 'euro-halbfinale', 'euro-finale', 'konferenzpokal', 'double', 'triple', 'dfb-pokal', 'pokalfinale']))
    expect(unlocked(g)).not.toContain('europapokal')
  })

  it('verlangen für Weltklasse und Nationalspieler Ereignisse in der eigenen Amtszeit', () => {
    const g = makeCareer(4, 1)
    unlockAchievements(g)
    expect(unlocked(g)).not.toContain('weltklasse')
    expect(unlocked(g)).not.toContain('nationalspieler')
    g.stats.worldClass = 1
    g.stats.intlCalls = 2
    unlockAchievements(g)
    expect(unlocked(g)).toEqual(expect.arrayContaining(['weltklasse', 'nationalspieler']))
  })
})

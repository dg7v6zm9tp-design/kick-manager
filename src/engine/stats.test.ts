import { describe, expect, it } from 'vitest'
import type { Match, MatchEvent, Player } from '../types'
import { migrate, parseSave, serializeSave } from './save'
import { startNewSeason } from './newseason'
import { userLeague } from './query'
import { playMatchday } from './season'
import {
  allTimeSeasons,
  allTimeTable,
  careerRows,
  clubTotals,
  growthRows,
  emptyStats,
  matchScore,
  maxDeficit,
  playerOfMatchday,
  potmLine,
  recordUserMatch,
  squadLeaders,
  teamOfSeason,
  XI_SLOTS,
  type UserMatch,
} from './stats'
import { finishSeason, makeCareer, makePlayer, playRound } from './testkit'
import { promoteYouth, youthSquad } from './youth'

const goal = (minute: number, side: 'home' | 'away', score: [number, number], playerId?: string, assistId?: string): MatchEvent => ({
  minute,
  type: 'goal',
  side,
  score,
  playerId,
  assistId,
})

function userMatch(extra: Partial<UserMatch>): UserMatch {
  return { own: 1, opp: 0, opponentId: '', comp: 'Testliga', league: true, home: true, side: 'home', events: [], ...extra }
}

describe('Bilanz und Rekorde', () => {
  it('beginnt leer mit der Startklasse', () => {
    const s = emptyStats(9)
    expect(s.startLevel).toBe(9)
    expect(s.matches + s.wins + s.cupWins + s.promotedYouth).toBe(0)
    expect(s.biggestWin).toBeNull()
  })

  it('misst den größten Rückstand je Seite', () => {
    const events = [goal(10, 'away', [0, 1]), goal(20, 'away', [0, 2]), goal(50, 'home', [1, 2]), goal(70, 'home', [2, 2]), goal(88, 'home', [3, 2])]
    expect(maxDeficit(events, 'home')).toBe(2)
    expect(maxDeficit(events, 'away')).toBe(1)
    expect(maxDeficit([], 'home')).toBe(0)
  })

  it('zählt Ergebnisse, Serien und Zu-null-Spiele', () => {
    const g = makeCareer(3)
    const opp = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    g.stats = emptyStats(8)
    expect(recordUserMatch(g, userMatch({ own: 3, opp: 0, opponentId: opp }))).toBe('S')
    expect(recordUserMatch(g, userMatch({ own: 2, opp: 1, opponentId: opp }))).toBe('S')
    expect(recordUserMatch(g, userMatch({ own: 1, opp: 1, opponentId: opp }))).toBe('U')
    expect(g.stats).toMatchObject({ matches: 3, wins: 2, draws: 1, goalsFor: 6, goalsAgainst: 2, winStreak: 0, unbeaten: 3, bestWinStreak: 2, cleanSheets: 1 })
    expect(recordUserMatch(g, userMatch({ own: 0, opp: 2, opponentId: opp }))).toBe('N')
    expect(g.stats).toMatchObject({ losses: 1, unbeaten: 0, bestUnbeaten: 3 })
    // Pokalspiele zählen zur Bilanz, aber nicht für die Ligaserien
    recordUserMatch(g, userMatch({ own: 4, opp: 0, opponentId: opp, league: false, comp: 'Pokal' }))
    expect(g.stats).toMatchObject({ matches: 5, wins: 3, winStreak: 0, cleanSheets: 1 })
  })

  it('merkt sich höchsten Sieg, höchste Niederlage und Zuschauerrekord', () => {
    const g = makeCareer(3)
    const opp = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    recordUserMatch(g, userMatch({ own: 3, opp: 0, opponentId: opp, attendance: 800 }))
    recordUserMatch(g, userMatch({ own: 2, opp: 0, opponentId: opp, attendance: 600 }))
    expect(g.stats.biggestWin!.score).toEqual([3, 0])
    // gleicher Abstand, mehr Tore → neuer Rekord
    recordUserMatch(g, userMatch({ own: 4, opp: 1, opponentId: opp, home: false, side: 'away', attendance: 5000 }))
    expect(g.stats.biggestWin!.score).toEqual([4, 1])
    expect(g.stats.biggestWin!.season).toBe(g.season.label)
    // Zuschauer zählen nur zu Hause
    expect(g.stats.recordCrowd!.attendance).toBe(800)
    recordUserMatch(g, userMatch({ own: 0, opp: 3, opponentId: opp }))
    recordUserMatch(g, userMatch({ own: 1, opp: 2, opponentId: opp }))
    expect(g.stats.biggestLoss!.score).toEqual([0, 3])
    expect(g.stats.biggestLoss!.opponent).toBe(g.teams.find((t) => t.id === opp)!.name)
  })

  it('erkennt Comebacks, Elfmetersiege, Pokalsensationen und ausverkaufte Heimspiele', () => {
    const g = makeCareer(3)
    const opp = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    const events = [goal(5, 'home', [1, 0]), goal(15, 'home', [2, 0]), goal(60, 'away', [2, 1]), goal(70, 'away', [2, 2]), goal(85, 'away', [2, 3])]
    recordUserMatch(g, userMatch({ own: 3, opp: 2, opponentId: opp, side: 'away', home: false, events }))
    expect(g.stats.comebacks).toBe(1)
    // Elfmeterschießen zählt als Unentschieden
    expect(recordUserMatch(g, userMatch({ own: 1, opp: 1, opponentId: opp, league: false, penalties: [5, 4], giantKill: true }))).toBe('U')
    recordUserMatch(g, userMatch({ own: 1, opp: 1, opponentId: opp, league: false, penalties: [2, 4] }))
    expect(g.stats).toMatchObject({ shootoutWins: 1, giantKills: 1, draws: 2 })
    recordUserMatch(g, userMatch({ own: 2, opp: 0, opponentId: opp, league: false, cupWin: true }))
    recordUserMatch(g, userMatch({ own: 1, opp: 0, opponentId: opp, soldOut: true }))
    recordUserMatch(g, userMatch({ own: 1, opp: 0, opponentId: opp, soldOut: true, home: false }))
    expect(g.stats).toMatchObject({ cupWins: 1, soldOut: 1 })
  })
})

describe('Spieler des Spieltags', () => {
  const players = (list: Player[]) => Object.fromEntries(list.map((p) => [p.id, p]))

  it('bewertet Tore, Vorlagen, Ergebnis, Zu-null und Platzverweise', () => {
    expect(matchScore('ST', 60, 2, 0, 2, 0, false)).toBeGreaterThan(matchScore('TW', 60, 0, 0, 2, 0, false))
    expect(matchScore('TW', 60, 0, 0, 1, 0, false)).toBeGreaterThan(matchScore('ST', 60, 0, 1, 1, 0, false))
    expect(matchScore('ST', 60, 1, 0, 1, 1, true)).toBeLessThan(matchScore('ST', 60, 1, 0, 1, 1, false))
  })

  it('wählt den besten Spieler aller Spiele', () => {
    const a = makePlayer('ST', 50, 'h')
    const b = makePlayer('TW', 70, 'a')
    const c = makePlayer('OM', 55, 'x')
    const m1: Match = { id: 'm1', matchday: 4, homeId: 'h', awayId: 'a', result: { homeGoals: 3, awayGoals: 0 } }
    const m2: Match = { id: 'm2', matchday: 4, homeId: 'x', awayId: 'y', result: { homeGoals: 0, awayGoals: 0 } }
    const games = [
      { match: m1, played: [[a.id], [b.id]] as [string[], string[]], events: [goal(10, 'home', [1, 0], a.id), goal(20, 'home', [2, 0], a.id), goal(30, 'home', [3, 0])] },
      { match: m2, played: [[c.id], []] as [string[], string[]], events: [] },
    ]
    const best = playerOfMatchday({ players: players([a, b, c]) }, games, 4)
    expect(best).toMatchObject({ playerId: a.id, teamId: 'h', goals: 2, assists: 0, matchday: 4 })
    expect(potmLine(best!)).toBe('2 Tore')
    expect(playerOfMatchday({ players: {} }, [], 1)).toBeNull()
  })

  it('beschreibt Leistungen ohne Tor', () => {
    expect(potmLine({ goals: 1, assists: 2, position: 'OM' })).toBe('1 Tor, 2 Vorlagen')
    expect(potmLine({ goals: 0, assists: 0, position: 'TW' })).toBe('zu null gespielt')
    expect(potmLine({ goals: 0, assists: 0, position: 'ZM' })).toBe('starke Leistung')
  })
})

describe('Saisonverlauf', () => {
  it('führt Bilanz, Spieler des Spieltags und Elf der Saison', () => {
    const start = makeCareer(5)
    expect(teamOfSeason(start)).toEqual([])
    const g = finishSeason(start)
    const league = userLeague(g)
    const cupGames = g.cups.flatMap((c) => c.rounds.flatMap((r) => r.ties)).filter((t) => t.result && (t.homeId === g.userTeamId || t.awayId === g.userTeamId)).length
    expect(g.stats.matches).toBe(league.matchdays.length + cupGames)
    expect(g.stats.wins + g.stats.draws + g.stats.losses).toBe(g.stats.matches)
    expect(g.potm).toHaveLength(league.matchdays.length)
    expect(g.potm.map((e) => e.matchday)).toEqual(league.matchdays.map((_, i) => i + 1))

    const summary = g.history.at(-1)!
    const xi = summary.teamOfSeason!
    expect(xi).toHaveLength(11)
    expect(new Set(xi.map((x) => x.playerId)).size).toBe(11)
    let i = 0
    for (const slot of XI_SLOTS) {
      for (let k = 0; k < slot.count; k++) expect(slot.positions).toContain(xi[i++].position)
    }
    for (const x of xi) {
      expect(league.teamIds).toContain(x.teamId)
      expect(x.apps).toBeGreaterThanOrEqual(Math.round(league.matchdays.length * 0.4))
    }
    if (summary.ownTopScorer) expect(summary.ownTopScorer.goals).toBeGreaterThan(0)
  })

  it('führt ewige Tabellen für alle Ligen', () => {
    const g0 = makeCareer(6)
    const league = userLeague(g0)
    expect(allTimeTable(g0, league.id)).toEqual([])
    // während der Saison zählt die laufende Saison mit
    const mid = playRound(playRound(g0))
    const live = allTimeTable(mid, league.id)
    expect(live).toHaveLength(league.teamIds.length)
    expect(live.every((r) => r.played === 2 && r.seasons === 1 && r.current)).toBe(true)

    const g = finishSeason(g0)
    for (const l of g.leagues.filter((x) => x.kind === 'liga' && x.teamIds.length >= 2)) {
      const rows = allTimeTable(g, l.id)
      expect(rows).toHaveLength(l.teamIds.length)
      expect(rows.every((r) => r.played === l.matchdays.length && r.seasons === 1)).toBe(true)
      expect(rows.reduce((s, r) => s + r.titles, 0)).toBe(1)
      expect(rows[0].titles).toBe(1)
      expect(allTimeSeasons(g, l.id)).toBe(1)
    }
    // nach dem Saisonwechsel bleiben die Zahlen stehen
    const next = startNewSeason(g)
    const after = allTimeTable(next, league.id)
    expect(after.reduce((s, r) => s + r.played, 0)).toBe(league.teamIds.length * league.matchdays.length)
  })

  it('speichert Karrieredaten und setzt Saisonzähler zurück', () => {
    const g = finishSeason(makeCareer(7))
    const own = Object.values(g.players).filter((p) => p.teamId === g.userTeamId && p.stats.apps > 0)
    const next = startNewSeason(g)
    expect(next.potm).toEqual([])
    expect(next.stats.cleanSheets).toBe(0)
    expect(next.stats.ownPotm).toBe(0)
    expect(next.stats.matches).toBe(g.stats.matches)
    let checked = 0
    for (const p of own) {
      const q = next.players[p.id]
      if (!q) continue
      const line = q.career?.at(-1)
      expect(line?.slice(0, 5)).toEqual([g.season.number, g.userTeamId, p.stats.apps, p.stats.goals, p.stats.assists])
      // Notenschnitt × 100, wenn der Spieler benotet wurde
      expect(line?.[5]).toBe(p.stats.graded ? Math.round((p.stats.gradeSum! / p.stats.graded) * 100) : undefined)
      expect(q.stats.graded).toBeUndefined()
      expect(q.fitness).toBeUndefined()
      const rows = careerRows(next, q)
      expect(rows[0]).toMatchObject({ season: g.season.label, apps: p.stats.apps, current: false })
      if (line?.[5] !== undefined) expect(rows[0].grade).toBeCloseTo(line[5] / 100)
      if (q.teamId === next.userTeamId) expect(clubTotals(q, next.userTeamId).apps).toBe(p.stats.apps)
      checked++
    }
    expect(checked).toBeGreaterThan(10)
    const leaders = squadLeaders(next)
    expect(leaders.apps.length).toBeGreaterThan(0)
    expect(leaders.apps[0].value).toBeGreaterThanOrEqual(leaders.apps.at(-1)!.value)
  })

  it('hält Stärke und Marktwert zum Saisonende fest', () => {
    const g = finishSeason(makeCareer(9))
    const next = startNewSeason(g)
    let checked = 0
    for (const p of Object.values(g.players)) {
      const q = next.players[p.id]
      if (!q) continue
      expect(q.growth).toEqual([[g.season.number, p.strength, p.marketValue]])
      const rows = growthRows(next, q)
      expect(rows).toHaveLength(2)
      expect(rows[0]).toEqual({ season: g.season.label, age: p.age, strength: p.strength, value: p.marketValue, current: false })
      expect(rows[1]).toMatchObject({ season: next.season.label, age: q.age, strength: q.strength, value: q.marketValue, current: true })
      checked++
    }
    expect(checked).toBeGreaterThan(100)
  })

  it('rechnet das Alter der Entwicklungskurve zurück', () => {
    const g = makeCareer(10)
    const p = { ...Object.values(g.players)[0], age: 21, strength: 61, marketValue: 900_000, growth: [[g.season.number - 2, 50, 200_000], [g.season.number - 1, 56, 450_000]] as [number, number, number][] }
    const rows = growthRows(g, p)
    expect(rows.map((r) => [r.age, r.strength, r.value, r.current])).toEqual([
      [19, 50, 200_000, false],
      [20, 56, 450_000, false],
      [21, 61, 900_000, true],
    ])
    expect(growthRows(g, { ...p, growth: undefined })).toHaveLength(1)
  })

  it('übernimmt U19-Einsätze beim Hochziehen in die Karriere', () => {
    let g = makeCareer(8)
    for (let i = 0; i < 6; i++) g = playRound(g)
    const talent = youthSquad(g, 'U19').find((p) => p.stats.apps > 0)!
    const res = promoteYouth(g, talent.id)
    const p = res.state.players[talent.id]
    expect(p.stats.apps).toBe(0)
    expect(p.career).toEqual([[g.season.number, `y-${g.userTeamId}`, talent.stats.apps, talent.stats.goals, talent.stats.assists]])
    expect(careerRows(res.state, p)[0].team).toMatch(/U19$/)
    expect(res.state.stats.promotedYouth).toBe(1)
    expect(res.state.achievements['eigengewaechs']).toBeDefined()
  })
})

describe('Speicherstände mit Statistik', () => {
  it('ergänzt die Statistik in alten Spielständen', () => {
    const g = finishSeason(makeCareer(9))
    const raw = structuredClone(g) as unknown as Record<string, unknown>
    delete raw.stats
    delete raw.potm
    delete raw.allTime
    delete raw.achievements
    const m = migrate(raw, g.version)
    expect(m.stats).toEqual(emptyStats(g.history[0].level))
    expect(m.potm).toEqual([])
    expect(m.allTime).toEqual({})
    expect(m.achievements).toEqual({})
  })

  it('übersteht Speichern und Laden', () => {
    const g = startNewSeason(finishSeason(makeCareer(10)))
    const back = parseSave(serializeSave(playMatchday(g))).state
    expect(back.stats.matches).toBeGreaterThan(0)
    expect(back.allTime).toEqual(g.allTime)
    expect(Object.keys(back.achievements).length).toBeGreaterThan(0)
  })
})

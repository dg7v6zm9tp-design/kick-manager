import { describe, expect, it } from 'vitest'
import type { GameState, League, Match } from '../types'
import { runToEnd } from './match'
import { userLeague } from './query'
import { createRng } from './rng'
import {
  compareRows,
  computeTable,
  confidenceAfterMatch,
  createMatchdayStates,
  emptyRow,
  expectedPoints,
  leagueTable,
  nextMatchFor,
  objectiveFailedBadly,
  objectiveFor,
  objectiveMet,
  playMatchday,
  sackedMidSeason,
  seasonRounds,
  squadOf,
  tablePlace,
  teamById,
  teamStrength,
  topScorers,
  updateForm,
} from './season'
import { makeCareer, playRound, skipCups } from './testkit'
import { senior } from './world'
import { youthIdsOf } from './youth'

const newGame = (seed = 1) => makeCareer(seed)

function playSeason(state: GameState): GameState {
  let s = state
  while (!s.seasonEnded && !s.gameOver) s = playMatchday(s)
  return s
}

describe('Tabelle', () => {
  it('sortiert nach Punkten, dann Tordifferenz, dann Toren', () => {
    const a = { ...emptyRow('a'), points: 10, goalDiff: 2, goalsFor: 8 }
    const b = { ...emptyRow('b'), points: 10, goalDiff: 5, goalsFor: 6 }
    const c = { ...emptyRow('c'), points: 10, goalDiff: 5, goalsFor: 9 }
    const d = { ...emptyRow('d'), points: 12, goalDiff: -3, goalsFor: 2 }
    const sorted = [a, b, c, d].sort((x, y) => compareRows(x, y))
    expect(sorted.map((r) => r.teamId)).toEqual(['d', 'c', 'b', 'a'])
  })

  it('berechnet Punkte und Tore aus den Ergebnissen', () => {
    const state = newGame(2)
    const [t1, t2] = state.teams
    const fake = (homeId: string, awayId: string, hg: number, ag: number): Match => ({
      id: `x${homeId}${awayId}`,
      matchday: 1,
      homeId,
      awayId,
      result: { homeGoals: hg, awayGoals: ag },
    })
    const league: League = {
      id: 'x',
      level: 8,
      name: 'Test',
      short: 'Test',
      kind: 'liga',
      teamIds: [t1.id, t2.id],
      matchdays: [[fake(t1.id, t2.id, 3, 1)], [fake(t2.id, t1.id, 2, 2)]],
      played: 2,
    }
    const table = leagueTable(state, league)
    const r1 = table.find((r) => r.teamId === t1.id)!
    const r2 = table.find((r) => r.teamId === t2.id)!
    expect(r1).toMatchObject({ played: 2, won: 1, drawn: 1, lost: 0, points: 4, goalsFor: 5, goalsAgainst: 3, goalDiff: 2 })
    expect(r2).toMatchObject({ played: 2, won: 0, drawn: 1, lost: 1, points: 1, goalDiff: -2 })
    expect(table[0].teamId).toBe(t1.id)
  })
})

describe('Saisonablauf', () => {
  it('ein Spieltag spielt die eigene Liga und zählt weiter', () => {
    const s0 = skipCups(newGame(3))
    const s1 = playMatchday(s0)
    const own = userLeague(s1)
    expect(s1.season.played).toBe(1)
    expect(own.played).toBe(1)
    expect(own.matchdays[0]).toHaveLength(7)
    expect(own.matchdays[0].every((m) => m.result?.events)).toBe(true)
    expect(own.matchdays[1].every((m) => !m.result)).toBe(true)
    expect(s0.season.played).toBe(0)
  })

  it('alle anderen Ligen laufen im gleichen Verhältnis mit', () => {
    let s = newGame(12)
    const rounds = seasonRounds(s)
    for (let i = 0; i < 13; i++) s = playRound(s)
    for (const l of senior(s)) {
      expect(l.played).toBe(Math.round((13 * l.matchdays.length) / rounds))
      // nur die eigene Liga hat ausgespielte Ereignisse
      const sample = l.matchdays[0][0].result!
      expect(!!sample.events).toBe(l.id === userLeague(s).id)
    }
  })

  it('eine komplette Saison lässt sich durchspielen – alle Ligen sind fertig', () => {
    const end = playSeason(newGame(4))
    const table = computeTable(end)
    expect(table.every((r) => r.played === 26)).toBe(true)
    const totalPoints = table.reduce((s, r) => s + r.points, 0)
    const own = userLeague(end)
    const draws = own.matchdays.flat().filter((m) => m.result!.homeGoals === m.result!.awayGoals).length
    expect(totalPoints).toBe(own.matchdays.flat().length * 3 - draws)
    expect(end.seasonEnded).toBe(true)
    expect(end.history).toHaveLength(1)
    expect(end.history[0].place).toBe(tablePlace(end, end.userTeamId))
    expect(end.history[0].league).toBe(own.name)
    for (const l of end.leagues) expect(l.played).toBe(l.matchdays.length)
    expect(end.transition).not.toBeNull()
  })

  it('Torschützenliste passt zu den Toren der eigenen Liga', () => {
    const s = newGame(5)
    let end = s
    for (let i = 0; i < 10; i++) end = playMatchday(end)
    const own = userLeague(end)
    const goals = own.matchdays.flat().reduce((sum, m) => sum + (m.result ? m.result.homeGoals + m.result.awayGoals : 0), 0)
    const scored = Object.values(end.players)
      .filter((p) => !p.teamId || !youthIdsOf(end.userTeamId).includes(p.teamId))
      .reduce((sum, p) => sum + p.stats.goals, 0)
    expect(scored).toBe(goals)
    const top = topScorers(end, 5)
    expect(top[0].goals).toBeGreaterThanOrEqual(top[1].goals)
  })

  it('ist reproduzierbar', () => {
    const a = playMatchday(playMatchday(newGame(6)))
    const b = playMatchday(playMatchday(newGame(6)))
    expect(computeTable(a)).toEqual(computeTable(b))
    expect(a.leagues).toEqual(b.leagues)
  })

  it('übernimmt live gespielte Ergebnisse', () => {
    const s0 = skipCups(newGame(7))
    const { states, userMatchId } = createMatchdayStates(s0)
    expect(userMatchId).toBeTruthy()
    const live = runToEnd(states[userMatchId!])
    const s1 = playMatchday(s0, { [userMatchId!]: live })
    const m = userLeague(s1).matchdays[0].find((x) => x.id === userMatchId)!
    expect([m.result!.homeGoals, m.result!.awayGoals]).toEqual(live.score)
  })

  it('verletzte und gesperrte Spieler setzen aus und kehren zurück', () => {
    let s = newGame(8)
    const user = teamById(s, s.userTeamId)
    const star = user.lineup[10]!
    s = structuredClone(s)
    s.players[star].injuredMatches = 2
    s.players[user.lineup[1]!].suspendedMatches = 1
    s = playRound(s)
    expect(s.players[star].injuredMatches).toBe(1)
    expect(s.players[user.lineup[1]!].suspendedMatches).toBe(0)
    const md1 = userLeague(s).matchdays[0].find((m) => m.homeId === user.id || m.awayId === user.id)!
    expect(md1.result!.events!.some((e) => e.playerId === star)).toBe(false)
    s = playRound(s)
    expect(s.players[star].injuredMatches).toBe(0)
  })

  it('nur die eigene Liga hat Spieler, die Zuschauer passen zur Klasse', () => {
    const s = playRound(newGame(10))
    const own = new Set([...userLeague(s).teamIds, ...youthIdsOf(s.userTeamId)])
    for (const p of Object.values(s.players)) if (p.teamId) expect(own.has(p.teamId)).toBe(true)
    const m = nextMatchFor(s, s.userTeamId)!
    expect([m.homeId, m.awayId]).toContain(s.userTeamId)
    expect(squadOf(s, s.userTeamId)).toHaveLength(22)
    const attendance = userLeague(s).matchdays[0].map((x) => x.result!.attendance!)
    for (const a of attendance) {
      expect(a).toBeGreaterThan(20)
      expect(a).toBeLessThan(600)
    }
  })
})

describe('Form und Saisonziel', () => {
  it('Form bleibt zwischen 1 und 10 und steigt nach Siegen eher', () => {
    const rng = createRng(1)
    let up = 0
    let down = 0
    for (let i = 0; i < 500; i++) {
      const f = updateForm(5, 'S', 1, 0, false, rng)
      expect(f).toBeGreaterThanOrEqual(1)
      expect(f).toBeLessThanOrEqual(10)
      if (f > 5) up++
      const g = updateForm(5, 'N', 0, 0, false, rng)
      if (g < 5) down++
    }
    expect(up).toBeGreaterThan(250)
    expect(down).toBeGreaterThan(150)
    expect(updateForm(10, 'S', 3, 2, false, rng)).toBeLessThanOrEqual(10)
    expect(updateForm(1, 'N', 0, 0, true, rng)).toBeGreaterThanOrEqual(1)
  })

  it('klares Verfehlen des Ziels führt zur Entlassung', () => {
    expect(objectiveFailedBadly({ targetPlace: 1, label: '' }, 3, 18)).toBe(false)
    expect(objectiveFailedBadly({ targetPlace: 1, label: '' }, 4, 18)).toBe(true)
    expect(objectiveFailedBadly({ targetPlace: 15, label: '' }, 17, 18)).toBe(false)
    expect(objectiveFailedBadly({ targetPlace: 15, label: '' }, 18, 18)).toBe(true)
    expect(objectiveFailedBadly({ targetPlace: 12, label: '' }, 14, 14)).toBe(true)
  })

  it('Aufstieg zählt immer als Erfolg, Abstieg nie', () => {
    const goal = { targetPlace: 2, label: 'Aufstieg', kind: 'aufstieg' as const }
    expect(objectiveMet(goal, 3, 'auf')).toBe(true)
    expect(objectiveMet(goal, 3, null)).toBe(false)
    const stay = { targetPlace: 15, label: 'Klassenerhalt', kind: 'klassenerhalt' as const }
    expect(objectiveMet(stay, 16, null)).toBe(true)
    expect(objectiveMet(stay, 14, 'ab')).toBe(false)
  })

  it('Saisonziele passen zur Liga: der Stärkste soll aufsteigen, der Schwächste die Klasse halten', () => {
    const s = makeCareer(11, 6, 0)
    const ids = [...userLeague(s).teamIds].sort((a, b) => teamStrength(s, b) - teamStrength(s, a))
    const best = objectiveFor(s, ids[0])
    expect(best.kind).toBe('aufstieg')
    expect(best.targetPlace).toBe(2)
    const weakest = objectiveFor(s, ids[ids.length - 1])
    expect(weakest.kind).toBe('klassenerhalt')
    expect(weakest.targetPlace).toBe(15)
    const bayern = makeCareer(11, 1, 0)
    expect(objectiveFor(bayern, bayern.userTeamId).label).toBe('Meisterschaft')
    const bottom = makeCareer(11, 10, 13)
    expect(bottom.season.objective.label).toBe('Nicht Tabellenletzter werden')
  })

  it('Vertrauen steigt mit Siegen und fällt mit Niederlagen', () => {
    const goal = { targetPlace: 9, label: '' }
    expect(expectedPoints(goal, 18)).toBeCloseTo(1.55)
    expect(confidenceAfterMatch(50, 3, goal, 18, 34)).toBeGreaterThan(50)
    expect(confidenceAfterMatch(50, 0, goal, 18, 34)).toBeLessThan(50)
    expect(confidenceAfterMatch(99, 3, goal, 18, 34)).toBeLessThanOrEqual(100)
    expect(confidenceAfterMatch(1, 0, goal, 18, 34)).toBeGreaterThanOrEqual(0)
  })

  it('entlässt während der Saison nur bei aufgebrauchtem Vertrauen und schlechtem Platz', () => {
    const goal = { targetPlace: 5, label: '' }
    expect(sackedMidSeason(5, 20, 34, 12, 18, goal)).toBe(true)
    expect(sackedMidSeason(5, 10, 34, 12, 18, goal)).toBe(false)
    expect(sackedMidSeason(30, 20, 34, 12, 18, goal)).toBe(false)
    expect(sackedMidSeason(5, 20, 34, 6, 18, goal)).toBe(false)
    expect(sackedMidSeason(5, 34, 34, 12, 18, goal)).toBe(false)
  })

  it('nach einer Entlassung wird die Saison ohne dich zu Ende gespielt', () => {
    let s = structuredClone(newGame(13))
    s.boardConfidence = 0
    s.season.objective = { targetPlace: 1, label: 'Aufstieg', kind: 'aufstieg' }
    // Ergebnisse egal: ab der Winterpause greift die Entlassung bei 0 Vertrauen und schlechtem Platz
    while (!s.seasonEnded) {
      s = playMatchday(s)
      if (s.gameOver) break
      s = structuredClone(s)
      s.boardConfidence = 0
    }
    if (s.gameOver) {
      expect(s.seasonEnded).toBe(true)
      expect(userLeague(s).played).toBe(26)
      expect(s.history[0].dismissed).toBe(true)
      expect(s.jobOffers.length).toBeGreaterThan(0)
    }
  })
})

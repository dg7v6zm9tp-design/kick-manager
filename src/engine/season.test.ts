import { describe, expect, it } from 'vitest'
import type { GameState, Match } from '../types'
import { createLeagueSetup, startCareer } from './game'
import { runToEnd } from './match'
import {
  compareRows,
  computeTable,
  createMatchdayStates,
  emptyRow,
  MATCHDAYS,
  nextMatchFor,
  objectiveFailedBadly,
  playMatchday,
  squadOf,
  tablePlace,
  teamById,
  topScorers,
  updateForm,
} from './season'
import { createRng } from './rng'

function newGame(seed = 1): GameState {
  const setup = createLeagueSetup(seed)
  return startCareer(setup, setup.league.teams[0].id, 'Test')
}

function playSeason(state: GameState): GameState {
  let s = state
  while (s.season.played < MATCHDAYS) s = playMatchday(s)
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
      result: {
        homeGoals: hg,
        awayGoals: ag,
        events: [],
        stats: { possession: [50, 50], shots: [0, 0], onTarget: [0, 0], yellow: [0, 0], red: [0, 0] },
        attendance: 0,
      },
    })
    const table = computeTable({
      teams: state.teams,
      season: { ...state.season, matchdays: [[fake(t1.id, t2.id, 3, 1)], [fake(t2.id, t1.id, 2, 2)]] },
    })
    const r1 = table.find((r) => r.teamId === t1.id)!
    const r2 = table.find((r) => r.teamId === t2.id)!
    expect(r1).toMatchObject({ played: 2, won: 1, drawn: 1, lost: 0, points: 4, goalsFor: 5, goalsAgainst: 3, goalDiff: 2 })
    expect(r2).toMatchObject({ played: 2, won: 0, drawn: 1, lost: 1, points: 1, goalDiff: -2 })
    expect(table[0].teamId).toBe(t1.id)
  })
})

describe('Saisonablauf', () => {
  it('ein Spieltag erzeugt 5 Ergebnisse und zählt weiter', () => {
    const s0 = newGame(3)
    const s1 = playMatchday(s0)
    expect(s1.season.played).toBe(1)
    expect(s1.season.matchdays[0].every((m) => m.result)).toBe(true)
    expect(s1.season.matchdays[1].every((m) => !m.result)).toBe(true)
    expect(s0.season.played).toBe(0)
  })

  it('eine komplette Saison lässt sich durchspielen', () => {
    const end = playSeason(newGame(4))
    const table = computeTable(end)
    expect(table.every((r) => r.played === 18)).toBe(true)
    const totalPoints = table.reduce((s, r) => s + r.points, 0)
    const draws = end.season.matchdays.flat().filter((m) => m.result!.homeGoals === m.result!.awayGoals).length
    expect(totalPoints).toBe(90 * 3 - draws)
    expect(end.seasonEnded).toBe(true)
    expect(end.history).toHaveLength(1)
    expect(end.history[0].place).toBe(tablePlace(end, end.userTeamId))
  })

  it('Torschützenliste passt zu den Toren', () => {
    const end = playSeason(newGame(5))
    const goals = end.season.matchdays.flat().reduce((s, m) => s + m.result!.homeGoals + m.result!.awayGoals, 0)
    const scored = Object.values(end.players).reduce((s, p) => s + p.stats.goals, 0)
    expect(scored).toBe(goals)
    const top = topScorers(end, 5)
    expect(top[0].goals).toBeGreaterThanOrEqual(top[1].goals)
  })

  it('ist reproduzierbar', () => {
    const a = playMatchday(playMatchday(newGame(6)))
    const b = playMatchday(playMatchday(newGame(6)))
    expect(computeTable(a)).toEqual(computeTable(b))
  })

  it('übernimmt live gespielte Ergebnisse', () => {
    const s0 = newGame(7)
    const { states, userMatchId } = createMatchdayStates(s0)
    expect(userMatchId).toBeTruthy()
    const live = runToEnd(states[userMatchId!])
    const s1 = playMatchday(s0, { [userMatchId!]: live })
    const m = s1.season.matchdays[0].find((x) => x.id === userMatchId)!
    expect([m.result!.homeGoals, m.result!.awayGoals]).toEqual(live.score)
  })

  it('verletzte und gesperrte Spieler setzen aus und kehren zurück', () => {
    let s = newGame(8)
    const user = teamById(s, s.userTeamId)
    const star = user.lineup[10]!
    s = structuredClone(s)
    s.players[star].injuredMatches = 2
    s.players[user.lineup[1]!].suspendedMatches = 1
    s = playMatchday(s)
    expect(s.players[star].injuredMatches).toBe(1)
    expect(s.players[user.lineup[1]!].suspendedMatches).toBe(0)
    const md1 = s.season.matchdays[0].find((m) => m.homeId === user.id || m.awayId === user.id)!
    expect(md1.result!.events.some((e) => e.playerId === star)).toBe(false)
    s = playMatchday(s)
    expect(s.players[star].injuredMatches).toBe(0)
  })

  it('verteilt Sperren nach Roter Karte und Verletzungen über eine Saison', () => {
    const end = playSeason(newGame(9))
    const reds = Object.values(end.players).reduce((s, p) => s + p.stats.red, 0)
    expect(reds).toBeGreaterThan(0)
    expect(Object.values(end.players).every((p) => p.suspendedMatches >= 0 && p.injuredMatches >= 0)).toBe(true)
  })

  it('nextMatchFor liefert das Spiel des eigenen Vereins', () => {
    const s = newGame(10)
    const m = nextMatchFor(s, s.userTeamId)!
    expect([m.homeId, m.awayId]).toContain(s.userTeamId)
    expect(squadOf(s, s.userTeamId)).toHaveLength(22)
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
    expect(objectiveFailedBadly({ targetPlace: 1, label: '' }, 3)).toBe(false)
    expect(objectiveFailedBadly({ targetPlace: 1, label: '' }, 4)).toBe(true)
    expect(objectiveFailedBadly({ targetPlace: 8, label: '' }, 9)).toBe(false)
    expect(objectiveFailedBadly({ targetPlace: 8, label: '' }, 10)).toBe(true)
  })

  it('jeder Verein bekommt ein passendes Saisonziel', () => {
    const s = newGame(11)
    expect(s.season.objective.targetPlace).toBeGreaterThanOrEqual(1)
    expect(s.season.objective.label).not.toBe('')
  })
})

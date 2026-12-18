import { describe, expect, it } from 'vitest'
import type { PlayerSeasonStats } from '../types'
import { addGrade, AVERAGE_GRADE, averageGrade, formatGrade, gradeTone, matchGrades, MIN_GRADE_MINUTES, minutesPlayed, roundGrade } from './grades'
import { advance, createMatch, runToEnd, substitute, type MatchState } from './match'
import { userLeague } from './query'
import { createRng } from './rng'
import { playerOfMatchday, potmLine, teamOfSeason } from './stats'
import { makeCareer, makeSide, makeSquad, playRound, testTeams } from './testkit'

function matches(n: number, seed = 1): MatchState[] {
  const teams = testTeams(seed)
  const rng = createRng(seed)
  return Array.from({ length: n }, (_, k) => {
    const i = k % 10
    const j = (i + 1 + (Math.floor(k / 10) % 9)) % 10
    return runToEnd(createMatch(makeSide(teams[i].id, teams[i].players, teams[i].tactics), makeSide(teams[j].id, teams[j].players, teams[j].tactics), rng.int(0, 1e9)))
  })
}

describe('Hilfsfunktionen', () => {
  it('rundet auf halbe Noten zwischen 1 und 6', () => {
    expect(roundGrade(2.2)).toBe(2)
    expect(roundGrade(2.3)).toBe(2.5)
    expect(roundGrade(0.2)).toBe(1)
    expect(roundGrade(7)).toBe(6)
  })

  it('Notenschnitt, Format und Farbe', () => {
    const s: PlayerSeasonStats = { apps: 2, goals: 0, assists: 0, yellow: 0, red: 0 }
    expect(averageGrade(s)).toBeNull()
    addGrade(s, 2)
    addGrade(s, 3.5)
    expect(averageGrade(s)).toBeCloseTo(2.75)
    expect(formatGrade(2.75, 2)).toBe('2,75')
    expect(formatGrade(3)).toBe('3,0')
    expect(gradeTone(1.5)).toBe('win')
    expect(gradeTone(5)).toBe('loss')
  })
})

describe('matchGrades', () => {
  it('benotet nur Spieler mit mindestens 30 Minuten, deterministisch', () => {
    const st = createMatch(makeSide('h', makeSquad('h', 65)), makeSide('a', makeSquad('a', 65)), 11)
    while (st.minute < 75) advance(st)
    const late = st.home.bench[0]
    const out = st.home.onPitch[5].playerId
    expect(substitute(st, 'home', out, late)).toBe(true)
    runToEnd(st)
    const minutes = minutesPlayed(st)
    expect(minutes[late]).toBe(15)
    expect(minutes[out]).toBe(75)
    const grades = matchGrades(st)
    expect(grades[late]).toBeUndefined()
    expect(grades[out]).toBeDefined()
    for (const [id, g] of Object.entries(grades)) {
      expect(minutes[id]).toBeGreaterThanOrEqual(MIN_GRADE_MINUTES)
      expect(g).toBeGreaterThanOrEqual(1)
      expect(g).toBeLessThanOrEqual(6)
      expect(g * 2).toBe(Math.round(g * 2))
    }
    expect(matchGrades(st)).toEqual(grades)
  })

  it('Verteilung: Schnitt um 3,5, Sieger besser als Verlierer, Torschützen besser', () => {
    let sum = 0
    let n = 0
    const win: number[] = []
    const loss: number[] = []
    const scorers: number[] = []
    const others: number[] = []
    const reds: number[] = []
    let ones = 0
    for (const st of matches(400)) {
      const grades = matchGrades(st)
      const scored = new Set(st.events.filter((e) => e.type === 'goal').map((e) => e.playerId))
      const sentOff = new Set(st.events.filter((e) => e.type === 'red' || e.type === 'secondYellow').map((e) => e.playerId))
      for (const which of ['home', 'away'] as const) {
        const i = which === 'home' ? 0 : 1
        const diff = st.score[i] - st.score[1 - i]
        for (const id of st[which].played) {
          const g = grades[id]
          if (g === undefined) continue
          sum += g
          n++
          if (g === 1) ones++
          if (diff > 0) win.push(g)
          if (diff < 0) loss.push(g)
          ;(scored.has(id) ? scorers : others).push(g)
          if (sentOff.has(id)) reds.push(g)
        }
      }
    }
    const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length
    expect(sum / n).toBeGreaterThan(AVERAGE_GRADE - 0.25)
    expect(sum / n).toBeLessThan(AVERAGE_GRADE + 0.25)
    expect(mean(win)).toBeLessThan(mean(loss) - 1)
    expect(mean(scorers)).toBeLessThan(mean(others) - 0.7)
    if (reds.length > 5) expect(mean(reds)).toBeGreaterThan(mean(others))
    // die Eins bleibt selten
    expect(ones / n).toBeLessThan(0.05)
  })
})

describe('Elfmeter in der Note', () => {
  it('ein verschossener Elfmeter verschlechtert, ein gehaltener verbessert die Note', () => {
    const st = runToEnd(createMatch(makeSide('h', makeSquad('h', 65)), makeSide('a', makeSquad('a', 65)), 5))
    const shooter = st.home.onPitch.find((o) => o.pos === 'ST')!.playerId
    const keeper = st.away.onPitch.find((o) => o.pos === 'TW')!.playerId
    const before = matchGrades(st)
    const after = structuredClone(st)
    after.events.splice(1, 0, { minute: 30, type: 'save', side: 'home', playerId: shooter, assistId: keeper, score: [0, 0], setPiece: 'penalty' })
    const graded = matchGrades(after)
    expect(graded[shooter]).toBeGreaterThan(before[shooter])
    expect(graded[keeper]).toBeLessThan(before[keeper])
  })
})

describe('Noten im Saisonverlauf', () => {
  it('speichert Noten im eigenen Spiel, in der Saisonstatistik und beim Spieler des Spieltags', () => {
    let g = makeCareer(6)
    g = playRound(g)
    const league = userLeague(g)
    const own = league.matchdays[0].find((m) => m.homeId === g.userTeamId || m.awayId === g.userTeamId)!
    expect(own.result?.grades).toBeDefined()
    const other = league.matchdays[0].find((m) => m !== own)!
    expect(other.result?.grades).toBeUndefined()
    for (const [id, grade] of Object.entries(own.result!.grades!)) {
      const p = g.players[id]
      if (!p) continue
      expect(p.stats.graded).toBe(1)
      expect(p.stats.gradeSum).toBe(grade)
    }
    const potm = g.potm.at(-1)!
    expect(potm.grade).toBeDefined()
    expect(potmLine(potm)).toContain(`Note ${formatGrade(potm.grade!)}`)
    for (let i = 0; i < 9; i++) g = playRound(g)
    const xi = teamOfSeason(g)
    expect(xi).toHaveLength(11)
    for (const x of xi) expect(x.grade).toBeGreaterThan(0)
  })

  it('Spieler des Spieltags: beste Note gewinnt vor Toren', () => {
    const g = makeCareer(6)
    const [a, b] = Object.values(g.players).filter((p) => p.teamId === g.userTeamId)
    const match = { id: 'm', matchday: 1, homeId: a.teamId!, awayId: 'x', result: { homeGoals: 1, awayGoals: 0, events: [] } }
    const events = [{ minute: 10, type: 'goal' as const, side: 'home' as const, playerId: b.id, score: [1, 0] as [number, number] }]
    const best = playerOfMatchday(g, [{ match, played: [[a.id, b.id], []], events, grades: { [a.id]: 1.5, [b.id]: 2 } }], 1)
    expect(best?.playerId).toBe(a.id)
    expect(best?.grade).toBe(1.5)
    // ohne Noten zählt das Tor
    const old = playerOfMatchday(g, [{ match, played: [[a.id, b.id], []], events }], 1)
    expect(old?.playerId).toBe(b.id)
  })
})

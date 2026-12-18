import { describe, expect, it } from 'vitest'
import { ageRecovery, applyMatchFitness, EXHAUSTED, fitnessLevel, fitnessOf, QUICK_MATCH_DRAIN, quickMatchFatigue, recoverLeague, recoverPlayer, refreshAll, TIRED, tiredStarters } from './fitness'
import { autoLineup, effectiveStrength, fitnessFactor } from './lineup'
import { createMatch, injuryRisk, runToEnd, sideRatings } from './match'
import { userLeague } from './query'
import { createRng } from './rng'
import { makeCareer, makePlayer, makeSide, makeSquad, playRound } from './testkit'
import { TRAINING } from './training'
import type { GameState } from '../types'

describe('Frische einzelner Spieler', () => {
  it('fehlende Frische gilt als 100, Erholung schließt einen Teil der Lücke', () => {
    const p = makePlayer('ZM', 60, 'x')
    expect(fitnessOf(p)).toBe(100)
    p.fitness = 60
    recoverPlayer(p, 0.5)
    expect(p.fitness).toBe(80) // 26 Jahre: Faktor 1
    recoverPlayer(p, 1)
    expect(p.fitness).toBeUndefined()
  })

  it('junge Spieler erholen sich schneller als alte', () => {
    expect(ageRecovery(20)).toBeGreaterThan(ageRecovery(27))
    expect(ageRecovery(27)).toBeGreaterThan(ageRecovery(33))
    const young = makePlayer('ZM', 60, 'x', { age: 20, fitness: 60 })
    const old = makePlayer('ZM', 60, 'x', { age: 34, fitness: 60 })
    recoverPlayer(young, 0.5)
    recoverPlayer(old, 0.5)
    expect(young.fitness!).toBeGreaterThan(old.fitness!)
  })

  it('Einstufung und Stärkefaktor', () => {
    expect(fitnessLevel(95).label).toBe('frisch')
    expect(fitnessLevel(TIRED).label).toBe('gut')
    expect(fitnessLevel(TIRED - 1).label).toBe('müde')
    expect(fitnessLevel(EXHAUSTED - 1).label).toBe('erschöpft')
    expect(fitnessFactor(100)).toBe(1)
    expect(fitnessFactor(50)).toBeCloseTo(0.9)
    expect(injuryRisk(90)).toBe(1)
    expect(injuryRisk(30)).toBeGreaterThan(injuryRisk(50))
  })

  it('müde Spieler sind schwächer und werden von der Aufstellung geschont', () => {
    const squad = makeSquad('t', 60)
    const star = squad.find((p) => p.position === 'ST')!
    star.strength = 64
    expect(autoLineup(squad, '4-4-2')).toContain(star.id)
    star.fitness = 50
    expect(effectiveStrength(star, 'ST')).toBeLessThan(effectiveStrength(squad.find((p) => p.position === 'ST' && p !== star)!, 'ST'))
    expect(autoLineup(squad, '4-4-2')).not.toContain(star.id)
  })
})

describe('Frische im Spiel', () => {
  it('Spieler starten mit ihrer Frische und verlieren Kraft', () => {
    const fresh = makeSquad('h', 65)
    const tired = makeSquad('a', 65)
    for (const p of tired) p.fitness = 60
    const st = createMatch(makeSide('h', fresh), makeSide('a', tired), 7)
    const starter = st.away.onPitch[3].playerId
    expect(st.away.condition[starter]).toBe(60)
    expect(st.home.condition[st.home.onPitch[3].playerId]).toBe(100)
    expect(sideRatings(st, 'away').mid).toBeLessThan(sideRatings(st, 'home').mid)
    runToEnd(st)
    const g = { players: Object.fromEntries([...fresh, ...tired].map((p) => [p.id, p])) } as unknown as GameState
    applyMatchFitness(g, st)
    const full = st.home.played.find((id) => st.home.onPitch.some((o) => o.playerId === id))!
    expect(fitnessOf(g.players[full])).toBeLessThan(100)
    expect(fitnessOf(g.players[st.home.bench[0]])).toBe(100)
  })

  it('müde Mannschaften verlieren öfter', () => {
    const rng = createRng(3)
    let freshPoints = 0
    let tiredPoints = 0
    for (let i = 0; i < 300; i++) {
      const a = makeSquad('a', 62)
      const b = makeSquad('b', 62)
      for (const p of b) p.fitness = 55
      // abwechselnd Heim- und Auswärtsspiel für die müde Mannschaft
      const home = i % 2 === 0
      const st = runToEnd(home ? createMatch(makeSide('a', a), makeSide('b', b), rng.int(0, 1e9)) : createMatch(makeSide('b', b), makeSide('a', a), rng.int(0, 1e9)))
      const [x, y] = home ? st.score : [st.score[1], st.score[0]]
      freshPoints += x > y ? 3 : x === y ? 1 : 0
      tiredPoints += y > x ? 3 : x === y ? 1 : 0
    }
    expect(freshPoints).toBeGreaterThan(tiredPoints * 1.15)
  })
})

describe('Frische über die Saison', () => {
  it('Stammspieler werden müde, Winterpause und Erholung helfen', () => {
    let g = makeCareer(4)
    g = playRound(g)
    const team = g.teams.find((t) => t.id === g.userTeamId)!
    const starters = team.lineup.filter((id): id is string => !!id)
    // nach Spiel und Trainingswoche: etwas müde, aber nicht leer
    const avg = starters.reduce((s, id) => s + fitnessOf(g.players[id]), 0) / starters.length
    expect(avg).toBeLessThan(100)
    expect(avg).toBeGreaterThan(70)
    for (let i = 0; i < 6; i++) g = playRound(g)
    const later = starters.filter((id) => g.players[id]).reduce((s, id) => s + fitnessOf(g.players[id]), 0) / starters.length
    expect(later).toBeGreaterThan(55)
    expect(later).toBeLessThan(90)
    refreshAll(g)
    expect(Object.values(g.players).every((p) => p.fitness === undefined)).toBe(true)
  })

  it('Konditionstraining erholt schneller als Spielvorbereitung', () => {
    expect(TRAINING.kondition.recovery).toBeGreaterThan(TRAINING.ausgewogen.recovery)
    expect(TRAINING.spielvorbereitung.recovery).toBeLessThan(TRAINING.ausgewogen.recovery)
    const base = makeCareer(4)
    const run = (focus: GameState['training']) => {
      const g = structuredClone(base)
      g.training = focus
      for (const p of Object.values(g.players)) if (p.teamId && userLeague(g).teamIds.includes(p.teamId)) p.fitness = 60
      recoverLeague(g, 0.5)
      const own = Object.values(g.players).filter((p) => p.teamId === g.userTeamId)
      return own.reduce((s, p) => s + fitnessOf(p), 0) / own.length
    }
    expect(run('kondition')).toBeGreaterThan(run('ausgewogen'))
    expect(run('ausgewogen')).toBeGreaterThan(run('spielvorbereitung'))
  })

  it('meldet müde Spieler der Startelf', () => {
    const g = makeCareer(4)
    const team = g.teams.find((t) => t.id === g.userTeamId)!
    const [a, b] = team.lineup.filter((id): id is string => !!id)
    g.players[a].fitness = 50
    g.players[b].fitness = TIRED - 5
    expect(tiredStarters(g).map((p) => p.id)).toEqual([a, b])
  })
})

describe('Belastung durch schnell simulierte Spiele', () => {
  it('KI-Startelf verliert Kraft, der eigene Verein bleibt unberührt', () => {
    const g = makeCareer(2, 8)
    const league = userLeague(g)
    const ai = g.teams.find((t) => league.teamIds.includes(t.id) && t.id !== g.userTeamId)!
    const starters = ai.lineup.filter((id): id is string => !!id).map((id) => g.players[id])
    expect(starters.length).toBe(11)
    quickMatchFatigue(g, ai.id)
    for (const p of starters) expect(fitnessOf(p)).toBe(100 - QUICK_MATCH_DRAIN)
    quickMatchFatigue(g, ai.id, 80)
    for (const p of starters) expect(fitnessOf(p)).toBe(EXHAUSTED - 10)
    const own = g.teams.find((t) => t.id === g.userTeamId)!
    quickMatchFatigue(g, own.id)
    for (const id of own.lineup) if (id) expect(fitnessOf(g.players[id])).toBe(100)
  })
})

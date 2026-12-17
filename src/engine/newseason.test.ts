import { describe, expect, it } from 'vitest'
import type { GameState, Player } from '../types'
import { createLeagueSetup, startCareer } from './game'
import { makePlayer } from './testkit'
import {
  developPlayer,
  FREE_AGENT_MAX,
  FREE_AGENT_MIN,
  MIN_KEEPERS,
  neededPosition,
  retirementChance,
  startNewSeason,
} from './newseason'
import { createRng } from './rng'
import {
  confidenceAfterMatch,
  expectedPoints,
  MATCHDAYS,
  playMatchday,
  sackedMidSeason,
  squadOf,
  teamById,
} from './season'
import { extendContract, extensionBlocker, MAX_CONTRACT_AGE, MAX_SQUAD, MIN_SQUAD } from './transfers'

function newGame(seed = 3): GameState {
  const setup = createLeagueSetup(seed)
  return startCareer(setup, setup.league.teams[0].id, 'Test')
}

/** Spielt die Saison zu Ende; eine Entlassung wird für Tests aufgehoben */
function finishSeason(g: GameState): GameState {
  let s = g
  while (!s.seasonEnded) {
    s = playMatchday(s)
    if (s.gameOver) {
      s = structuredClone(s)
      s.gameOver = false
      s.boardConfidence = 50
    }
  }
  return s
}

function checkLeague(g: GameState) {
  for (const t of g.teams) {
    const squad = squadOf(g, t.id)
    expect(squad.length, t.name).toBeGreaterThanOrEqual(MIN_SQUAD)
    expect(squad.length, t.name).toBeLessThanOrEqual(MAX_SQUAD)
    expect(squad.filter((p) => p.position === 'TW').length, t.name).toBeGreaterThanOrEqual(MIN_KEEPERS)
    expect(new Set(squad.map((p) => p.shirt)).size, `Rückennummern ${t.name}`).toBe(squad.length)
    expect(t.balance).toBeGreaterThanOrEqual(0)
    expect(t.lineup).toHaveLength(11)
    for (const id of t.lineup) if (id) expect(g.players[id]?.teamId).toBe(t.id)
  }
  for (const p of Object.values(g.players)) {
    expect(p.age).toBeGreaterThanOrEqual(17)
    expect(p.age).toBeLessThanOrEqual(36)
    expect(p.strength).toBeGreaterThanOrEqual(1)
    expect(p.strength).toBeLessThanOrEqual(100)
    expect(p.potential).toBeGreaterThanOrEqual(p.strength)
    expect(p.contractYears).toBeGreaterThanOrEqual(0)
  }
}

describe('Spielerentwicklung', () => {
  it('junge Spieler wachsen Richtung Potenzial, aber nicht darüber', () => {
    const rng = createRng(1)
    for (let i = 0; i < 50; i++) {
      const p = makePlayer('ZM', 55, 't1', { age: 19, potential: 75 })
      developPlayer(p, rng)
      expect(p.age).toBe(20)
      expect(p.strength).toBeGreaterThanOrEqual(55)
      expect(p.strength).toBeLessThanOrEqual(75)
    }
  })

  it('ältere Spieler bauen ab und verlieren Marktwert', () => {
    const rng = createRng(2)
    let total = 0
    for (let i = 0; i < 50; i++) {
      const p = makePlayer('ZM', 70, 't1', { age: 32, marketValue: 5_000_000 })
      const before = p.marketValue
      developPlayer(p, rng)
      total += p.strength - 70
      expect(p.strength).toBeLessThan(70)
      expect(p.potential).toBe(p.strength)
      expect(p.marketValue).toBeLessThanOrEqual(before)
    }
    expect(total / 50).toBeLessThan(-1.5)
  })

  it('setzt Saisonstatistik, Gelbe Karten und kurze Verletzungen zurück', () => {
    const p = makePlayer('ZM', 60, 't1', { age: 25 })
    p.stats = { apps: 10, goals: 4, assists: 2, yellow: 3, red: 0 }
    p.yellowCount = 3
    p.injuredMatches = 2
    developPlayer(p, createRng(3))
    expect(p.stats).toEqual({ apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 })
    expect(p.yellowCount).toBe(0)
    expect(p.injuredMatches).toBe(0)
  })

  it('Karriereende erst ab 34, spätestens nach 36', () => {
    expect(retirementChance(30, true)).toBe(0)
    expect(retirementChance(34, true)).toBeGreaterThan(0)
    expect(retirementChance(36, true)).toBeLessThan(1)
    expect(retirementChance(37, true)).toBe(1)
    expect(retirementChance(33, false)).toBeGreaterThan(0)
  })

  it('neededPosition füllt fehlende Torhüter zuerst auf', () => {
    const squad: Player[] = (['IV', 'IV', 'IV', 'IV', 'ZM'] as const).map((pos) => makePlayer(pos, 60, 't1'))
    expect(neededPosition(squad, createRng(1))).toBe('TW')
  })
})

describe('Vorstand', () => {
  it('Vertrauen steigt mit Siegen und fällt mit Niederlagen', () => {
    const obj = { targetPlace: 5, label: '' }
    expect(confidenceAfterMatch(50, 3, obj)).toBeGreaterThan(50)
    expect(confidenceAfterMatch(50, 0, obj)).toBeLessThan(50)
    expect(confidenceAfterMatch(99, 3, obj)).toBeLessThanOrEqual(100)
    expect(confidenceAfterMatch(1, 0, obj)).toBeGreaterThanOrEqual(0)
    expect(expectedPoints({ targetPlace: 1, label: '' })).toBeGreaterThan(expectedPoints({ targetPlace: 8, label: '' }))
  })

  it('entlässt während der Saison nur bei aufgebrauchtem Vertrauen und schlechtem Platz', () => {
    const obj = { targetPlace: 3, label: '' }
    expect(sackedMidSeason(5, 12, 7, obj)).toBe(true)
    expect(sackedMidSeason(5, 5, 7, obj)).toBe(false)
    expect(sackedMidSeason(40, 12, 7, obj)).toBe(false)
    expect(sackedMidSeason(5, 12, 4, obj)).toBe(false)
  })
})

describe('Vertragsverlängerung', () => {
  it('verlängert auslaufende Verträge mit höherem oder gleichem Gehalt', () => {
    const g = newGame()
    const p = squadOf(g, g.userTeamId).find((x) => x.age < 30)!
    g.players[p.id].contractYears = 0
    teamById(g, g.userTeamId).salaryBudget = 100_000_000
    const res = extendContract(g, p.id, 2)
    expect(res.outcome).toBe('angenommen')
    expect(res.state.players[p.id].contractYears).toBe(2)
    expect(res.state.players[p.id].salary).toBeGreaterThanOrEqual(p.salary)
    expect(g.players[p.id].contractYears).toBe(0)
  })

  it('lehnt lange Restlaufzeit, zu altes Alter und gesprengtes Budget ab', () => {
    const g = newGame()
    const p = squadOf(g, g.userTeamId)[0]
    g.players[p.id].contractYears = 3
    expect(extensionBlocker(g, g.players[p.id], 1)).not.toBeNull()
    g.players[p.id].contractYears = 0
    g.players[p.id].age = MAX_CONTRACT_AGE
    expect(extensionBlocker(g, g.players[p.id], 1)).not.toBeNull()
    g.players[p.id].age = 25
    teamById(g, g.userTeamId).salaryBudget = 0
    expect(extensionBlocker(g, g.players[p.id], 1)).toMatch(/Gehaltsbudget/)
  })
})

describe('Neue Saison', () => {
  it('startet nur nach Saisonende', () => {
    const g = newGame()
    expect(startNewSeason(g)).toBe(g)
  })

  it('setzt Spielplan, Ziel und Fenster neu auf', () => {
    const end = finishSeason(newGame())
    const next = startNewSeason(end)
    expect(next.season.number).toBe(2)
    expect(next.season.label).toBe('2027/28')
    expect(next.season.played).toBe(0)
    expect(next.season.matchdays).toHaveLength(MATCHDAYS)
    expect(next.season.matchdays.flat().every((m) => !m.result)).toBe(true)
    expect(next.season.objective.label).not.toBe('')
    expect(next.seasonEnded).toBe(false)
    expect(next.history).toHaveLength(1)
    expect(next.offers.every((o) => o.status === 'offen')).toBe(true)
    expect(next.news.some((n) => n.text.includes('2027/28'))).toBe(true)
    checkLeague(next)
  })

  it('Spieler altern, Statistiken beginnen bei null', () => {
    const end = finishSeason(newGame())
    const next = startNewSeason(end)
    let aged = 0
    for (const p of Object.values(next.players)) {
      const before = end.players[p.id]
      if (before) {
        expect(p.age).toBe(before.age + 1)
        aged++
      }
      expect(p.stats.apps).toBe(0)
    }
    expect(aged).toBeGreaterThan(200)
  })

  it('auslaufende Verträge des eigenen Vereins enden, andere zählen herunter', () => {
    const end = finishSeason(newGame())
    const squad = squadOf(end, end.userTeamId).filter((p) => p.age < 30)
    const leaving = squad[0]
    const staying = squad[1]
    end.players[leaving.id].contractYears = 0
    end.players[staying.id].contractYears = 2
    const next = startNewSeason(end)
    expect(next.players[leaving.id].teamId).toBeNull()
    expect(next.players[staying.id].teamId).toBe(end.userTeamId)
    expect(next.players[staying.id].contractYears).toBe(1)
    expect(next.news.some((n) => n.text.includes(leaving.lastName) && n.text.includes('ausgelaufen'))).toBe(true)
  })

  it('füllt einen zu kleinen eigenen Kader mit Nachwuchs auf', () => {
    const end = finishSeason(newGame())
    const squad = squadOf(end, end.userTeamId)
    for (const p of squad.slice(0, squad.length - 12)) end.players[p.id].contractYears = 0
    const next = startNewSeason(end)
    expect(squadOf(next, next.userTeamId).length).toBeGreaterThanOrEqual(MIN_SQUAD)
    checkLeague(next)
  })

  it('ist reproduzierbar', () => {
    const end = finishSeason(newGame(5))
    expect(startNewSeason(end)).toEqual(startNewSeason(end))
  })

  it('mehrere Saisons laufen ohne Fehler durch', () => {
    let g = newGame(9)
    for (let season = 1; season <= 5; season++) {
      g = finishSeason(g)
      expect(g.history).toHaveLength(season)
      g = startNewSeason(g)
      expect(g.season.number).toBe(season + 1)
      checkLeague(g)
      const free = Object.values(g.players).filter((p) => p.teamId === null).length
      expect(free).toBeGreaterThanOrEqual(FREE_AGENT_MIN - 2)
      expect(free).toBeLessThanOrEqual(FREE_AGENT_MAX + 30)
    }
    // Spielerzahl bleibt stabil
    expect(Object.keys(g.players).length).toBeLessThan(330)
    // Ledger und News wachsen nicht unbegrenzt
    expect(new Set(g.ledger.map((e) => e.season)).size).toBeLessThanOrEqual(2)
    expect(g.news.length).toBeLessThan(80)
  })
})

import { describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import {
  defaultFacility,
  downgradeFacility,
  facilityBlocker,
  facilityBuildCost,
  facilityLevel,
  facilityUpkeep,
  FAN_SHOP,
  MAX_FACILITY,
  payFacilityUpkeep,
  shopMoodFactor,
  shopSalesPerGame,
  trainingStage,
  TRAINING_GROUND,
  upgradeFacility,
} from './facilities'
import { MIN_BUILD_COST } from './academy'
import { startNewSeason } from './newseason'
import { squadOf, teamById, userLeague } from './query'
import { finishSeason, makeCareer, playRound } from './testkit'
import { applyTraining, groundGrowth } from './training'
import { buildMatchSide } from './season'
import { createRng } from './rng'

const base = makeCareer(31)
const fresh = (): GameState => structuredClone(base)
const rich = (): GameState => {
  const g = fresh()
  teamById(g, g.userTeamId).balance = 50_000_000
  return g
}

describe('Stufen', () => {
  it('fünf Stufen, Trainingswirkung und Umsatz steigen, Verletzungen sinken', () => {
    expect(TRAINING_GROUND).toHaveLength(MAX_FACILITY + 1)
    expect(FAN_SHOP).toHaveLength(MAX_FACILITY + 1)
    for (let i = 1; i <= MAX_FACILITY; i++) {
      expect(TRAINING_GROUND[i].training).toBeGreaterThan(TRAINING_GROUND[i - 1].training)
      expect(TRAINING_GROUND[i].injury).toBeLessThan(TRAINING_GROUND[i - 1].injury)
      expect(FAN_SHOP[i].sales).toBeGreaterThan(FAN_SHOP[i - 1].sales)
      expect(FAN_SHOP[i].build).toBeGreaterThan(FAN_SHOP[i - 1].build)
    }
  })

  it('Vereine bringen eine Stufe nach Spielklasse mit', () => {
    expect(defaultFacility('training', 1)).toBe(3)
    expect(defaultFacility('training', 3)).toBe(2)
    expect(defaultFacility('training', 5)).toBe(1)
    expect(defaultFacility('training', 8)).toBe(0)
    expect(defaultFacility('shop', 2)).toBe(2)
    expect(defaultFacility('shop', 4)).toBe(1)
    expect(defaultFacility('shop', 9)).toBe(0)
    const g = fresh()
    expect(facilityLevel(g, 'training')).toBe(defaultFacility('training', userLeague(g).level))
    teamById(g, g.userTeamId).facilities = { shop: 3 }
    expect(facilityLevel(g, 'shop')).toBe(3)
  })

  it('Kosten und Unterhalt hängen am Gehaltsbudget, mindestens 2.000 € Baukosten', () => {
    const g = fresh()
    const team = teamById(g, g.userTeamId)
    team.salaryBudget = 1_000_000
    expect(facilityBuildCost(team, 'training', 2)).toBe(80_000)
    expect(facilityUpkeep(team, 'shop', 4)).toBe(20_000)
    expect(facilityBuildCost(team, 'shop', 0)).toBe(0)
    team.salaryBudget = 10_000
    expect(facilityBuildCost(team, 'shop', 1)).toBe(MIN_BUILD_COST)
  })
})

describe('Ausbau', () => {
  it('kostet Geld, hebt die Stufe sofort und meldet es', () => {
    const g = rich()
    const team = teamById(g, g.userTeamId)
    const level = facilityLevel(g, 'shop')
    const cost = facilityBuildCost(team, 'shop', level + 1)
    const r = upgradeFacility(g, 'shop')
    expect(r.outcome).toBe('angenommen')
    expect(facilityLevel(r.state, 'shop')).toBe(level + 1)
    expect(teamById(r.state, g.userTeamId).balance).toBe(50_000_000 - cost)
    expect(r.state.ledger.at(-1)).toMatchObject({ kind: 'anlagen', amount: -cost })
    expect(r.state.news.at(-1)?.text).toContain('Fanshop ausgebaut')
  })

  it('nicht ohne Geld, nicht über die höchste Stufe, nicht ohne Verein', () => {
    const g = fresh()
    teamById(g, g.userTeamId).balance = 0
    expect(facilityBlocker(g, 'training')).toContain('fehlen')
    expect(upgradeFacility(g, 'training').state).toBe(g)
    const full = rich()
    teamById(full, full.userTeamId).facilities = { training: MAX_FACILITY }
    expect(upgradeFacility(full, 'training').outcome).toBe('fehler')
    const over = rich()
    over.gameOver = true
    expect(facilityBlocker(over, 'shop')).toContain('Ohne Verein')
  })

  it('Rückbau ist kostenlos, unter Stufe 0 geht es nicht', () => {
    const g = rich()
    teamById(g, g.userTeamId).facilities = { training: 2 }
    const r = downgradeFacility(g, 'training')
    expect(facilityLevel(r.state, 'training')).toBe(1)
    expect(teamById(r.state, g.userTeamId).balance).toBe(50_000_000)
    teamById(g, g.userTeamId).facilities = { training: 0 }
    expect(downgradeFacility(g, 'training').outcome).toBe('fehler')
  })

  it('Unterhalt zum Saisonstart, die Stufe bleibt beim Verein', () => {
    const g = rich()
    teamById(g, g.userTeamId).facilities = { training: 2, shop: 1 }
    const team = teamById(g, g.userTeamId)
    const due = facilityUpkeep(team, 'training', 2) + facilityUpkeep(team, 'shop', 1)
    expect(payFacilityUpkeep(g)).toBeNull()
    expect(team.balance).toBe(50_000_000 - due)
    const poor = fresh()
    teamById(poor, poor.userTeamId).facilities = { training: 4 }
    teamById(poor, poor.userTeamId).balance = 0
    expect(payFacilityUpkeep(poor)).toContain('nur teilweise')

    const end = finishSeason(fresh())
    teamById(end, end.userTeamId).facilities = { training: 2 }
    const next = startNewSeason(end)
    expect(facilityLevel(next, 'training')).toBe(2)
    expect(next.ledger.some((e) => e.kind === 'anlagen' && e.text === 'Unterhalt Trainingsgelände')).toBe(true)
  })
})

describe('Wirkung', () => {
  it('Fanshop: Umsatz je Heimspiel wächst mit Stufe und Fanstimmung', () => {
    const g = fresh()
    teamById(g, g.userTeamId).facilities = { shop: 0 }
    const small = shopSalesPerGame(g)
    teamById(g, g.userTeamId).facilities = { shop: 4 }
    const big = shopSalesPerGame(g)
    expect(big).toBeGreaterThan(small * 10)
    g.fans = { mood: 90, protest: false, log: [] }
    expect(shopSalesPerGame(g)).toBeGreaterThan(big)
    expect(shopMoodFactor({ fans: { mood: 10, protest: true, log: [] } })).toBeCloseTo(0.5 * 0.85)
    expect(shopMoodFactor({})).toBe(1)
  })

  it('nach einem Heimspiel werden Fanartikel gebucht, nach einem Auswärtsspiel nicht', () => {
    let g = fresh()
    const homeFirst = userLeague(g).matchdays[0].some((m) => m.homeId === g.userTeamId)
    g = playRound(g)
    const sales = g.ledger.filter((e) => e.kind === 'fanartikel')
    expect(sales.length).toBe(homeFirst ? 1 : 0)
  })

  it('Trainingsgelände: weniger Verletzungen im Spiel', () => {
    const g = fresh()
    const opp = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    teamById(g, g.userTeamId).facilities = { training: 0 }
    const low = buildMatchSide(g, g.userTeamId, opp, true, createRng(1)).mods!.injury!
    teamById(g, g.userTeamId).facilities = { training: 4 }
    const high = buildMatchSide(g, g.userTeamId, opp, true, createRng(1)).mods!.injury!
    expect(high / low).toBeCloseTo(TRAINING_GROUND[4].injury)
    expect(trainingStage(g).name).toBe('Hightech-Campus')
  })

  it('groundGrowth nur für junge Spieler mit Luft nach oben', () => {
    const p = squadOf(base, base.userTeamId)[0]
    expect(groundGrowth(0.016, { ...p, age: 19, strength: 40, potential: 60 })).toBeCloseTo(0.016)
    expect(groundGrowth(0.016, { ...p, age: 19, strength: 55, potential: 60 })).toBeCloseTo(0.008)
    expect(groundGrowth(0.016, { ...p, age: 22, strength: 40, potential: 60 })).toBe(0)
    expect(groundGrowth(0.016, { ...p, age: 19, strength: 60, potential: 60 })).toBe(0)
    expect(groundGrowth(0, { ...p, age: 19, strength: 40, potential: 60 })).toBe(0)
  })

  it('ein besseres Trainingsgelände lässt junge Spieler über die Saison wachsen', () => {
    const run = (level: number) => {
      const g = fresh()
      g.training = 'ausgewogen'
      teamById(g, g.userTeamId).facilities = { training: level }
      for (const p of squadOf(g, g.userTeamId)) {
        p.age = 19
        p.potential = p.strength + 20
      }
      const rng = createRng(5)
      let grown = 0
      for (let i = 0; i < 30; i++) grown += applyTraining(g, rng).length
      return grown
    }
    expect(run(0)).toBe(0)
    expect(run(4)).toBeGreaterThan(3)
  })
})

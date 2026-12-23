import { describe, expect, it } from 'vitest'
import {
  ACADEMY_LEVELS,
  academyBuildCost,
  academyCapacity,
  academyGrowth,
  academyLevel,
  academyRep,
  academyUpkeep,
  defaultAcademy,
  MAX_ACADEMY,
  ofAcademy,
  repEffects,
  toAcademy,
} from './academy'
import { achievementById } from './achievements'
import { startNewSeason } from './newseason'
import { teamById } from './query'
import { createRng } from './rng'
import { finishSeason, makeCareer } from './testkit'
import { downgradeAcademy, groupOfAge, trialCount, upgradeAcademy, youthIdOf, youthSquad, youthTeam } from './youth'

describe('Jugendakademie', () => {
  it('fünf Stufen von 36 bis 75 Plätzen für drei Jahrgänge, jede teurer und wirksamer', () => {
    expect(ACADEMY_LEVELS.map((l) => l.capacity)).toEqual([36, 45, 54, 64, 75])
    expect(ACADEMY_LEVELS.map((l) => l.candidates)).toEqual([6, 9, 12, 16, 20])
    expect(academyCapacity(MAX_ACADEMY)).toBe(75)
    for (let i = 1; i <= MAX_ACADEMY; i++) {
      expect(ACADEMY_LEVELS[i].build).toBeGreaterThan(ACADEMY_LEVELS[i - 1].build)
      expect(ACADEMY_LEVELS[i].upkeep).toBeGreaterThan(ACADEMY_LEVELS[i - 1].upkeep)
      expect(ACADEMY_LEVELS[i].growth).toBeGreaterThan(ACADEMY_LEVELS[i - 1].growth)
    }
    expect(toAcademy(ACADEMY_LEVELS[4])).toBe('zur Jugendakademie')
    expect(toAcademy(ACADEMY_LEVELS[2])).toBe('zum Leistungszentrum')
    expect(ofAcademy(ACADEMY_LEVELS[1])).toBe('des Nachwuchszentrums')
  })

  it('Profivereine bringen ein Leistungszentrum mit, Amateure eine Jugendabteilung', () => {
    expect(defaultAcademy(1)).toBe(3)
    expect(defaultAcademy(3)).toBe(2)
    expect(defaultAcademy(4)).toBe(1)
    expect(defaultAcademy(8)).toBe(0)
    const pro = makeCareer(2, 1)
    expect(academyLevel(pro)).toBe(3)
    // Akademie passt zur Stufe: rund 85 % der Plätze belegt
    expect(youthSquad(pro).length).toBeGreaterThanOrEqual(Math.round(64 * 0.85))
    expect(youthSquad(pro).length).toBeLessThanOrEqual(64)
    expect(teamById(pro, pro.userTeamId).academy).toBe(3)
    const amateur = makeCareer(1, 8)
    expect(academyLevel(amateur)).toBe(0)
    expect(youthSquad(amateur).length).toBeGreaterThanOrEqual(Math.round(36 * 0.85))
    expect(youthSquad(amateur).length).toBeLessThanOrEqual(36)
  })

  it('Sichtungstag: mehr Kandidaten mit größerer Akademie und besserem Scouting', () => {
    expect(trialCount(0, 0)).toBe(6)
    expect(trialCount(4, 0)).toBe(20)
    expect(trialCount(4, 3)).toBe(26)
    for (let a = 1; a <= MAX_ACADEMY; a++) expect(trialCount(a, 0)).toBeGreaterThan(trialCount(a - 1, 0))
    // dazu kommen Kandidaten durch den Ruf der Akademie
    const pro = makeCareer(2, 1)
    expect(pro.youthTrial!.candidates).toHaveLength(trialCount(3, pro.youthScout) + repEffects(academyRep(pro)).candidates)
  })

  it('Ausbau kostet Geld, bringt sofort Talente und schaltet am Ende einen Erfolg frei', () => {
    let g = makeCareer(4, 8)
    const club = teamById(g, g.userTeamId)
    club.balance = 10_000_000
    const before = youthSquad(g).length
    const cost = academyBuildCost(club, 1)
    expect(cost).toBeGreaterThan(0)
    const r = upgradeAcademy(g)
    expect(r.outcome).toBe('angenommen')
    expect(academyLevel(r.state)).toBe(1)
    expect(teamById(r.state, r.state.userTeamId).balance).toBe(10_000_000 - cost)
    expect(youthSquad(r.state).length).toBe(before + Math.min(45 - before, Math.round(9 * 0.4)))
    // neue Talente landen im Jahrgang ihres Alters
    for (const p of youthSquad(r.state)) expect(p.teamId).toBe(youthIdOf(r.state.userTeamId, groupOfAge(p.age)))
    expect(r.state.ledger.at(-1)).toMatchObject({ kind: 'akademie', amount: -cost })
    g = r.state
    while (academyLevel(g) < MAX_ACADEMY) g = upgradeAcademy(g).state
    expect(youthSquad(g).length).toBeLessThanOrEqual(75)
    expect(g.achievements[achievementById('jugendakademie')!.id]).toBeDefined()
    expect(upgradeAcademy(g).outcome).toBe('fehler')
    // Rückbau ist kostenlos und spart Unterhalt
    const down = downgradeAcademy(g)
    expect(academyLevel(down.state)).toBe(MAX_ACADEMY - 1)
    expect(teamById(down.state, down.state.userTeamId).balance).toBe(teamById(g, g.userTeamId).balance)
  })

  it('ohne Geld kein Ausbau', () => {
    const g = makeCareer(4, 8)
    teamById(g, g.userTeamId).balance = 0
    const r = upgradeAcademy(g)
    expect(r.outcome).toBe('fehler')
    expect(r.state).toBe(g)
  })

  it('Entwicklungsbonus: im Schnitt so viel wie die Stufe verspricht', () => {
    const rng = createRng(9)
    let sum = 0
    for (let i = 0; i < 2000; i++) sum += academyGrowth(4, rng)
    expect(sum / 2000).toBeGreaterThan(1.5)
    expect(sum / 2000).toBeLessThan(1.7)
    expect(academyGrowth(0, rng)).toBe(0)
  })

  it('neue Saison: Unterhalt wird gebucht, Jahrgänge bleiben spielfähig und unter der Kapazität', { timeout: 60000 }, () => {
    let g = makeCareer(6, 8)
    teamById(g, g.userTeamId).balance = 50_000_000
    g = upgradeAcademy(upgradeAcademy(g).state).state
    expect(academyLevel(g)).toBe(2)
    const next = startNewSeason(finishSeason(g))
    const club = teamById(next, next.userTeamId)
    const upkeep = next.ledger.find((e) => e.season === next.season.number && e.kind === 'akademie')
    expect(upkeep?.amount).toBe(-academyUpkeep(club, 2))
    const squad = youthSquad(next)
    expect(squad.length).toBeGreaterThanOrEqual(33)
    // Torhüter werden notfalls über die Kapazität hinaus ergänzt
    expect(squad.length).toBeLessThanOrEqual(54 + 4)
    expect(squad.filter((p) => p.position === 'TW').length).toBeGreaterThanOrEqual(4)
    // Sichtungstag mit den Kandidaten dieser Stufe
    expect(next.youthTrial!.candidates).toHaveLength(trialCount(2, next.youthScout) + repEffects(academyRep(next)).candidates)
    expect(youthTeam(next)?.youthOf).toBe(next.userTeamId)
  })
})

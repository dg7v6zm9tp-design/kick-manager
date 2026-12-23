import { describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import {
  academyLevel,
  academyRep,
  activeDepts,
  baseRep,
  buildDept,
  closeDept,
  deptBuildCost,
  deptUpkeep,
  DEPTS,
  hasBuiltDept,
  hasDept,
  medicalDuration,
  MEDIZIN_AGE,
  repEffects,
  repLabel,
} from './academy'
import { rateAcademy, repFloor } from './academyrep'
import { honorRoll, recordGraduate, updateGraduates } from './graduates'
import { lendPlayer, lendTargets, loanReport, loanReports } from './loans'
import { startNewSeason } from './newseason'
import { squadOf, teamById } from './query'
import { finishSeason, makeCareer } from './testkit'
import { recordTransfer } from './transfers'
import {
  createTrial,
  INTERNAT_CANDIDATES,
  isBenched,
  PRO_CONTRACT_AGE,
  PRO_TRAINING_MAX,
  promoteYouth,
  proTrainees,
  proTrainingBlocker,
  toggleProTraining,
  youthIdOf,
  youthLeague,
  youthPlayShare,
  youthSquad,
} from './youth'

const ids = (g: GameState) => ({ next: (prefix: string) => `${prefix}${g.nextId++}` })

function rich(g: GameState, academy?: number): GameState {
  const s = structuredClone(g)
  const club = teamById(s, s.userTeamId)
  club.balance = 100_000_000
  if (academy !== undefined) club.academy = academy
  return s
}

describe('Abteilungen der Akademie', () => {
  it('sechs Abteilungen, teils erst ab größerer Akademie', () => {
    expect(DEPTS.map((d) => d.id)).toEqual(['athletik', 'torwart', 'medizin', 'schule', 'video', 'internat'])
    for (const d of DEPTS) {
      expect(d.build).toBeGreaterThan(0)
      expect(d.upkeep).toBeGreaterThan(0)
      expect(d.effect.length).toBeGreaterThan(10)
    }
    const team = { economy: 10_000_000 }
    expect(deptBuildCost(team, 'internat')).toBe(800_000)
    expect(deptUpkeep(team, 'internat')).toBe(100_000)
    // kleine Vereine: Mindestbeträge
    expect(deptBuildCost({ economy: 50_000 }, 'schule')).toBe(2_000)
    // Unterhalt wird auf Hunderter gerundet, mindestens 100 €
    expect(deptUpkeep({ economy: 50_000 }, 'schule')).toBe(100)
  })

  it('bauen kostet Geld, braucht die Stufe und geht nur einmal; schließen spart den Unterhalt', () => {
    let g = rich(makeCareer(1, 8), 0)
    const before = teamById(g, g.userTeamId).balance
    expect(buildDept(g, 'internat').outcome).toBe('fehler')
    expect(buildDept(g, 'internat').message).toContain('Erst ab Stufe 3')
    const r = buildDept(g, 'athletik')
    expect(r.outcome).toBe('angenommen')
    g = r.state
    expect(teamById(g, g.userTeamId).balance).toBe(before - deptBuildCost(teamById(g, g.userTeamId), 'athletik'))
    expect(g.ledger.at(-1)).toMatchObject({ kind: 'akademie' })
    expect(hasDept(g, 'athletik')).toBe(true)
    expect(buildDept(g, 'athletik').outcome).toBe('fehler')
    const closed = closeDept(g, 'athletik')
    expect(closed.outcome).toBe('angenommen')
    expect(hasBuiltDept(closed.state, 'athletik')).toBe(false)
    const poor = structuredClone(g)
    teamById(poor, poor.userTeamId).balance = 0
    expect(buildDept(poor, 'schule').outcome).toBe('fehler')
  })

  it('ruht, solange die Akademie zu klein ist', () => {
    const g = rich(makeCareer(1, 8), 2)
    const s = buildDept(g, 'internat').state
    expect(activeDepts(s)).toEqual(['internat'])
    teamById(s, s.userTeamId).academy = 1
    expect(hasBuiltDept(s, 'internat')).toBe(true)
    expect(hasDept(s, 'internat')).toBe(false)
    expect(activeDepts(s)).toEqual([])
  })

  it('Internat, Videoanalyse, Partnerschule und Torwartschule wirken beim Sichtungstag', () => {
    const base = rich(makeCareer(3, 4), 2)
    const plain = createTrial(structuredClone(base), ids(structuredClone(base)))
    let all = base
    for (const d of ['internat', 'video', 'schule', 'torwart'] as const) all = buildDept(all, d).state
    const better = createTrial(structuredClone(all), ids(structuredClone(all)))
    expect(better.candidates.length).toBe(plain.candidates.length + INTERNAT_CANDIDATES)
    const width = (t: typeof plain) => t.candidates.reduce((s, c) => s + c.potHi - c.potLo, 0) / t.candidates.length
    expect(width(better)).toBeLessThan(width(plain))
    // Förderprämien mit Partnerschule günstiger (gleiche Kandidaten bis auf die Zusätzlichen)
    const avg = (t: typeof plain) => t.candidates.reduce((s, c) => s + c.bonus, 0) / t.candidates.length
    expect(avg(better)).toBeLessThan(avg(plain))
  })

  it('Sportmedizin verkürzt Ausfälle junger Spieler', () => {
    expect(medicalDuration(6, 19, true)).toBe(4)
    expect(medicalDuration(1, 19, true)).toBe(1)
    expect(medicalDuration(6, MEDIZIN_AGE + 1, true)).toBe(6)
    expect(medicalDuration(6, 19, false)).toBe(6)
  })

  it('der Unterhalt wird zum Saisonstart gebucht', { timeout: 60000 }, () => {
    let g = rich(makeCareer(2, 8), 1)
    g = buildDept(buildDept(g, 'athletik').state, 'schule').state
    const next = startNewSeason(finishSeason(g))
    const line = next.ledger.find((e) => e.season === next.season.number && e.text.startsWith('Unterhalt Abteilungen'))
    const team = teamById(next, next.userTeamId)
    expect(line?.amount).toBe(-(deptUpkeep(team, 'athletik') + deptUpkeep(team, 'schule')))
    expect(line?.text).toContain('Athletikzentrum')
  })
})

describe('Ruf der Akademie', () => {
  it('Grundwert nach Ausbaustufe, Bezeichnung und Wirkung', () => {
    expect([0, 1, 2, 3, 4].map(baseRep)).toEqual([10, 25, 40, 55, 70])
    const g = makeCareer(1, 8)
    expect(academyRep(g)).toBe(baseRep(academyLevel(g)))
    expect(repLabel(10)).toBe('unbekannt')
    expect(repLabel(85)).toBe('eine der besten')
    expect(repEffects(90).quality).toBeGreaterThan(repEffects(10).quality)
    expect(repEffects(90).candidates).toBe(3)
    expect(repEffects(90).snatch).toBeLessThan(repEffects(10).snatch)
  })

  it('steigt mit Eigengewächsen und Jugendtiteln, sinkt ohne Erfolge bis zum Grundwert', () => {
    const g = structuredClone(makeCareer(1, 8))
    const club = teamById(g, g.userTeamId)
    club.academyRep = 50
    // ohne Erfolge: −4 Richtung Grundwert
    const quiet = structuredClone(g)
    for (const l of quiet.leagues) if (l.kind === 'jugend') l.played = 0
    const r0 = rateAcademy(quiet)
    expect(r0.delta).toBe(-4)
    expect(r0.reasons).toContain('keine Erfolge der Akademie')
    // drei Eigengewächse spielen regelmäßig
    const busy = structuredClone(quiet)
    for (const p of squadOf(busy, busy.userTeamId).slice(0, 3)) {
      p.homegrown = busy.userTeamId
      p.stats.apps = 20
    }
    const r1 = rateAcademy(busy)
    expect(r1.delta).toBe(6 - 4)
    expect(r1.reasons[0]).toContain('3 Eigengewächse spielen regelmäßig')
    // unter dem Grundwert steigt er langsam
    const low = structuredClone(quiet)
    teamById(low, low.userTeamId).academyRep = 0
    expect(rateAcademy(low).delta).toBe(Math.min(5, repFloor(low)))
  })

  it('U19-Meister bringt Ruf', () => {
    const g = structuredClone(makeCareer(1, 8))
    teamById(g, g.userTeamId).academyRep = repFloor(g)
    for (const l of g.leagues) if (l.kind === 'jugend') l.played = 0
    const league = youthLeague(g)!
    const own = youthIdOf(g.userTeamId)
    // die eigene U19 gewinnt jedes Spiel
    for (const md of league.matchdays) for (const m of md) m.result = m.homeId === own ? { homeGoals: 3, awayGoals: 0 } : m.awayId === own ? { homeGoals: 0, awayGoals: 3 } : { homeGoals: 1, awayGoals: 1 }
    league.played = league.matchdays.length
    const r = rateAcademy(g)
    expect(r.reasons).toContain('U19 ist Meister')
    expect(r.delta).toBe(5)
  })
})

describe('Spielzeit und Profitraining', () => {
  it('höchstens drei Talente ab 15 trainieren bei den Profis mit', () => {
    let g = makeCareer(1, 4)
    const kid = youthSquad(g, 'U15')[0]
    expect(proTrainingBlocker(g, kid)).toContain(`${PRO_CONTRACT_AGE}`)
    const old = youthSquad(g).filter((p) => p.age >= PRO_CONTRACT_AGE)
    for (const p of old.slice(0, PRO_TRAINING_MAX)) g = toggleProTraining(g, p.id).state
    expect(proTrainees(g)).toHaveLength(PRO_TRAINING_MAX)
    expect(toggleProTraining(g, old[PRO_TRAINING_MAX].id).outcome).toBe('fehler')
    // abschalten geht immer
    g = toggleProTraining(g, old[0].id).state
    expect(proTrainees(g)).toHaveLength(PRO_TRAINING_MAX - 1)
    // beim Aufrücken endet das Profitraining
    const promoted = promoteYouth(g, old[1].id).state
    expect(promoted.players[old[1].id].proTraining).toBeUndefined()
  })

  it('wer kaum spielt, gilt als ohne Spielzeit – außer im Profitraining', () => {
    const g = structuredClone(makeCareer(1, 4))
    const p = youthSquad(g, 'U17')[0]
    expect(youthPlayShare(g, p)).toBeNull()
    youthLeague(g, 'U17')!.played = 10
    p.stats.apps = 1
    expect(youthPlayShare(g, p)).toBeCloseTo(0.1)
    expect(isBenched(g, p)).toBe(true)
    p.proTraining = true
    expect(isBenched(g, p)).toBe(false)
    p.proTraining = undefined
    p.stats.apps = 5
    expect(isBenched(g, p)).toBe(false)
  })

  it('Profitraining bringt Stärke, ohne Spielzeit stockt die Entwicklung und manche gehen', { timeout: 120000 }, () => {
    const end = structuredClone(finishSeason(makeCareer(6, 4)))
    // ein junges Talent mit viel Luft nach oben im Profitraining
    const trainee = youthSquad(end, 'U17').find((p) => p.potential - p.strength >= 10)!
    const without = startNewSeason(structuredClone(end))
    trainee.proTraining = true
    trainee.stats.apps = Math.max(trainee.stats.apps, 10)
    const withTraining = startNewSeason(structuredClone(end))
    expect(withTraining.players[trainee.id].strength).toBeGreaterThan(without.players[trainee.id]?.strength ?? 0)
    // die ganze U15 sitzt nur auf der Bank
    const benchEnd = structuredClone(end)
    for (const p of youthSquad(benchEnd, 'U15')) p.stats.apps = 0
    const benched = youthSquad(benchEnd, 'U15').map((p) => p.id)
    const next = startNewSeason(benchEnd)
    const left = benched.filter((id) => !next.players[id])
    expect(left.length).toBeGreaterThan(0)
    expect(next.news.some((n) => n.text.includes('kam kaum zum Einsatz'))).toBe(true)
  })
})

describe('Ehrentafel und Leihberichte', () => {
  it('Aufgerückte kommen auf die Tafel, Verkäufe werden vermerkt', () => {
    const g = makeCareer(1, 4)
    const p = youthSquad(g, 'U19')[0]
    const s = promoteYouth(g, p.id).state
    const list = s.graduates![s.userTeamId]
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ id: p.id, season: s.season.number, start: p.strength })
    const rows = honorRoll(s, s.userTeamId)
    expect(rows[0].active).toBe(true)
    // Verkauf durch den Ausbildungsverein
    const sold = structuredClone(s)
    const buyer = sold.teams.find((t) => t.id !== sold.userTeamId && !t.youthOf)!
    recordTransfer(sold, sold.players[p.id], sold.userTeamId, buyer.id, 750_000)
    expect(sold.graduates![sold.userTeamId][0].sold).toMatchObject({ to: buyer.name, fee: 750_000 })
    // Karriereende: bleibt auf der Tafel
    const gone = structuredClone(sold)
    gone.graduates![gone.userTeamId][0].age = 34
    delete gone.players[p.id]
    updateGraduates(gone)
    expect(gone.graduates![gone.userTeamId][0].retired).toBe(true)
    expect(honorRoll(gone, gone.userTeamId)).toHaveLength(1)
  })

  it('Eigengewächse von früher werden nachgetragen', () => {
    const g = structuredClone(makeCareer(1, 4))
    const p = squadOf(g, g.userTeamId)[0]
    p.homegrown = g.userTeamId
    updateGraduates(g)
    expect(g.graduates![g.userTeamId].map((x) => x.id)).toEqual([p.id])
    recordGraduate(g, p)
    expect(g.graduates![g.userTeamId]).toHaveLength(1)
  })

  it('Leihbericht: Rolle und Einsätze junger Leihspieler', () => {
    let g = rich(makeCareer(2, 4))
    const young = squadOf(g, g.userTeamId).filter((p) => p.age <= 23).sort((a, b) => a.strength - b.strength)[0]
    const target = lendTargets(g, young)[0]
    expect(target).toBeDefined()
    g = lendPlayer(g, young.id, target.teamId).state
    g.season.played = 10
    const r = loanReport(g, g.players[young.id])!
    expect(['Stammspieler', 'Rotation', 'Ergänzungsspieler']).toContain(r.role)
    expect(r.apps).toBeGreaterThanOrEqual(0)
    const reports = loanReports(g)
    expect(reports).toHaveLength(1)
    expect(reports[0]).toContain(`Leihbericht: ${young.firstName} ${young.lastName}`)
  })
})

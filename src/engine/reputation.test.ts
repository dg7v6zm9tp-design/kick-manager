import { beforeAll, describe, expect, it } from 'vitest'
import type { GameState, SeasonSummary } from '../types'
import { acceptJob, generateJobOffers } from './jobs'
import { startNewSeason } from './newseason'
import { leagueById, teamById, userLeague } from './query'
import { bonusOffers, careerStations, jobReach, levelFactor, REP_BASE, REP_CEILING, REP_DECAY, repCeiling, repLabel, reputation, repValue, seasonRep } from './reputation'
import { createRng } from './rng'
import { finishSeason, makeCareer } from './testkit'

const summary = (over: Partial<SeasonSummary> = {}): SeasonSummary => ({
  season: 1,
  label: '2025/26',
  league: 'Bezirksliga',
  level: 7,
  teamId: 't1',
  place: 5,
  points: 50,
  goalsFor: 50,
  goalsAgainst: 40,
  champion: 'x',
  topScorer: null,
  objective: { targetPlace: 6, label: '' },
  objectiveMet: true,
  move: null,
  ...over,
})

let career: GameState
let ended: GameState
beforeAll(() => {
  career = makeCareer(11, 8)
  ended = finishSeason(career)
}, 30_000)

describe('Ruf je Saison', () => {
  it('Titel, Aufstieg und Saisonziel zählen, höhere Klassen mehr', () => {
    const champ = seasonRep(summary({ place: 1, move: 'auf' }))
    expect(champ.map((x) => x.text)).toEqual(['Meister Bezirksliga', 'Aufstieg'])
    expect(champ[0].points).toBeCloseTo(6 * levelFactor(7))
    expect(levelFactor(1)).toBeGreaterThan(levelFactor(10))
    expect(seasonRep(summary({ objectiveMet: false }))[0].points).toBeLessThan(0)
    expect(seasonRep(summary({ move: 'ab', objectiveMet: false })).map((x) => x.text)).toEqual(['Abstieg', 'Saisonziel verfehlt'])
  })

  it('Erfolge in höheren Ligen zählen viel mehr', () => {
    const total = (h: Partial<SeasonSummary>) => seasonRep(summary(h)).reduce((s, x) => s + x.points, 0)
    // Meister in der untersten Klasse etwa 1 Punkt, deutscher Meister 15
    expect(total({ level: 10, place: 1 })).toBeCloseTo(1.08, 1)
    expect(total({ level: 1, place: 1 })).toBeCloseTo(15, 6)
    // vier Aufstiege von ganz unten wiegen weniger als eine deutsche Meisterschaft
    const four = [10, 9, 8, 7].reduce((s, level) => s + total({ level, place: 1, move: 'auf' }), 0)
    expect(four).toBeLessThan(total({ level: 1, place: 1 }))
    for (let level = 2; level <= 10; level++) expect(levelFactor(level)).toBeLessThan(levelFactor(level - 1) * 0.8)
  })

  it('Entlassung zählt nur negativ, Pokal und Europapokal positiv', () => {
    expect(seasonRep(summary({ dismissed: true, place: 1 }))).toEqual([{ text: 'Entlassung', points: -(2 + 3 * levelFactor(7)) }])
    const cup = seasonRep(summary({ cup: 'DFB-Pokal: Sieger' }))
    expect(cup.find((x) => x.text === 'DFB-Pokal-Sieger')?.points).toBe(10)
    const euro = seasonRep(summary({ level: 1, euro: 'Meisterpokal: Sieger' }))
    expect(euro.find((x) => x.text === 'Meisterpokal-Sieger')?.points).toBe(20)
    expect(seasonRep(summary({ level: 1, euro: 'Konferenzpokal: Sieger' }))[1].points).toBe(10)
    expect(seasonRep(summary({ euro: 'Europapokal: Viertelfinale' })).find((x) => x.text.startsWith('Europapokal'))?.points).toBe(3)
  })

  it('Grenze je Klasse und Stauchung über 70', () => {
    expect(repCeiling(1)).toBe(100)
    expect(repCeiling(3)).toBeGreaterThanOrEqual(55)
    expect(repCeiling(6)).toBeLessThanOrEqual(40)
    for (let level = 2; level <= 10; level++) expect(REP_CEILING[level]).toBeLessThan(REP_CEILING[level - 1])
    expect(repValue(50)).toBe(50)
    expect(repValue(90)).toBeLessThan(90)
    expect(repValue(90)).toBeGreaterThan(80)
    expect(repValue(500)).toBe(100)
    expect(repValue(50, 30)).toBe(30)
    expect(repValue(-5)).toBe(0)
  })

  it('Stufen des Rufs', () => {
    expect(repLabel(0)).toBe('Unbekannt')
    expect(repLabel(30)).toBe('Regional bekannt')
    expect(repLabel(90)).toBe('Trainerlegende')
  })
})

describe('Ruf der Karriere', () => {
  it('zum Start nur der Grundruf der Klasse', () => {
    const r = reputation(career)
    expect(r.value).toBe(REP_BASE[8])
    expect(r.seasons).toEqual([])
    expect(r.label).toBe(repLabel(r.value))
  })

  it('ältere Saisons zählen weniger, neueste zuerst', () => {
    const g = structuredClone(career)
    g.history = [summary({ place: 1, move: 'auf', label: '2025/26' }), summary({ season: 2, label: '2026/27' })]
    const r = reputation(g)
    expect(r.seasons.map((s) => s.label)).toEqual(['2026/27', '2025/26'])
    const raw = seasonRep(g.history[0]).reduce((s, x) => s + x.points, 0)
    expect(r.seasons[1].total).toBeCloseTo(raw * REP_DECAY)
    expect(r.value).toBe(Math.round(REP_BASE[8] + r.seasons[0].total + r.seasons[1].total))
  })

  it('vier Aufstiege von ganz unten: angesehen in der Region, aber nicht an der Spitze', () => {
    const g = structuredClone(career)
    g.history = [10, 9, 8, 7].map((level, i) => summary({ season: i + 1, level, place: 1, move: 'auf', objectiveMet: true }))
    const r = reputation(g)
    expect(r.peak).toBe(7)
    expect(r.value).toBeLessThanOrEqual(REP_CEILING[7])
    expect(r.value).toBeLessThan(25)
  })

  it('die Grenze hängt an der höchsten bisher trainierten Klasse', () => {
    const g = structuredClone(career)
    g.history = Array.from({ length: 6 }, (_, i) => summary({ season: i + 1, level: 8, place: 1, cup: 'Kreispokal: Sieger', objectiveMet: true }))
    const capped = reputation(g)
    expect(capped.value).toBeLessThanOrEqual(REP_CEILING[8])
    g.history[0] = summary({ season: 1, level: 3, place: 10, objectiveMet: true })
    expect(reputation(g).ceiling).toBe(REP_CEILING[3])
  })

  it('bleibt zwischen 0 und 100', () => {
    const g = structuredClone(career)
    g.history = Array.from({ length: 12 }, (_, i) => summary({ season: i + 1, dismissed: true }))
    expect(reputation(g).value).toBe(0)
    g.history = Array.from({ length: 12 }, (_, i) => summary({ season: i + 1, level: 1, place: 1, cup: 'DFB-Pokal: Sieger', euro: 'Meisterpokal: Sieger' }))
    expect(reputation(g).value).toBe(100)
  })
})

describe('Wirkung auf Jobangebote', () => {
  it('Reichweite und Zusatzangebot hängen am Ruf', () => {
    expect(jobReach(REP_BASE[8], 8)).toBe(1)
    expect(jobReach(REP_BASE[6] + 3, 8)).toBe(2)
    expect(jobReach(REP_BASE[5] + 3, 8)).toBe(3)
    expect(jobReach(99, 2)).toBe(1)
    expect(bonusOffers(REP_BASE[8] + 12, 8)).toBe(1)
    expect(bonusOffers(REP_BASE[8], 8)).toBe(0)
  })

  it('mit großem Ruf melden sich Vereine aus höheren Klassen', () => {
    const s = structuredClone(ended)
    const last = s.history[s.history.length - 1]
    s.history = [
      ...Array.from({ length: 4 }, (_, i) => summary({ season: i - 3, level: 4, place: 1, cup: 'DFB-Pokal: Sieger' })),
      { ...last, move: 'auf', place: 1, objectiveMet: true },
    ]
    const own = leagueById(s, s.transition!.moves[s.userTeamId] ?? teamById(s, s.userTeamId).leagueId)!.level
    const levels = new Set<number>()
    let total = 0
    for (let seed = 1; seed <= 12; seed++) {
      const offers = generateJobOffers(s, 'erfolg', createRng(seed))
      total += offers.length
      for (const o of offers) {
        const t = teamById(s, o.teamId)
        levels.add(leagueById(s, s.transition!.moves[t.id] ?? t.leagueId)!.level)
      }
    }
    expect(Math.min(...levels)).toBeLessThan(own - 1)
    expect(Math.min(...levels)).toBeGreaterThanOrEqual(own - 3)
    expect(total / 12).toBeGreaterThan(1.5)
  })
})

describe('Lebenslauf', () => {
  it('laufende Saison als aktuelle Station', () => {
    const st = careerStations(career)
    expect(st).toHaveLength(1)
    expect(st[0]).toMatchObject({ teamId: career.userTeamId, current: true, seasons: 1, from: career.season.label })
    expect(st[0].leagues).toEqual([userLeague(career).name])
  })

  it('nach einem Jobwechsel zwei Stationen, neueste zuerst', () => {
    const s = structuredClone(ended)
    s.gameOver = true
    s.history[s.history.length - 1].dismissed = true
    s.jobOffers = generateJobOffers(s, 'entlassen', createRng(4))
    const next = startNewSeason(acceptJob(s, s.jobOffers[0].teamId))
    const st = careerStations(next)
    expect(st.map((x) => x.teamId)).toEqual([next.userTeamId, ended.userTeamId])
    expect(st[0].current).toBe(true)
    expect(st[1]).toMatchObject({ dismissed: true, current: false, seasons: 1, from: ended.season.label })
  })

  it('Titel und Aufstiege werden gezählt', () => {
    const g = structuredClone(career)
    g.history = [summary({ teamId: g.userTeamId, place: 1, move: 'auf', cup: 'Kreispokal: Sieger' })]
    g.season = { ...g.season, number: 2, label: '2026/27' }
    const st = careerStations(g)
    expect(st).toHaveLength(1)
    expect(st[0]).toMatchObject({ seasons: 2, promotions: 1, bestPlace: 1, from: '2025/26', to: '2026/27' })
    expect(st[0].titles).toEqual(['Meister Bezirksliga 2025/26', 'Kreispokal 2025/26'])
  })
})

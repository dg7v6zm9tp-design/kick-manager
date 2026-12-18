import { beforeAll, describe, expect, it } from 'vitest'
import type { GameState, SeasonSummary } from '../types'
import { acceptJob, generateJobOffers } from './jobs'
import { startNewSeason } from './newseason'
import { leagueById, teamById, userLeague } from './query'
import {
  aiCoach,
  bonusOffers,
  careerStations,
  coachRanking,
  coachTeam,
  jobReach,
  levelFactor,
  rankingExcerpt,
  REP_BASE,
  REP_DECAY,
  repLabel,
  reputation,
  seasonRep,
} from './reputation'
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

  it('Entlassung zählt nur negativ, Pokal und Europapokal positiv', () => {
    expect(seasonRep(summary({ dismissed: true, place: 1 }))).toEqual([{ text: 'Entlassung', points: -6 }])
    const cup = seasonRep(summary({ cup: 'DFB-Pokal: Sieger' }))
    expect(cup.find((x) => x.text === 'DFB-Pokal-Sieger')?.points).toBe(8)
    const euro = seasonRep(summary({ level: 1, euro: 'Meisterpokal: Sieger' }))
    expect(euro.find((x) => x.text === 'Meisterpokal-Sieger')?.points).toBe(15)
    expect(seasonRep(summary({ euro: 'Europapokal: Viertelfinale' })).find((x) => x.text.startsWith('Europapokal'))?.points).toBe(3)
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

describe('Trainerrangliste', () => {
  it('erfundene Trainer sind fest je Verein und folgen Klasse und Stärke', () => {
    const team = career.teams.find((t) => !t.youthOf && !t.country)!
    expect(aiCoach(team, 3)).toEqual(aiCoach(team, 3))
    expect(aiCoach(team, 3).name).toMatch(/^\S+ \S+$/)
    const level = new Map(career.leagues.filter((l) => l.kind === 'liga').map((l) => [l.id, l.level]))
    const avg = (pred: (lv: number) => boolean) => {
      const reps = career.teams.filter((t) => pred(level.get(t.leagueId) ?? 0)).map((t) => aiCoach(t, level.get(t.leagueId)!).rep)
      return reps.reduce((a, b) => a + b, 0) / reps.length
    }
    expect(avg((lv) => lv >= 1 && lv <= 2)).toBeGreaterThan(avg((lv) => lv >= 8) + 25)
  })

  it('du stehst mit deinem Ruf in der Liste, dein Verein ohne KI-Trainer', () => {
    const list = coachRanking(career)
    const you = list.filter((c) => c.you)
    expect(you).toHaveLength(1)
    expect(you[0].rep).toBe(reputation(career).value)
    expect(list.filter((c) => c.teamId === career.userTeamId)).toHaveLength(1)
    for (let i = 1; i < list.length; i++) expect(list[i - 1].rep).toBeGreaterThanOrEqual(list[i].rep)
    expect(coachTeam(career, you[0])?.id).toBe(career.userTeamId)
  })

  it('Ausschnitt: die Besten und die Plätze um dich herum', () => {
    const list = coachRanking(career)
    const ex = rankingExcerpt(list, 5, 2)
    const idx = list.findIndex((c) => c.you)
    expect(ex.slice(0, 5).map((x) => x.rank)).toEqual([1, 2, 3, 4, 5])
    expect(ex.some((x) => x.coach.you && x.rank === idx + 1)).toBe(true)
    expect(ex.length).toBeLessThanOrEqual(10)
  })
})

import { beforeAll, describe, expect, it } from 'vitest'
import type { GameState, SeasonSummary } from '../types'
import {
  coachesMatchday,
  coachesOf,
  coachRanking,
  coachRep,
  coachTeam,
  ensureCoaches,
  FREE_POOL,
  initialCoaches,
  rankingExcerpt,
  rankingFor,
  replaceUser,
  SACK_FROM,
  teamLevels,
} from './coaches'
import { acceptJob, generateJobOffers } from './jobs'
import { startNewSeason } from './newseason'
import { teamById } from './query'
import { REP_CEILING, reputation } from './reputation'
import { createRng } from './rng'
import { parseSave, serializeSave } from './save'
import { finishSeason, makeCareer } from './testkit'

let career: GameState
let ended: GameState
let next: GameState
beforeAll(() => {
  career = makeCareer(11, 8)
  ended = finishSeason(career)
  next = startNewSeason(ended)
}, 60_000)

/** Jeder Ligaverein außer dem eigenen hat genau einen Trainer */
function checkCoverage(g: GameState) {
  const levels = teamLevels(g)
  const count = new Map<string, number>()
  for (const c of coachesOf(g)) if (c.teamId) count.set(c.teamId, (count.get(c.teamId) ?? 0) + 1)
  for (const [, n] of count) expect(n).toBe(1)
  for (const id of levels.keys()) {
    const team = teamById(g, id)
    if (team.youthOf || team.country) continue
    expect(count.get(id) ?? 0).toBe(id === g.userTeamId && !g.gameOver ? 0 : 1)
  }
}

describe('Trainer zum Start', () => {
  it('jeder Verein einen Trainer, dazu ein Markt vereinsloser Trainer', () => {
    const list = initialCoaches(career)
    expect(list.filter((c) => c.teamId === null)).toHaveLength(FREE_POOL)
    expect(new Set(list.map((c) => c.id)).size).toBe(list.length)
    checkCoverage({ ...career, coaches: list })
  })

  it('fest je Verein: gleiche Namen bei jedem Aufruf', () => {
    expect(initialCoaches(career)).toEqual(initialCoaches(career))
    expect(initialCoaches(career)[0].name).toMatch(/^\S+ \S+$/)
  })

  it('Spitze der Rangliste: Bundesligatrainer mit Titeln, „Toptrainer“ gibt es von Beginn an', () => {
    const list = coachRanking(career)
    expect(list[0].level).toBe(1)
    expect(list[0].rep).toBeGreaterThanOrEqual(70)
    expect(list[0].titles).toBeGreaterThan(0)
    const avg = (pred: (lv: number) => boolean) => {
      const reps = list.filter((c) => c.level !== null && !c.you && pred(c.level)).map((c) => c.rep)
      return reps.reduce((a, b) => a + b, 0) / reps.length
    }
    expect(avg((lv) => lv === 1)).toBeGreaterThan(avg((lv) => lv >= 8) + 35)
  })

  it('Amateurtrainer bleiben unter der Grenze ihrer Klasse', () => {
    const levels = teamLevels(career)
    for (const c of initialCoaches(career)) {
      if (!c.teamId) continue
      expect(coachRep(c, levels)).toBeLessThanOrEqual(REP_CEILING[levels.get(c.teamId)!])
    }
  })
})

describe('Rangliste', () => {
  it('du stehst mit deinem Ruf in der Liste, dein Verein ohne KI-Trainer', () => {
    const list = coachRanking(career)
    const you = list.filter((c) => c.you)
    expect(you).toHaveLength(1)
    expect(you[0].rep).toBe(reputation(career).value)
    expect(list.filter((c) => c.teamId === career.userTeamId)).toHaveLength(1)
    for (let i = 1; i < list.length; i++) expect(list[i - 1].rep).toBeGreaterThanOrEqual(list[i].rep)
    expect(coachTeam(career, you[0])?.id).toBe(career.userTeamId)
  })

  it('nach vier Aufstiegen von ganz unten nicht mehr Erster', () => {
    const g = structuredClone(career)
    const h = (season: number, level: number): SeasonSummary => ({
      season,
      label: `${season}`,
      league: 'Liga',
      level,
      teamId: g.userTeamId,
      place: 1,
      points: 70,
      goalsFor: 80,
      goalsAgainst: 20,
      champion: 'x',
      topScorer: null,
      objective: { targetPlace: 1, label: '' },
      objectiveMet: true,
      move: 'auf',
    })
    g.history = [10, 9, 8, 7].map((lv, i) => h(i + 1, lv))
    const list = coachRanking(g)
    const rank = list.findIndex((c) => c.you) + 1
    expect(rank).toBeGreaterThan(50)
    // in der eigenen Liga aber vorn dabei
    expect(rankingFor(g, 'liga').findIndex((c) => c.you)).toBeLessThan(3)
  })

  it('Ansichten: Profis, eigene Liga, eigener Verband', () => {
    const own = teamById(career, career.userTeamId)
    const profis = rankingFor(career, 'profis')
    for (const c of profis) if (!c.you) expect(c.level).toBeLessThanOrEqual(3)
    expect(profis.length).toBeGreaterThan(40)
    const liga = rankingFor(career, 'liga')
    for (const c of liga) expect(teamById(career, c.teamId).leagueId).toBe(own.leagueId)
    expect(liga.length).toBeGreaterThan(5)
    for (const c of rankingFor(career, 'verband')) expect(teamById(career, c.teamId).verband).toBe(own.verband)
    expect(rankingFor(career, 'gesamt')).toEqual(coachRanking(career))
  })

  it('Ausschnitt: die Besten und die Plätze um dich herum', () => {
    const list = coachRanking(career)
    const ex = rankingExcerpt(list, 5, 2)
    const idx = list.findIndex((c) => c.you)
    expect(ex.slice(0, 5).map((x) => x.rank)).toEqual([1, 2, 3, 4, 5])
    expect(ex.some((x) => x.coach.you && x.rank === idx + 1)).toBe(true)
    expect(ex.length).toBeLessThanOrEqual(10)
  })

  it('alte Spielstände ohne Trainer: werden aus den Vereinen erzeugt', () => {
    const old = structuredClone(career)
    delete old.coaches
    const loaded = parseSave(serializeSave(old)).state
    expect(coachRanking(loaded)).toEqual(coachRanking(old))
    expect(ensureCoaches(loaded)).toBe(loaded.coaches)
  })
})

describe('Karriere und Trainerkarussell', () => {
  it('Saisonende: Ruf fortgeschrieben, ▲▼ gegenüber vorher, Titel des Meisters gezählt', () => {
    const list = coachRanking(ended)
    expect(list.filter((c) => !c.you && c.delta === null)).toEqual([])
    expect(list.some((c) => (c.delta ?? 0) > 0)).toBe(true)
    expect(list.some((c) => (c.delta ?? 0) < 0)).toBe(true)
    const before = new Map(coachesOf(career).map((c) => [c.id, c.titles]))
    const gained = coachesOf(ended).filter((c) => c.titles > (before.get(c.id) ?? 0))
    expect(gained.length).toBeGreaterThan(3)
  })

  it('Entlassungen während der Saison erst ab dem 8. Spieltag, je Verein höchstens eine', () => {
    const mid = (ended.coachMoves ?? []).filter((m) => m.kind === 'entlassen' && m.matchday > 0)
    expect(mid.length).toBeGreaterThan(0)
    // gestempelt mit dem Spieltag der eigenen Liga; Vereine der eigenen Liga erst ab dem 8. Spieltag
    const own = teamById(ended, ended.userTeamId).leagueId
    for (const m of mid) if (teamById(ended, m.teamId).leagueId === own) expect(m.matchday).toBeGreaterThanOrEqual(SACK_FROM)
    expect(new Set(mid.map((m) => m.teamId)).size).toBe(mid.length)
    // auf jede Entlassung während der Saison folgt sofort ein anderer Trainer
    for (const m of mid) {
      const successor = (ended.coachMoves ?? []).find((n) => n.kind === 'neu' && n.teamId === m.teamId && n.matchday === m.matchday)
      expect(successor).toBeDefined()
      expect(successor!.coach).not.toBe(m.coach)
    }
  })

  it('nach der Sommerpause sind alle Stellen besetzt; Wechsel stehen in der Sommerpause', () => {
    checkCoverage(next)
    const summer = (next.coachMoves ?? []).filter((m) => m.season === next.season.number)
    expect(summer.length).toBeGreaterThan(0)
    for (const m of summer) expect(m.matchday).toBe(0)
    expect(summer.some((m) => m.kind === 'neu')).toBe(true)
    expect(coachesOf(next).filter((c) => c.teamId === null).length).toBeGreaterThanOrEqual(FREE_POOL)
  })

  it('Trainer werden älter', () => {
    const byId = new Map(coachesOf(ended).map((c) => [c.id, c.age]))
    const aged = coachesOf(next).filter((c) => byId.has(c.id))
    expect(aged.length).toBeGreaterThan(100)
    for (const c of aged) expect(c.age).toBe(byId.get(c.id)! + 1)
  })

  it('Jobwechsel: Der Trainer deines neuen Vereins muss gehen, dein alter Verein bekommt einen', () => {
    const s = structuredClone(ended)
    s.jobOffers = generateJobOffers(s, 'erfolg', createRng(3))
    if (s.jobOffers.length === 0) s.jobOffers = [{ teamId: s.teams.find((t) => t.leagueId === teamById(s, s.userTeamId).leagueId && t.id !== s.userTeamId)!.id, text: '' }]
    const target = s.jobOffers[0].teamId
    const oldTeam = s.userTeamId
    const moved = startNewSeason(acceptJob(s, target))
    expect(moved.userTeamId).toBe(target)
    expect(coachesOf(moved).some((c) => c.teamId === target)).toBe(false)
    expect(coachesOf(moved).some((c) => c.teamId === oldTeam)).toBe(true)
    checkCoverage(moved)
  })

  it('Entlassung während der Saison: dein Verein bekommt sofort einen Nachfolger', () => {
    const s = structuredClone(career)
    ensureCoaches(s)
    s.gameOver = true
    replaceUser(s, s.userTeamId, createRng(5))
    expect(coachesOf(s).filter((c) => c.teamId === s.userTeamId)).toHaveLength(1)
  })

  it('Spieltag ohne Krise: niemand wird entlassen', () => {
    const s = structuredClone(career)
    coachesMatchday(s, createRng(1))
    expect(s.coachMoves ?? []).toEqual([])
  })
})

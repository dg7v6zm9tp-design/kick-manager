import { describe, expect, it } from 'vitest'
import type { GameState, Legend, SeasonSummary } from '../types'
import {
  careerAtClub,
  clubLegends,
  clubPromotions,
  clubSeasons,
  clubTrophies,
  KEEP_BY_APPS,
  KEEP_BY_GOALS,
  museumClubs,
  museumFacts,
  spanLabel,
  trimLegends,
  updateLegends,
} from './museum'
import { startNewSeason } from './newseason'
import { leagueById, teamById } from './query'
import { finishSeason, makeCareer, playRound } from './testkit'

function summary(g: GameState, over: Partial<SeasonSummary>): SeasonSummary {
  return {
    season: 1,
    label: '2025/26',
    league: 'Kreisklasse 1',
    level: 9,
    teamId: g.userTeamId,
    place: 5,
    points: 40,
    goalsFor: 40,
    goalsAgainst: 35,
    champion: 'FC Irgendwo',
    topScorer: null,
    objective: g.season.objective,
    objectiveMet: true,
    ...over,
  }
}

const legend = (id: string, apps: number, goals: number): Legend => ({
  id,
  firstName: 'Max',
  lastName: `L${id}`,
  position: 'ST',
  age: 30,
  apps,
  goals,
  from: 1,
  to: 2,
})

describe('Vereinsmuseum', () => {
  it('beschriftet Zeiträume', () => {
    expect(spanLabel(1, 1)).toBe('2025/26')
    expect(spanLabel(1, 4)).toBe('2025–2029')
  })

  it('zählt Einsätze und Tore je Verein aus den Karrieredaten', () => {
    const p = {
      career: [
        [1, 'a', 20, 3, 1],
        [2, 'b', 30, 10, 2],
        [3, 'a', 25, 5, 4],
        [4, 'a', 0, 0, 0],
      ] as [number, string, number, number, number][],
    }
    expect(careerAtClub(p, 'a')).toEqual({ apps: 45, goals: 8, from: 1, to: 3 })
    expect(careerAtClub(p, 'b')).toEqual({ apps: 30, goals: 10, from: 2, to: 2 })
    expect(careerAtClub(p, 'c')).toBeNull()
    expect(careerAtClub({}, 'a')).toBeNull()
  })

  it('behält die Rekordspieler und die besten Torschützen', () => {
    const list = Array.from({ length: 60 }, (_, i) => legend(`p${i}`, 100 + i, 0))
    // Torjäger mit wenigen Einsätzen
    for (let i = 0; i < 20; i++) list.push(legend(`t${i}`, 10, 30 + i))
    const kept = trimLegends(list)
    expect(kept).toHaveLength(KEEP_BY_APPS + KEEP_BY_GOALS)
    expect(kept[0].id).toBe('p59')
    expect(kept.some((l) => l.id === 'p30')).toBe(true)
    expect(kept.some((l) => l.id === 'p29')).toBe(false)
    expect(kept.some((l) => l.id === 't19')).toBe(true)
    expect(kept.some((l) => l.id === 't4')).toBe(false)
  })

  it('führt die Legenden über Saisons und Karriereende hinaus', () => {
    const g = finishSeason(makeCareer(11))
    const club = g.userTeamId
    const next = startNewSeason(g)
    const stored = next.legends?.[club] ?? []
    expect(stored.length).toBeGreaterThan(10)
    const own = Object.values(g.players).filter((p) => p.teamId === club && p.stats.apps > 0)
    for (const p of own) {
      const l = stored.find((x) => x.id === p.id)!
      expect(l).toMatchObject({ apps: p.stats.apps, goals: p.stats.goals, from: g.season.number, to: g.season.number })
    }
    // Ein Spieler beendet seine Karriere: er bleibt im Museum
    const veteran = own.sort((a, b) => b.stats.apps - a.stats.apps)[0]
    const gone = structuredClone(next)
    delete gone.players[veteran.id]
    const rows = clubLegends(gone, club, 50)
    const row = rows.apps.find((r) => r.id === veteran.id)!
    expect(row).toMatchObject({ apps: veteran.stats.apps, active: false })
    // Während der Saison zählen die laufenden Einsätze mit
    let live = next
    for (let i = 0; i < 3; i++) live = playRound(live)
    const top = clubLegends(live, club, 50).apps
    for (const r of top.filter((x) => x.active)) {
      const p = live.players[r.id]
      expect(r.apps).toBe((careerAtClub(p, club)?.apps ?? 0) + p.stats.apps)
      if (p.stats.apps > 0) expect(r.to).toBe(live.season.number)
    }
    expect(top.map((r) => r.apps)).toEqual([...top.map((r) => r.apps)].sort((a, b) => b - a))
  })

  it('merkt sich alle Vereine, die du trainiert hast', () => {
    const g = makeCareer(12)
    expect(museumClubs(g)).toEqual([g.userTeamId])
    const h = { ...g, history: [summary(g, { teamId: 'alt' }), summary(g, { teamId: 'alt', season: 2 })] }
    expect(museumClubs(h)).toEqual(['alt', g.userTeamId])
    // Legenden nur für Museumsvereine
    const s = structuredClone(g)
    s.history = h.history
    updateLegends(s)
    expect(Object.keys(s.legends ?? {}).every((id) => id === 'alt' || id === g.userTeamId)).toBe(true)
  })

  it('sammelt Titel und Aufstiege, nicht aber Saisons mit Entlassung', () => {
    const g = makeCareer(13)
    g.history = [
      summary(g, { season: 1, label: '2025/26', league: 'Kreisklasse 1', level: 9, place: 1, move: 'auf', cup: 'Kreispokal Oberland: Sieger' }),
      summary(g, { season: 2, label: '2026/27', league: 'Kreisliga 2', level: 8, place: 2, move: 'auf', cup: 'Kreispokal Oberland: Sieger' }),
      summary(g, { season: 3, label: '2027/28', league: 'Bezirksliga Süd', level: 7, place: 1, move: 'auf', dismissed: true }),
      summary(g, { season: 3, label: '2027/28', league: 'Bundesliga', level: 1, place: 4, teamId: 'fremd', euro: 'Meisterpokal: Sieger' }),
    ]
    expect(clubSeasons(g, g.userTeamId)).toHaveLength(3)
    const trophies = clubTrophies(g, g.userTeamId)
    expect(trophies).toEqual([
      { kind: 'meister', name: 'Kreisklasse 1', seasons: ['2025/26'] },
      { kind: 'pokal', name: 'Kreispokal Oberland', seasons: ['2025/26', '2026/27'] },
    ])
    expect(clubTrophies(g, 'fremd')).toEqual([{ kind: 'europa', name: 'Meisterpokal', seasons: ['2027/28'] }])
    const promos = clubPromotions(g, g.userTeamId)
    expect(promos).toHaveLength(2)
    expect(promos[0]).toEqual({ season: '2025/26', from: 'Kreisklasse 1', to: 'Kreisliga 2', place: 1 })
    expect(promos[1].to).toBe('Bezirksliga Süd')
    // Zielliga des letzten Aufstiegs: offen bis zur neuen Saison, dann die aktuelle Liga
    const last = { ...g, history: g.history.slice(0, 1), season: { ...g.season, number: 1 } }
    expect(clubPromotions(last, g.userTeamId)[0].to).toBeNull()
    last.season = { ...g.season, number: 2 }
    expect(clubPromotions(last, g.userTeamId)[0].to).toBe(leagueById(g, teamById(g, g.userTeamId).leagueId)!.name)

    const facts = museumFacts(g, g.userTeamId)
    expect(facts).toMatchObject({ seasons: 3, titles: 3, promotions: 2 })
    expect(facts.highest?.level).toBe(Math.min(7, leagueById(g, teamById(g, g.userTeamId).leagueId)!.level))
    expect(museumFacts(g, 'nirgends')).toEqual({ seasons: 0, titles: 0, promotions: 0, highest: null })
  })
})

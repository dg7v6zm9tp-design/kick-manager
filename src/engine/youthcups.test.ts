import { describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import { rateAcademy } from './academyrep'
import { euroOf } from './euro'
import { teamById, userLeague } from './query'
import { finishSeason, makeCareer, playRound } from './testkit'
import { youthIdOf, youthLeague, youthSquad } from './youth'
import {
  championshipName,
  cupReputation,
  cupStatus,
  EURO_NAME,
  euroQualified,
  playEndrunde,
  playYouthCups,
  pokalName,
  seasonCups,
  winnerOf,
  youthTicker,
} from './youthcups'

/** eigene Jugendliga gewinnen lassen und beenden */
function winLeague(g: GameState, group: 'U19' | 'U17'): void {
  const league = youthLeague(g, group)!
  const own = youthIdOf(g.userTeamId, group)
  for (const md of league.matchdays) {
    for (const m of md) {
      m.result = m.homeId === own ? { homeGoals: 3, awayGoals: 0 } : m.awayId === own ? { homeGoals: 0, awayGoals: 3 } : { homeGoals: 1, awayGoals: 1 }
    }
  }
  league.played = league.matchdays.length
}

describe('Junioren-Pokal', () => {
  it('16 Teams, vier Runden über die Saison verteilt, erste Runde ausgelost', () => {
    const g = makeCareer(1, 6)
    const [pokal] = seasonCups(g)
    expect(pokal.kind).toBe('pokal')
    expect(pokal.name).toBe(pokalName(6))
    expect(pokal.teams).toHaveLength(16)
    expect(pokal.teams.filter((t) => t.own)).toHaveLength(1)
    expect(new Set(pokal.teams.map((t) => t.id)).size).toBe(16)
    expect(pokal.rounds.map((r) => r.name)).toEqual(['Achtelfinale', 'Viertelfinale', 'Halbfinale', 'Finale'])
    const at = pokal.rounds.map((r) => r.at)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(at[3]).toBeLessThan(userLeague(g).matchdays.length)
    expect(pokal.rounds[0].matches).toHaveLength(8)
    expect(cupStatus(pokal).next?.round).toBe('Achtelfinale')
    expect(pokalName(1)).toBe('DFB-Junioren-Vereinspokal')
  })

  it('wird mit den Spieltagen gespielt, ohne die Ligastatistik der Jugend zu verändern', { timeout: 60000 }, () => {
    const g = structuredClone(makeCareer(2, 6))
    const apps = youthSquad(g).map((p) => p.stats.apps + p.stats.goals)
    const news = playYouthCups(g, Infinity)
    expect(youthSquad(g).map((p) => p.stats.apps + p.stats.goals)).toEqual(apps)
    const [pokal] = seasonCups(g)
    expect(pokal.current).toBe(4)
    expect(pokal.winnerId).toBeDefined()
    expect(pokal.rounds.every((r, i) => r.matches.length === 8 >> i)).toBe(true)
    for (const r of pokal.rounds) for (const m of r.matches) expect(winnerOf(m)).toBeDefined()
    // das eigene Team bekommt eine Meldung je Spiel
    expect(news.length).toBeGreaterThanOrEqual(1)
    expect(news[0]).toContain('U19 · ')
    const st = cupStatus(pokal)
    expect(st.out || st.won).toBe(true)
    // nach Spieltagen: nur fällige Runden
    let s = makeCareer(2, 6)
    const first = seasonCups(s)[0].rounds[0].at
    while (s.season.played < first) s = playRound(s)
    expect(seasonCups(s)[0].current).toBeGreaterThanOrEqual(1)
  })
})

describe('Endrunde um die Meisterschaft', () => {
  it('Meister der U19 spielt die Endrunde mit acht Teams', () => {
    const g = structuredClone(makeCareer(1, 6))
    winLeague(g, 'U19')
    const news = playEndrunde(g)
    const end = seasonCups(g).find((c) => c.kind === 'endrunde')!
    expect(end.group).toBe('U19')
    expect(end.teams).toHaveLength(8)
    expect(end.current).toBe(3)
    expect(end.winnerId).toBeDefined()
    expect(news[0]).toContain('Als Meister')
    expect(end.name).toContain('A-Junioren-Meisterschaft')
    expect(championshipName(2, 'by', 'U17')).toBe('Deutsche B-Junioren-Meisterschaft')
    expect(championshipName(9, 'by', 'U19')).toBe('A-Junioren-Kreismeisterschaft')
    // ohne Spitzenplatz keine Endrunde
    const none = structuredClone(makeCareer(1, 6))
    const league = youthLeague(none)!
    league.played = league.matchdays.length
    const own = youthIdOf(none.userTeamId)
    for (const md of league.matchdays) for (const m of md) m.result = m.homeId === own || m.awayId === own ? { homeGoals: 0, awayGoals: 0 } : { homeGoals: 2, awayGoals: 0 }
    expect(playEndrunde(none).some((t) => t.startsWith('U19'))).toBe(false)
  })

  it('Titel zählen für den Ruf der Akademie und die Statistik', () => {
    let hit: GameState | null = null
    for (let seed = 1; seed < 30 && !hit; seed++) {
      const g = structuredClone(makeCareer(seed, 6))
      winLeague(g, 'U19')
      for (const p of youthSquad(g, 'U19')) p.strength = 90
      playEndrunde(g)
      if (seasonCups(g).some((c) => c.kind === 'endrunde' && cupStatus(c).won)) hit = g
    }
    expect(hit).not.toBeNull()
    expect(hit!.stats.youthChampion).toBe(1)
    const gains = cupReputation(hit!)
    expect(gains[0].why).toContain('gewinnt die')
    expect(rateAcademy(hit!).reasons.some((r) => r.includes('gewinnt die'))).toBe(true)
  })
})

describe('Junioren-Meisterpokal', () => {
  it('nur für Vereine im Meisterpokal oder den deutschen Meister', () => {
    expect(euroQualified(makeCareer(1, 6))).toBe(false)
    expect(seasonCups(makeCareer(1, 6)).some((c) => c.kind === 'europa')).toBe(false)
    let found: GameState | null = null
    for (let pick = 0; pick < 6 && !found; pick++) {
      const g = makeCareer(1, 1, pick)
      if (euroOf(g, g.userTeamId)?.kind === 'meister') found = g
    }
    expect(found).not.toBeNull()
    const euro = seasonCups(found!).find((c) => c.kind === 'europa')!
    expect(euro.name).toBe(EURO_NAME)
    expect(euro.teams).toHaveLength(16)
    expect(euro.rounds[0].matches).toHaveLength(8)
    // Gegner sind Vereine aus dem Meisterpokal
    const meister = found!.euro!.find((c) => c.kind === 'meister')!
    for (const t of euro.teams.filter((x) => !x.own)) expect(meister.teamIds).toContain(t.id.replace('yc-U19-', ''))
  })
})

describe('Jugendticker', () => {
  it('zeigt die neuesten Spiele der eigenen Jahrgänge', { timeout: 60000 }, () => {
    let g = makeCareer(3, 6)
    expect(youthTicker(g)).toEqual([])
    while (g.season.played < 4) g = playRound(g)
    const lines = youthTicker(g)
    expect(lines.length).toBeGreaterThan(0)
    for (const l of lines) {
      expect(['U19', 'U17', 'U15']).toContain(l.group)
      expect(l.opponent).not.toBe('–')
    }
    // am Saisonende ist alles gespielt
    const end = finishSeason(makeCareer(3, 6))
    expect(youthTicker(end).filter((l) => !l.comp.includes(',')).length).toBe(3)
    expect(teamById(end, end.userTeamId)).toBeDefined()
  })
})

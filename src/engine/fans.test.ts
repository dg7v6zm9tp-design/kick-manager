import { describe, expect, it } from 'vitest'
import type { GameState, SeasonSummary } from '../types'
import { expectedHomeCrowd } from './club'
import {
  clubRecord,
  FAN_DAY_GAIN,
  FAN_NEUTRAL,
  FAVORITE_SALE,
  fanBoardDelta,
  fanCrowdFactor,
  fanDayBlocker,
  fanDayCost,
  fanDayKey,
  fanFavorite,
  fanLevel,
  fansAfterCup,
  fansAfterLeagueMatch,
  fansAfterSeason,
  fansOf,
  fansOnTransfer,
  holdFanDay,
  matchMood,
  popularity,
  PROTEST_END,
  PROTEST_START,
  shiftFans,
  TICKET_MOOD,
} from './fans'
import { acceptJob } from './jobs'
import { startNewSeason } from './newseason'
import { squadOf, teamById, userLeague } from './query'
import { finishSeason, makeCareer, playRound } from './testkit'
import { movePlayer } from './transfers'
import { youthIdOf } from './youth'

const base = makeCareer(21)
const fresh = (): GameState => structuredClone(base)

function withMood(mood: number, protest = false): GameState {
  const g = fresh()
  g.fans = { mood, protest, log: [] }
  return g
}

function summary(g: GameState, over: Partial<SeasonSummary>): SeasonSummary {
  return {
    season: g.season.number,
    label: g.season.label,
    league: 'Kreisklasse 1',
    level: 9,
    teamId: g.userTeamId,
    place: 6,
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

/** eigener Spieler mit so vielen Ligaeinsätzen in dieser Saison */
function regular(g: GameState, index: number, apps: number, goals = 0) {
  const p = squadOf(g, g.userTeamId)[index]
  p.stats = { ...p.stats, apps, goals }
  return p
}

describe('Grundlagen', () => {
  it('ohne Eintrag gilt eine neutrale Stimmung', () => {
    expect(fansOf({})).toEqual({ mood: FAN_NEUTRAL, protest: false, log: [] })
    expect(fansOf(base).mood).toBe(FAN_NEUTRAL)
  })

  it('fanLevel beschreibt die Stimmung in fünf Stufen', () => {
    expect(fanLevel(85).label).toBe('begeistert')
    expect(fanLevel(60).label).toBe('zufrieden')
    expect(fanLevel(45).label).toBe('gespalten')
    expect(fanLevel(PROTEST_START).label).toBe('unzufrieden')
    expect(fanLevel(10).label).toBe('wütend')
    expect(fanLevel(10).tone).toBe('loss')
  })

  it('shiftFans begrenzt auf 0–100, notiert den Grund und hält das Protokoll kurz', () => {
    const g = fresh()
    shiftFans(g, 55, 'Riesenparty')
    expect(fansOf(g).mood).toBe(100)
    expect(fansOf(g).log[0]).toMatchObject({ delta: 55, text: 'Riesenparty', season: g.season.number })
    for (let i = 0; i < 12; i++) shiftFans(g, -1, `Nr. ${i}`)
    expect(fansOf(g).log).toHaveLength(8)
    expect(fansOf(g).log[0].text).toBe('Nr. 11')
    expect(fansOf(g).mood).toBe(88)
  })

  it('ohne Verein ändert sich nichts', () => {
    const g = fresh()
    g.gameOver = true
    const before = structuredClone(g.fans)
    shiftFans(g, -20, 'egal')
    expect(g.fans).toEqual(before)
  })

  it('Protest beginnt unter 25 und endet erst ab 35', () => {
    const g = withMood(30)
    shiftFans(g, -6, 'Pleite')
    expect(fansOf(g).protest).toBe(true)
    expect(g.news[g.news.length - 1].text).toContain('Fanprotest')
    shiftFans(g, 8, 'Sieg')
    expect(fansOf(g).mood).toBe(32)
    expect(fansOf(g).protest).toBe(true)
    shiftFans(g, PROTEST_END - 32, 'Sieg')
    expect(fansOf(g).protest).toBe(false)
    expect(g.news[g.news.length - 1].text).toContain('beruhigt')
  })
})

describe('Wirkung', () => {
  it('Zuschauerfaktor nur für den eigenen Verein, Protest kostet 8 %', () => {
    const g = withMood(85)
    expect(fanCrowdFactor(g, g.userTeamId)).toBeCloseTo(1.1)
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    expect(fanCrowdFactor(g, other)).toBe(1)
    expect(fanCrowdFactor(withMood(FAN_NEUTRAL), g.userTeamId)).toBe(1)
    expect(fanCrowdFactor(withMood(20, true), g.userTeamId)).toBeCloseTo(0.84 * 0.92)
  })

  it('bessere Stimmung bringt mehr erwartete Zuschauer', () => {
    const high = expectedHomeCrowd(withMood(90)).demand
    const mid = expectedHomeCrowd(withMood(FAN_NEUTRAL)).demand
    const low = expectedHomeCrowd(withMood(15, true)).demand
    expect(high).toBeGreaterThan(mid)
    expect(mid).toBeGreaterThan(low)
  })

  it('Vorstand: begeisterte Fans helfen, Protest schadet', () => {
    expect(fanBoardDelta({ mood: 100, protest: false })).toBeCloseTo(0.5)
    expect(fanBoardDelta({ mood: FAN_NEUTRAL, protest: false })).toBe(0)
    expect(fanBoardDelta({ mood: 20, protest: true })).toBeCloseTo(-1.5)
  })
})

describe('Ligaspiele', () => {
  it('matchMood: Sieg, Niederlage, Überraschung und Kantersieg', () => {
    expect(matchMood(2, 1, 60, 60)).toBe(3)
    expect(matchMood(0, 1, 60, 60)).toBe(-3)
    expect(matchMood(1, 1, 60, 60)).toBe(0)
    // Sieg gegen einen deutlich stärkeren Gegner zählt mehr, Niederlage gegen einen schwächeren schmerzt mehr
    expect(matchMood(1, 0, 50, 70)).toBe(5)
    expect(matchMood(0, 1, 70, 50)).toBe(-5)
    expect(matchMood(1, 1, 50, 60)).toBe(1)
    expect(matchMood(4, 0, 60, 60)).toBe(4)
    expect(matchMood(0, 3, 60, 60)).toBe(-4)
  })

  it('günstige Karten heben die Stimmung bei Heimspielen, teure senken sie', () => {
    const opponentId = userLeague(base).teamIds.find((id) => id !== base.userTeamId)!
    const moodWith = (ticket: number, home: boolean) => {
      const g = fresh()
      g.ticket = ticket
      fansAfterLeagueMatch(g, { own: 1, opp: 1, opponentId, home })
      return fansOf(g)
    }
    expect(moodWith(0, true).mood).toBeGreaterThan(moodWith(2, true).mood)
    expect(moodWith(4, true).mood).toBeLessThan(moodWith(2, true).mood)
    expect(moodWith(4, false).mood).toBe(moodWith(2, false).mood)
    expect(moodWith(4, true).log[0].text).toContain('teure Karten')
    expect(TICKET_MOOD).toHaveLength(5)
  })

  it('der Vorstand bekommt nur ganze Punkte, der Rest wird gesammelt', () => {
    const g = withMood(100)
    const opponentId = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    g.boardConfidence = 50
    for (let i = 0; i < 4; i++) fansAfterLeagueMatch(g, { own: 1, opp: 1, opponentId, home: false })
    expect(Number.isInteger(g.boardConfidence)).toBe(true)
    expect(g.boardConfidence).toBe(51)
    expect(fansOf(g).carry).toBeGreaterThan(0)
  })

  it('nach einem Spieltag steht das eigene Spiel im Fanprotokoll', () => {
    const g = playRound(fresh())
    const f = fansOf(g)
    expect(f.log[0].text).toMatch(/^(Sieg|Niederlage|Remis) /)
    expect(f.mood).not.toBe(FAN_NEUTRAL)
    expect(Number.isInteger(g.boardConfidence)).toBe(true)
  })
})

describe('Pokale', () => {
  it('Siege, Titel und Blamagen', () => {
    const g = fresh()
    fansAfterCup(g, { comp: 'Kreispokal', opponent: 'Nachbar', won: true, final: false, lowerOpponent: false })
    expect(fansOf(g).mood).toBe(62)
    fansAfterCup(g, { comp: 'Kreispokal', opponent: 'Nachbar', won: true, final: true, lowerOpponent: false })
    expect(fansOf(g).mood).toBe(68)
    fansAfterCup(g, { comp: 'Kreispokal', opponent: 'Dorfclub', won: false, final: false, lowerOpponent: true })
    expect(fansOf(g).mood).toBe(64)
    expect(fansOf(g).log[0].text).toContain('Blamage')
    fansAfterCup(g, { comp: 'Meisterpokal', opponent: 'Riese', won: false, final: false, lowerOpponent: false, euro: true })
    expect(fansOf(g).mood).toBe(63)
    fansAfterCup(g, { comp: 'Meisterpokal', opponent: 'Riese', won: true, final: true, lowerOpponent: false, euro: true })
    expect(fansOf(g).mood).toBe(73)
  })
})

describe('Publikumsliebling', () => {
  it('braucht 15 Einsätze, Eigengewächse nur 5', () => {
    const g = fresh()
    expect(fanFavorite(g)).toBeNull()
    const p = regular(g, 3, 14)
    expect(popularity(g, p)).toBeNull()
    p.stats.apps = 15
    expect(popularity(g, p)).not.toBeNull()
    const kid = regular(g, 5, 5)
    expect(popularity(g, kid)).toBeNull()
    kid.career = [[g.season.number - 1, youthIdOf(g.userTeamId), 20, 4, 2]]
    expect(popularity(g, kid)).not.toBeNull()
  })

  it('clubRecord zählt Vereinseinsätze mit der laufenden Saison', () => {
    const g = fresh()
    const p = regular(g, 1, 10, 2)
    p.career = [
      [g.season.number - 2, youthIdOf(g.userTeamId), 18, 9, 3],
      [g.season.number - 1, g.userTeamId, 12, 1, 0],
      [g.season.number - 1, 'anderer-verein', 9, 0, 0],
    ]
    expect(clubRecord(g, p)).toEqual({ apps: 22, goals: 3, seasons: 1, homegrown: true })
  })

  it('Einsätze, Tore, Vereinsjahre und gute Noten machen beliebt', () => {
    const g = fresh()
    const a = regular(g, 2, 20)
    const b = regular(g, 4, 20, 6)
    expect(fanFavorite(g)?.id).toBe(b.id)
    a.career = [
      [g.season.number - 2, g.userTeamId, 30, 1, 2],
      [g.season.number - 1, g.userTeamId, 28, 2, 1],
    ]
    expect(fanFavorite(g)?.id).toBe(a.id)
    const before = popularity(g, b)!
    b.stats = { ...b.stats, graded: 10, gradeSum: 25 }
    expect(popularity(g, b)!).toBeCloseTo(before + 8)
  })
})

describe('Transfers', () => {
  it('Verkauf des Publikumslieblings löst Unmut aus', () => {
    const g = fresh()
    const fav = regular(g, 6, 25, 5)
    const buyer = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    movePlayer(g, fav.id, buyer, 50_000)
    expect(fansOf(g).mood).toBe(FAN_NEUTRAL + FAVORITE_SALE)
    expect(fansOf(g).log[0].text).toContain('Publikumsliebling')
  })

  it('Abgabe eines Leistungsträgers kostet etwas, ein Ergänzungsspieler nichts', () => {
    const g = fresh()
    const squad = squadOf(g, g.userTeamId).sort((a, b) => b.strength - a.strength)
    fansOnTransfer(g, squad[0], g.userTeamId, null)
    expect(fansOf(g).mood).toBe(FAN_NEUTRAL - 4)
    fansOnTransfer(g, squad[squad.length - 1], g.userTeamId, null)
    expect(fansOf(g).mood).toBe(FAN_NEUTRAL - 4)
  })

  it('Neuzugänge: Star +4, Verstärkung +2', () => {
    const g = fresh()
    const best = Math.max(...squadOf(g, g.userTeamId).map((p) => p.strength))
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    const [star, solid] = squadOf(g, other)
    star.strength = best + 3
    solid.strength = best
    movePlayer(g, star.id, g.userTeamId, 0)
    expect(fansOf(g).mood).toBe(FAN_NEUTRAL + 4)
    movePlayer(g, solid.id, g.userTeamId, 0)
    expect(fansOf(g).mood).toBe(FAN_NEUTRAL + 6)
  })
})

describe('Saisonbilanz', () => {
  it('Titel, Aufstieg, Abstieg und Saisonziel', () => {
    const mood = (over: Partial<SeasonSummary>) => {
      const g = fresh()
      fansAfterSeason(g, summary(g, over))
      return fansOf(g)
    }
    // Ergebnis + 30 % Rückkehr zur Mitte
    expect(mood({ place: 1, move: 'auf' }).mood).toBeCloseTo(60 + 18 * 0.7)
    expect(mood({ move: 'ab', objectiveMet: false }).mood).toBeCloseTo(60 - 12 * 0.7)
    expect(mood({ objectiveMet: true }).mood).toBeCloseTo(60 + 3 * 0.7)
    expect(mood({ objectiveMet: false }).mood).toBeCloseTo(60 - 4 * 0.7)
    expect(mood({ dismissed: true }).log).toEqual([])
  })

  it('der Saisonwechsel schreibt die Bilanz ins Protokoll, ein neuer Job setzt die Fans zurück', () => {
    const end = finishSeason(fresh())
    // Trainer bleibt im Amt (finishSeason hebt nur das Spielende auf, nicht die Entlassung in der Bilanz)
    end.history[end.history.length - 1].dismissed = false
    const next = startNewSeason(end)
    const f = fansOf(next)
    expect(f.log.some((e) => e.season === next.season.number && e.matchday === 0)).toBe(true)
    expect(f.carry).toBe(0)

    const s = structuredClone(end)
    s.fans = { mood: 10, protest: true, log: [] }
    const other = userLeague(s).teamIds.find((id) => id !== s.userTeamId)!
    s.jobOffers = [{ teamId: other, text: 'Angebot' }]
    expect(acceptJob(s, other).fans).toBeUndefined()
  })
})

describe('Fantag', () => {
  it('kostet 1,5 % des Gehaltsbudgets, mindestens 1.000 €', () => {
    const g = fresh()
    const team = teamById(g, g.userTeamId)
    team.salaryBudget = 10_000
    expect(fanDayCost(g)).toBe(1000)
    team.salaryBudget = 2_000_000
    expect(fanDayCost(g)).toBe(30_000)
  })

  it('einmal je Halbserie: bucht die Kosten und hebt die Stimmung', () => {
    const g = fresh()
    const team = teamById(g, g.userTeamId)
    team.balance = 10_000_000
    expect(fanDayBlocker(g)).toBeNull()
    const r = holdFanDay(g)
    expect(r.outcome).toBe('angenommen')
    expect(fansOf(r.state).mood).toBe(FAN_NEUTRAL + FAN_DAY_GAIN)
    expect(teamById(r.state, g.userTeamId).balance).toBe(10_000_000 - fanDayCost(g))
    expect(r.state.ledger[r.state.ledger.length - 1]).toMatchObject({ kind: 'fans', text: 'Fantag' })
    expect(holdFanDay(r.state).outcome).toBe('fehler')
    expect(fanDayBlocker(r.state)).toContain('Halbserie')
    // Rückrunde: wieder möglich
    const later = structuredClone(r.state)
    later.season.played = userLeague(later).matchdays.length / 2
    expect(fanDayKey(later)).toBe(`${later.season.number}-2`)
    expect(fanDayBlocker(later)).toBeNull()
  })

  it('nicht ohne Geld und nicht nach Saisonende', () => {
    const g = fresh()
    teamById(g, g.userTeamId).balance = 0
    expect(fanDayBlocker(g)).toContain('Kontostand')
    expect(holdFanDay(g).state).toBe(g)
    const ended = fresh()
    ended.seasonEnded = true
    expect(fanDayBlocker(ended)).toContain('neuen Saison')
  })
})

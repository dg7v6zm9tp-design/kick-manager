import { describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import {
  BREAK_GAMES,
  breakRounds,
  callUps,
  CLUB_LIMIT,
  eligibleLevel,
  internationalBreak,
  intlText,
  isBreakRound,
  nationOf,
  NATIONS,
  nextBreak,
  type NationId,
  playTournament,
  qualified,
  SQUAD_LIMIT,
  summerTournament,
  TOURNAMENT_FITNESS,
  tournamentFatigue,
} from './nations'
import { userLeague, winterBreak } from './query'
import { parseSave, serializeSave } from './save'
import { squadOf } from './season'
import { finishSeason, makeCareer, makePlayer } from './testkit'
import { CAP_BONUS_MAX, intlBonus, marketValue, playerValue } from './value'
import { youthIdsOf } from './youth'

/** Bundesliga-Karriere mit dem stärksten Verein */
const topCareer = (seed = 4) => makeCareer(seed, 1, 0)

function withNation(id: NationId): string {
  for (let i = 0; i < 10_000; i++) if (nationOf({ id: `x${i}` }).id === id) return `x${i}`
  throw new Error(id)
}

describe('Nationalität', () => {
  it('ist fest und folgt ungefähr den Anteilen', () => {
    expect(nationOf({ id: 'p42' })).toBe(nationOf({ id: 'p42' }))
    const count: Record<string, number> = {}
    for (let i = 0; i < 20_000; i++) {
      const n = nationOf({ id: `p${i}` }).id
      count[n] = (count[n] ?? 0) + 1
    }
    // Der Fallback für alte Spielstände (ohne gespeicherte Nation) verteilt nur
    // auf die fünf deutschsprachigen Länder; alle anderen kommen allein über
    // player.nation zustande und tauchen hier nie auf.
    for (const n of NATIONS) expect((count[n.id] ?? 0) / 20_000).toBeCloseTo(n.share / 100, 1)
    expect(NATIONS.filter((n) => n.share > 0).map((n) => n.id)).toEqual(['GER', 'AUT', 'SUI', 'LUX', 'LIE'])
    expect(NATIONS.reduce((s, n) => s + n.share, 0)).toBe(100)
  })

  it('A-Team nach Stärke, U21 bis 21 Jahre, U19 auch über das Potenzial', () => {
    const id = withNation('GER')
    const ger = NATIONS[0]
    const base = { id, age: 25, strength: ger.a, potential: ger.a }
    expect(eligibleLevel(base)).toBe('A')
    expect(eligibleLevel({ ...base, strength: ger.a - 1 })).toBeNull()
    expect(eligibleLevel({ ...base, age: 21, strength: ger.u21 })).toBe('U21')
    expect(eligibleLevel({ ...base, age: 22, strength: ger.u21 })).toBeNull()
    expect(eligibleLevel({ ...base, age: 18, strength: 30, potential: ger.u19Potential })).toBe('U19')
    expect(eligibleLevel({ ...base, age: 20, strength: 30, potential: ger.u19Potential })).toBeNull()
    // Liechtenstein nominiert schon deutlich schwächere Spieler
    const lie = NATIONS.find((n) => n.id === 'LIE')!
    expect(eligibleLevel({ id: withNation('LIE'), age: 28, strength: lie.a, potential: lie.a })).toBe('A')
  })
})

describe('Länderspielpausen', () => {
  it('vier Pausen, nie zur Winterpause und nie nach dem letzten Spieltag', () => {
    for (const level of [1, 3, 8]) {
      const g = makeCareer(2, level)
      const rounds = breakRounds(g)
      const total = userLeague(g).matchdays.length
      expect(rounds).toHaveLength(4)
      expect(rounds).not.toContain(winterBreak(g))
      expect([...rounds].sort((a, b) => a - b)).toEqual(rounds)
      for (const r of rounds) expect(r).toBeGreaterThan(0)
      for (const r of rounds) expect(r).toBeLessThan(total)
    }
    const g = topCareer()
    expect(breakRounds(g)).toEqual([3, 8, 12, 26])
    expect(nextBreak(g)).toBe(3)
    g.season.played = 26
    expect(nextBreak(g)).toBeNull()
    expect(isBreakRound(g)).toBe(true)
  })

  it('Nominierungen: je Land und Auswahl begrenzt, Junioren je Verein gedeckelt, Verletzte bleiben daheim', () => {
    const g = topCareer()
    const all = callUps(g)
    expect(all.length).toBeGreaterThan(30)
    const per = new Map<string, number>()
    const club = new Map<string, number>()
    const allowed = new Set([...userLeague(g).teamIds, ...youthIdsOf(g.userTeamId)])
    for (const c of all) {
      const p = g.players[c.playerId]
      expect(allowed.has(p.teamId!)).toBe(true)
      expect(eligibleLevel(p)).toBe(c.level)
      expect(nationOf(p).id).toBe(c.nation)
      per.set(`${c.nation}:${c.level}`, (per.get(`${c.nation}:${c.level}`) ?? 0) + 1)
      club.set(`${p.teamId}:${c.level}`, (club.get(`${p.teamId}:${c.level}`) ?? 0) + 1)
    }
    for (const [key, n] of per) expect(n).toBeLessThanOrEqual(SQUAD_LIMIT[key.split(':')[1] as 'A'])
    for (const [key, n] of club) expect(n).toBeLessThanOrEqual(CLUB_LIMIT[key.split(':')[1] as 'A'])
    // die Stärksten werden zuerst berufen
    const star = all.find((c) => c.level === 'A' && c.nation === 'GER')!
    g.players[star.playerId].injuredMatches = 3
    expect(callUps(g).some((c) => c.playerId === star.playerId)).toBe(false)
  })

  it('in der Kreisliga wird kaum jemand nominiert', () => {
    const g = makeCareer(2, 8)
    expect(callUps(g).length).toBeLessThan(3)
  })

  it('Nationalspieler kommen mit Länderspielen, mehr Marktwert und müde zurück; die anderen erholen sich', () => {
    const g = topCareer()
    g.season.played = 3
    for (const p of squadOf(g, g.userTeamId)) p.fitness = 70
    const called = new Set(callUps(g).map((c) => c.playerId))
    const before = structuredClone(g)
    const rngState = g.rngState
    const reports = internationalBreak(g)
    expect(g.rngState).toBe(rngState)
    expect(reports).toHaveLength(called.size)
    for (const r of reports) {
      const p = g.players[r.playerId]
      expect(p.intl?.last).toEqual({ season: 1, level: r.level })
      expect(r.apps).toBeLessThanOrEqual(BREAK_GAMES)
      if (r.level === 'A') expect(p.intl!.caps).toBe(r.apps)
      else expect(p.intl!.youth).toBe(r.apps)
      expect(p.marketValue).toBeGreaterThanOrEqual(before.players[p.id].marketValue)
      if (r.apps > 0) expect(p.fitness ?? 100).toBeLessThan(100)
      if (r.injured > 0) expect(p.injuredMatches).toBeGreaterThan(0)
    }
    expect(reports.some((r) => r.apps > 0)).toBe(true)
    // Bundesliga: Wer nicht reist, ist nach zwei Wochen wieder frisch
    for (const p of squadOf(g, g.userTeamId)) if (!called.has(p.id)) expect(p.fitness).toBeUndefined()
    expect(g.news.at(-1)?.text).toMatch(/^Länderspielpause nach dem 3\. Spieltag: \d+ Spieler/)
    // gleicher Stand, gleiche Pause
    const again = structuredClone(before)
    internationalBreak(again)
    expect(again.players).toEqual(g.players)
  })

  it('erste Nominierung wird gemeldet, danach nicht mehr', () => {
    const g = topCareer()
    g.season.played = 3
    const first = internationalBreak(g)
    expect(first.filter((r) => r.level === 'A').every((r) => r.debut)).toBe(true)
    g.season.played = 8
    const second = internationalBreak(g)
    expect(second.some((r) => r.debut && g.players[r.playerId].intl!.calls! > 1)).toBe(false)
  })

  it('läuft im Saisonablauf: Pausen nach den richtigen Spieltagen', () => {
    const end = finishSeason(topCareer(5))
    const breaks = end.news.filter((n) => n.text.startsWith('Länderspielpause'))
    expect(breaks.map((n) => n.matchday)).toEqual([3, 8, 12, 26])
    expect(squadOf(end, end.userTeamId).some((p) => (p.intl?.caps ?? 0) > 0)).toBe(true)
  })
})

describe('Marktwert', () => {
  it('Länderspiele heben den Marktwert, höchstens um ein Viertel', () => {
    const p = makePlayer('ST', 82, 't', { age: 26, potential: 82 })
    const base = marketValue(82, 26, 82)
    expect(playerValue(p)).toBe(base)
    expect(playerValue({ ...p, intl: { caps: 10, goals: 2, youth: 0 } })).toBeGreaterThan(base)
    expect(intlBonus({ caps: 200, goals: 0, youth: 0 })).toBe(CAP_BONUS_MAX)
    expect(intlBonus({ caps: 0, goals: 0, youth: 5 })).toBeGreaterThan(0)
    expect(intlBonus(undefined)).toBe(0)
  })
})

describe('Turniere', () => {
  const at = (label: string) => ({ season: { label } }) as Pick<GameState, 'season'>
  it('WM und EM in geraden Jahren', () => {
    expect(summerTournament(at('2025/26'))).toBe('WM 2026')
    expect(summerTournament(at('2026/27'))).toBeNull()
    expect(summerTournament(at('2027/28'))).toBe('EM 2028')
    expect(summerTournament(at('2029/30'))).toBe('WM 2030')
  })

  it('Turnierfahrer sammeln Länderspiele und starten müde in die neue Saison', () => {
    const g = topCareer()
    g.season.label = '2025/26'
    const reports = playTournament(g)
    expect(reports.length).toBeGreaterThan(0)
    for (const r of reports) {
      const p = g.players[r.playerId]
      expect(r.level).toBe('A')
      expect(p.intl?.tournament).toBe(g.season.number)
      expect(qualified(nationOf(p), 'WM 2026')).toBe(true)
    }
    tournamentFatigue(g, g.season.number)
    for (const r of reports) expect(g.players[r.playerId].fitness).toBeLessThanOrEqual(TOURNAMENT_FITNESS)
    const none = topCareer()
    none.season.label = '2026/27'
    expect(playTournament(none)).toEqual([])
  })

  it('Kurztext und Speicherstand', () => {
    const g = topCareer()
    g.season.played = 3
    const [r] = internationalBreak(g).filter((x) => x.apps > 0)
    const p = g.players[r.playerId]
    expect(intlText(g, p)).toMatch(/zuletzt nominiert/)
    // Spieltag zurücksetzen, sonst passt er nicht zum Spielplan
    g.season.played = 0
    const { state } = parseSave(serializeSave(g, '2026-01-01T00:00:00.000Z'))
    expect(state.players[p.id].intl).toEqual(p.intl)
  })
})

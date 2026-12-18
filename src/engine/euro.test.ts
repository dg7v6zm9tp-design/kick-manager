import { beforeAll, describe, expect, it } from 'vitest'
import { EURO_CLUBS } from '../data/europe'
import { nextFixture } from './cup'
import {
  buildLeagueDays,
  createEuro,
  describeEuroResult,
  drawKnockout,
  ensureEuroPool,
  EURO_DATES,
  EURO_PRIZES,
  euroOf,
  euroPool,
  euroSchedule,
  euroTable,
  firstSeasonEntrants,
  germanEntrants,
  legText,
  POOL_EUROPA,
  quickEuro,
  type EuroEntrants,
} from './euro'
import { createMatch, runToEnd, toResult, totalScore } from './match'
import { startNewSeason } from './newseason'
import { createRng } from './rng'
import { migrate } from './save'
import { playMatchday, teamById } from './season'
import { leagueTable } from './table'
import { finishSeason, makeCareer, makeSide, makeSquad } from './testkit'
import type { CupTie, EuroComp, GameState } from '../types'

/** Heim- und Auswärtsspiele, Gegner je Topf */
function phaseStats(comp: EuroComp) {
  const home = new Map<string, number>()
  const games = new Map<string, number>()
  for (const m of comp.league.flat()) {
    home.set(m.homeId, (home.get(m.homeId) ?? 0) + 1)
    for (const id of [m.homeId, m.awayId]) games.set(id, (games.get(id) ?? 0) + 1)
  }
  return { home, games }
}

const sameCountry = (g: GameState, m: CupTie) => (teamById(g, m.homeId).country ?? 'GER') === (teamById(g, m.awayId).country ?? 'GER')

describe('Termine und Spielplan der Ligaphase', () => {
  it('verteilt 17 Termine über die Saison, Finale vor dem letzten Spieltag', () => {
    const at = euroSchedule(34)
    expect(at).toHaveLength(EURO_DATES.length)
    expect(at[0]).toBe(3)
    expect(at.at(-1)).toBe(33)
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThanOrEqual(at[i - 1])
    // Ligaphase-Spieltage 7 und 8 nach der Winterpause
    expect(at[6]).toBeGreaterThan(17)
    for (const a of euroSchedule(26)) expect(a).toBeLessThanOrEqual(25)
  })

  it('jeder spielt achtmal, viermal zu Hause, je zwei Gegner aus jedem Topf, jeden Spieltag genau einmal', () => {
    const pots = [0, 1, 2, 3].map((p) => Array.from({ length: 9 }, (_, i) => `p${p}-${i}`))
    const days = buildLeagueDays(pots, [
      [1, 2],
      [3, 5],
      [3, 4],
      [1, 7],
      [6, 8],
      [4, 0],
    ])!
    expect(days).toHaveLength(8)
    const seen = new Set<string>()
    const home = new Map<string, number>()
    const perPot = new Map<string, number[]>()
    for (const day of days) {
      expect(day).toHaveLength(18)
      expect(new Set(day.flat()).size).toBe(36)
      for (const [h, a] of day) {
        const key = [h, a].sort().join('|')
        expect(seen.has(key)).toBe(false)
        seen.add(key)
        home.set(h, (home.get(h) ?? 0) + 1)
        for (const [x, y] of [
          [h, a],
          [a, h],
        ]) {
          const counts = perPot.get(x) ?? [0, 0, 0, 0]
          counts[Number(y[1])]++
          perPot.set(x, counts)
        }
      }
    }
    for (const pot of pots) for (const id of pot) expect(home.get(id)).toBe(4)
    // je zwei Gegner aus jedem Topf (nur wenige Vereine bekommen über den Topfausgleich einen Gegner aus dem Nachbartopf)
    const exact = [...perPot.values()].filter((c) => c.every((n) => n === 2)).length
    expect(exact).toBeGreaterThanOrEqual(28)
    for (const c of perPot.values()) expect(c.reduce((s, n) => s + n, 0)).toBe(8)
  })

  it('erkennt doppelte Paarungen', () => {
    const pots = [0, 1, 2, 3].map((p) => Array.from({ length: 9 }, (_, i) => `p${p}-${i}`))
    // gleiche Verschiebung für beide Spieltage eines Topfpaars ergibt Rückspiele
    expect(
      buildLeagueDays(pots, [
        [0, 0],
        [1, 2],
        [3, 4],
        [5, 6],
        [7, 8],
        [1, 3],
      ]),
    ).toBeNull()
  })
})

describe('Teilnehmer', () => {
  let g: GameState
  beforeAll(() => {
    g = makeCareer(3, 10)
  })

  it('legt die europäischen Vereine außerhalb des Ligensystems an', () => {
    const pool = euroPool(g)
    expect(pool).toHaveLength(EURO_CLUBS.length)
    for (const t of pool) {
      expect(t.leagueId).toBe(POOL_EUROPA)
      expect(t.country).toBeTruthy()
    }
    const before = g.teams.length
    ensureEuroPool(g)
    expect(g.teams.length).toBe(before)
  })

  it('startet 2025/26 mit den echten Teilnehmern', () => {
    const de = firstSeasonEntrants(g)
    const names = (ids: string[]) => ids.map((id) => teamById(g, id).shortName)
    expect(names(de.meister)).toEqual(['Bayern', 'Leverkusen', 'Frankfurt', 'Dortmund'])
    expect(names(de.europa)).toEqual(['Freiburg', 'Stuttgart'])
    expect(names(de.konferenz)).toEqual(['Mainz'])
    expect(g.euro.map((c) => c.name)).toEqual(['Meisterpokal', 'Europapokal', 'Konferenzpokal'])
    const all = g.euro.flatMap((c) => c.teamIds)
    expect(new Set(all).size).toBe(108)
    for (const c of g.euro) expect(c.teamIds).toHaveLength(36)
    const comp = (name: string) => euroOf(g, g.teams.find((t) => t.name === name)!.id)?.kind
    expect(comp('Real Madrid')).toBe('meister')
    expect(comp('Aston Villa')).toBe('europa')
    expect(comp('Crystal Palace')).toBe('konferenz')
    expect(comp('AC Mailand')).toBeUndefined()
  })

  it('lost ohne Duelle von Vereinen desselben Landes aus', () => {
    for (const c of g.euro) {
      const { home, games } = phaseStats(c)
      for (const id of c.teamIds) {
        expect(games.get(id)).toBe(8)
        expect(home.get(id)).toBe(4)
      }
      expect(c.league.flat().filter((m) => sameCountry(g, m)).length).toBeLessThanOrEqual(1)
    }
  })

  it('vergibt die deutschen Startplätze nach Tabelle und DFB-Pokal', () => {
    const s = structuredClone(g)
    const bl = s.leagues.find((l) => l.level === 1)!
    for (const m of bl.matchdays.flat()) m.result = { homeGoals: 1, awayGoals: 1 }
    const order = leagueTable(s, bl).map((r) => r.teamId)
    const dfb = s.cups.find((c) => c.kind === 'dfb')!
    // Pokalsieger auf Platz 9: Europapokal mit Platz 5, Konferenzpokal für Platz 6
    dfb.winnerId = order[8]
    let e = germanEntrants(s)
    expect(e.meister).toEqual(order.slice(0, 4))
    expect(e.europa).toEqual([order[4], order[8]])
    expect(e.konferenz).toEqual([order[5]])
    // Pokalsieger schon im Meisterpokal: Platz 5 und 6 im Europapokal, Platz 7 im Konferenzpokal
    dfb.winnerId = order[1]
    e = germanEntrants(s)
    expect(e.europa).toEqual([order[4], order[5]])
    expect(e.konferenz).toEqual([order[6]])
  })

  it('setzt Titelverteidiger in den richtigen Wettbewerb und füllt auf 36 auf', () => {
    const s = structuredClone(g)
    s.season.number = 2
    const [mp, ep, kp] = s.euro
    mp.winnerId = mp.teamIds[10]
    ep.winnerId = ep.teamIds[12]
    kp.winnerId = kp.teamIds[20]
    const german: EuroEntrants = firstSeasonEntrants(s)
    createEuro(s, german, createRng(5))
    expect(s.euroWinners).toEqual({ meister: mp.winnerId, europa: ep.winnerId, konferenz: kp.winnerId })
    const [mp2, ep2] = s.euro
    expect(mp2.teamIds).toContain(mp.winnerId)
    expect(mp2.teamIds).toContain(ep.winnerId)
    expect(ep2.teamIds).toContain(kp.winnerId)
    for (const c of s.euro) expect(c.teamIds).toHaveLength(36)
    expect(new Set(s.euro.flatMap((c) => c.teamIds)).size).toBe(108)
  })
})

describe('Spiele', () => {
  it('rechnet im Rückspiel das Hinspiel mit ein', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const ms = runToEnd(createMatch(makeSide('h', makeSquad('h', 60)), makeSide('a', makeSquad('a', 60)), seed, { knockout: true, aggregate: [0, 4] }))
      const res = toResult(ms)
      const [h, a] = totalScore(ms)
      if (!ms.shootout) {
        expect(h).not.toBe(a)
        expect(res.winnerId).toBe(h > a ? 'h' : 'a')
      }
      // Verlängerung nur, wenn es nach 90 Minuten insgesamt unentschieden stand
      if (ms.extraTime) {
        const at90 = ms.events.filter((e) => e.type === 'goal' && e.minute <= 90)
        const home90 = at90.filter((e) => e.side === 'home').length
        const away90 = at90.filter((e) => e.side === 'away').length
        expect(home90).toBe(away90 + 4)
      }
    }
  })

  it('Schnellsimulation entscheidet nach Gesamtstand, Verlängerung und Elfmeterschießen', () => {
    const g = makeCareer(4, 10)
    const comp = g.euro[0]
    const m: CupTie = { id: 'x', homeId: comp.teamIds[0], awayId: comp.teamIds[1] }
    const rng = createRng(9)
    let extra = 0
    for (let i = 0; i < 300; i++) {
      const agg: [number, number] = [rng.int(0, 2), rng.int(0, 2)]
      const r = quickEuro(g, m, true, agg, rng)
      const h = r.homeGoals + agg[0]
      const a = r.awayGoals + agg[1]
      if (r.penalties) {
        expect(h).toBe(a)
        expect(r.winnerId).toBe(r.penalties[0] > r.penalties[1] ? m.homeId : m.awayId)
      } else expect(r.winnerId).toBe(h > a ? m.homeId : m.awayId)
      if (r.extraTime) extra++
    }
    expect(extra).toBeGreaterThan(10)
    // Ligaphase: kein Sieger, Unentschieden erlaubt
    expect(quickEuro(g, m, false, undefined, rng).winnerId).toBeUndefined()
  })

  it('beschreibt Ergebnisse und Abschneiden', () => {
    expect(legText({ homeGoals: 2, awayGoals: 1 }, [0, 1])).toBe('2:1 (Gesamt 2:2)')
    expect(legText({ homeGoals: 1, awayGoals: 1, extraTime: true, penalties: [4, 3] }, [1, 1])).toBe('1:1 n. V. (Gesamt 2:2), 4:3 i. E.')
    expect(describeEuroResult('Meisterpokal: Sieger')).toBe('Meisterpokal gewonnen!')
    expect(describeEuroResult('Europapokal: Viertelfinale')).toBe('Europapokal: Aus im Viertelfinale')
    expect(describeEuroResult('Konferenzpokal: Play-offs')).toBe('Konferenzpokal: Aus in den Play-offs')
    expect(describeEuroResult('Meisterpokal: Ligaphase (Platz 30)')).toBe('Meisterpokal: Aus in der Ligaphase (Platz 30)')
    expect(describeEuroResult('Meisterpokal: Finale')).toBe('Meisterpokal: im Finale unterlegen')
  })
})

describe('Saison mit Europapokal', () => {
  let start: GameState
  let end: GameState
  beforeAll(() => {
    // stärkster Bundesligist: spielt im Meisterpokal
    start = makeCareer(2, 1, 0)
    end = finishSeason(start)
  })

  it('das erste Europapokalspiel steht nach dem 3. Spieltag an', () => {
    let g = start
    while (g.season.played < 3) g = playMatchday(g)
    const next = nextFixture(g)!
    // fällige Pokalspiele kommen zuerst, danach der Europapokal
    let s = g
    let guard = 0
    while (nextFixture(s)?.kind === 'pokal' && guard++ < 5) s = playMatchday(s)
    expect(next.kind === 'pokal' || next.kind === 'europa').toBe(true)
    const fx = nextFixture(s)!
    expect(fx.kind).toBe('europa')
    if (fx.kind !== 'europa') return
    expect(fx.comp.kind).toBe('meister')
    expect(fx.index).toBe(0)
    const before = s.stats.euroMatches
    const after = playMatchday(s)
    expect(after.stats.euroMatches).toBe(before + 1)
    expect(after.season.played).toBe(3)
    expect(after.news.some((n) => n.text.startsWith('Meisterpokal, Ligaphase, 1. Spieltag'))).toBe(true)
  })

  it('spielt alle drei Wettbewerbe bis zum Finale', () => {
    for (const c of end.euro) {
      expect(c.current).toBe(EURO_DATES.length)
      expect(c.ko.map((r) => r.length)).toEqual([8, 8, 4, 2, 1])
      expect(c.winnerId).toBeTruthy()
      for (const m of c.league.flat()) expect(m.result).toBeTruthy()
      const table = euroTable(end, c).map((r) => r.teamId)
      // Play-offs: Plätze 9–24, Achtelfinale: Plätze 1–8 und die Play-off-Sieger
      const po = new Set(c.ko[0].flatMap((t) => [t.seedId, t.otherId]))
      expect([...po].sort()).toEqual(table.slice(8, 24).sort())
      const af = new Set(c.ko[1].flatMap((t) => [t.seedId, t.otherId]))
      for (const id of table.slice(0, 8)) expect(af.has(id)).toBe(true)
      for (const t of c.ko[0]) expect(af.has(t.winnerId!)).toBe(true)
      // Rückspiel beim besser platzierten Verein, Finale auf neutralem Platz
      for (const t of c.ko[1]) {
        expect(t.legs[1].homeId).toBe(t.seedId)
        expect(table.indexOf(t.seedId)).toBeLessThan(table.indexOf(t.otherId))
      }
      expect(c.ko[4][0].legs).toHaveLength(1)
      expect(c.ko[4][0].legs[0].neutral).toBe(true)
      expect(c.winnerId).toBe(c.ko[4][0].winnerId)
    }
  })

  it('bucht Prämien und zählt die Spiele des eigenen Vereins', () => {
    const own = end.ledger.filter((e) => e.kind === 'europa' && e.season === 1)
    expect(own.some((e) => e.text === 'Meisterpokal: Startprämie' && e.amount === EURO_PRIZES.meister.start)).toBe(true)
    expect(end.stats.euroMatches).toBeGreaterThanOrEqual(8)
    expect(end.history.at(-1)!.euro).toMatch(/^Meisterpokal: /)
    expect(end.achievements['europareise']).toBeTruthy()
  })

  it('neue Saison: Titelverteidiger und deutsche Starter aus der Abschlusstabelle', () => {
    const next = startNewSeason(end)
    expect(next.euroWinners.meister).toBe(end.euro[0].winnerId)
    expect(next.euro).toHaveLength(3)
    for (const c of next.euro) {
      expect(c.teamIds).toHaveLength(36)
      expect(c.current).toBe(0)
      expect(c.ko).toEqual([])
    }
    const bl = end.leagues.find((l) => l.level === 1)!
    const top4 = leagueTable(end, bl)
      .slice(0, 4)
      .map((r) => r.teamId)
    for (const id of top4) expect(next.euro[0].teamIds).toContain(id)
  })
})

describe('Alte Spielstände', () => {
  it('bekommen die Wettbewerbe ab der nächsten Saison', () => {
    const g = makeCareer(6, 10)
    const old = structuredClone(g) as unknown as Record<string, unknown>
    old.teams = (old.teams as GameState['teams']).filter((t) => !t.country)
    delete old.euro
    delete old.euroWinners
    const migrated = migrate(old, 2)
    expect(migrated.euro).toEqual([])
    const next = startNewSeason(finishSeason(migrated))
    expect(euroPool(next)).toHaveLength(EURO_CLUBS.length)
    expect(next.euro).toHaveLength(3)
  })

  it('K.-o.-Auslosung ohne fertige Ligaphase bleibt deterministisch', () => {
    const g = makeCareer(6, 10)
    const comp = structuredClone(g.euro[1])
    const a = drawKnockout(g, comp, 0, createRng(1))
    const b = drawKnockout(g, comp, 0, createRng(1))
    expect(a).toEqual(b)
    expect(a).toHaveLength(8)
  })
})

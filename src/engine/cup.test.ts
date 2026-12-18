import { describe, expect, it } from 'vitest'
import {
  createCupMatch,
  cupEligible,
  cupEntrants,
  cupLevel,
  cupOf,
  cupPrize,
  cupSchedule,
  describeCupResult,
  drawRound,
  dueCupTie,
  guestSquad,
  nextFixture,
  quickTie,
  roundNames,
} from './cup'
import { runToEnd } from './match'
import { startNewSeason } from './newseason'
import { createRng } from './rng'
import { playMatchday, teamById, userLeague } from './season'
import { finishSeason, makeCareer } from './testkit'
import { teamRating } from './world'
import type { Cup, GameState } from './../types'

const isPow2 = (n: number) => n > 0 && (n & (n - 1)) === 0

function allEntrants(g: GameState) {
  return g.cups.flatMap((c) => c.rounds[0].ties.flatMap((t) => [t.homeId, t.awayId]))
}

describe('Rundennamen und Termine', () => {
  it('benennt die Runden vom Finale her', () => {
    expect(roundNames(6)).toEqual(['1. Runde', '2. Runde', 'Achtelfinale', 'Viertelfinale', 'Halbfinale', 'Finale'])
    expect(roundNames(5)).toEqual(['1. Runde', 'Achtelfinale', 'Viertelfinale', 'Halbfinale', 'Finale'])
  })

  it('verteilt die Runden über die Saison, Finale vor dem letzten Spieltag', () => {
    const at = cupSchedule(34, 6)
    expect(at[0]).toBe(0)
    expect(at[5]).toBe(33)
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1])
    expect(cupSchedule(26, 6)).toEqual([0, 5, 10, 15, 20, 25])
  })

  it('Prämien steigen von Runde zu Runde', () => {
    expect(cupPrize('dfb', 0, 6)).toBe(210_000)
    expect(cupPrize('dfb', 1, 6)).toBeGreaterThan(cupPrize('dfb', 0, 6))
    // kürzerer Pokal nimmt die letzten Stufen
    expect(cupPrize('toto', 0, 5)).toBe(2_000)
  })

  it('beschreibt das Abschneiden lesbar', () => {
    expect(describeCupResult('DFB-Pokal: Sieger')).toBe('DFB-Pokal gewonnen!')
    expect(describeCupResult('Toto-Pokal: Achtelfinale')).toBe('Toto-Pokal: Aus im Achtelfinale')
    expect(describeCupResult('Bezirkspokal Oberbayern: 2. Runde')).toBe('Bezirkspokal Oberbayern: Aus in der 2. Runde')
  })
})

describe('Teilnehmer', () => {
  it('jeder Verein spielt höchstens einen Pokal, Größen sind Zweierpotenzen', () => {
    const g = makeCareer(1, 8)
    const e = cupEntrants(g)
    for (const list of Object.values(e)) expect(isPow2(list.length)).toBe(true)
    expect(e.dfb).toHaveLength(64)
    expect(e.toto).toHaveLength(32)
    const all = [...e.dfb, ...e.toto, ...e.bezirk]
    expect(new Set(all).size).toBe(all.length)
    for (const id of all) {
      const t = teamById(g, id)
      expect(t.reserve).toBe(false)
    }
  })

  it('DFB-Pokal mit allen Erst- und Zweitligisten', () => {
    const g = makeCareer(1, 8)
    const e = cupEntrants(g)
    for (const l of g.leagues.filter((l) => l.level <= 2)) for (const id of l.teamIds) expect(e.dfb).toContain(id)
  })

  it('der eigene Verein spielt je nach Klasse DFB-, Toto- oder Bezirkspokal', () => {
    expect(cupOf(makeCareer(1, 1), makeCareer(1, 1).userTeamId)?.kind).toBe('dfb')
    // der stärkste Regionalligist des Verbands bekommt den DFB-Pokal-Platz, ein schwächerer spielt Landespokal
    const top4 = makeCareer(1, 4)
    const best = top4.teams
      .filter((t) => cupLevel(top4, t) === 4 && t.verband === 'by' && cupEligible(t))
      .sort((a, b) => teamRating(top4, b.id) - teamRating(top4, a.id))[0]
    expect(cupEntrants(top4).dfb).toContain(best.id)
    if (!teamById(top4, top4.userTeamId).reserve) expect(cupOf(top4, top4.userTeamId)?.kind).toBe(best.id === top4.userTeamId ? 'dfb' : 'toto')
    const l4 = makeCareer(1, 4, 12)
    const own4 = cupOf(l4, l4.userTeamId)
    // zweite Mannschaften sind nicht startberechtigt
    if (teamById(l4, l4.userTeamId).reserve) expect(own4).toBeUndefined()
    else expect(own4?.kind).toBe('toto')
    const l10 = makeCareer(1, 10)
    expect(cupOf(l10, l10.userTeamId)?.kind).toBe('bezirk')
  })

  it('der Bezirkspokal-Sieger spielt im nächsten Jahr Toto-Pokal, der Toto-Sieger DFB-Pokal', () => {
    const g = makeCareer(2, 9)
    const bezirk = g.cups.find((c) => c.kind === 'bezirk')!.rounds[0].ties[3].homeId
    const toto = g.cups.find((c) => c.kind === 'toto')!.rounds[0].ties[5].awayId
    g.cupWinners = { bezirk, toto }
    const e = cupEntrants(g)
    expect(e.toto).toContain(bezirk)
    expect(e.dfb).toContain(toto)
  })
})

describe('Auslosung', () => {
  it('DFB-Pokal 1. Runde: Profis gegen Amateure, Amateure mit Heimrecht', () => {
    const g = makeCareer(3, 8)
    const dfb = g.cups.find((c) => c.kind === 'dfb')!
    const ties = dfb.rounds[0].ties
    expect(ties).toHaveLength(32)
    for (const t of ties) {
      const hl = cupLevel(g, teamById(g, t.homeId))
      const al = cupLevel(g, teamById(g, t.awayId))
      expect(hl).toBeGreaterThanOrEqual(al)
    }
    // kein Bundesliga-Duell in Runde 1
    const l1 = new Set(g.leagues.find((l) => l.level === 1)!.teamIds)
    expect(ties.some((t) => l1.has(t.homeId) && l1.has(t.awayId))).toBe(false)
  })

  it('das DFB-Pokal-Finale findet auf neutralem Platz statt', () => {
    const g = makeCareer(3, 8)
    const dfb: Cup = structuredClone(g.cups.find((c) => c.kind === 'dfb')!)
    const ids = [dfb.rounds[0].ties[0].homeId, dfb.rounds[0].ties[0].awayId]
    const final = drawRound(g, dfb, dfb.rounds.length - 1, ids, createRng(1))
    expect(final).toHaveLength(1)
    expect(final[0].neutral).toBe(true)
  })

  it('Schnellsimulation liefert immer einen Sieger', () => {
    const g = makeCareer(3, 8)
    const rng = createRng(9)
    const tie = g.cups[0].rounds[0].ties[0]
    for (let i = 0; i < 200; i++) {
      const r = quickTie(g, tie, rng)
      expect([tie.homeId, tie.awayId]).toContain(r.winnerId)
      if (r.penalties) {
        expect(r.extraTime).toBe(true)
        expect(r.homeGoals).toBe(r.awayGoals)
        expect(r.penalties[0]).not.toBe(r.penalties[1])
      } else if (r.extraTime) expect(r.homeGoals).not.toBe(r.awayGoals)
    }
  })
})

describe('Pokal im Saisonablauf', () => {
  it('die 1. Runde wird vor dem 1. Spieltag als eigener Schritt gespielt', () => {
    const g = makeCareer(4, 10)
    const due = dueCupTie(g)
    expect(due).toBeDefined()
    expect(nextFixture(g)?.kind).toBe('pokal')
    const balance = teamById(g, g.userTeamId).balance
    const next = playMatchday(g)
    expect(userLeague(next).played).toBe(0)
    const tie = next.cups.find((c) => c.kind === due!.cup.kind)!.rounds[0].ties.find((t) => t.id === due!.tie.id)!
    expect(tie.result?.winnerId).toBeDefined()
    expect(tie.result?.events?.length).toBeGreaterThan(0)
    expect(next.ledger.some((e) => e.kind === 'pokal')).toBe(true)
    expect(teamById(next, next.userTeamId).balance).toBeGreaterThan(balance)
    // alle anderen Paarungen der Runde sind auch gespielt, die nächste Runde ist ausgelost
    for (const c of next.cups) {
      expect(c.current).toBe(1)
      expect(c.rounds[0].ties.every((t) => t.result)).toBe(true)
      expect(c.rounds[1].ties.length).toBe(c.rounds[0].ties.length / 2)
    }
    // danach folgt der Liga-Spieltag
    expect(nextFixture(next)?.kind).toBe('liga')
    expect(userLeague(playMatchday(next)).played).toBe(1)
  })

  it('ein live gespieltes Pokalspiel wird übernommen', () => {
    const g = makeCareer(5, 1)
    const due = dueCupTie(g)!
    const { match, guests } = createCupMatch(g, due.tie)
    // der Gegner hat keinen ausgespielten Kader: Leihkader
    expect(Object.keys(guests).length).toBeGreaterThan(0)
    const done = runToEnd(structuredClone(match))
    const next = playMatchday(g, { [due.tie.id]: done })
    const tie = next.cups.flatMap((c) => c.rounds[0].ties).find((t) => t.id === due.tie.id)!
    expect([tie.result!.homeGoals, tie.result!.awayGoals]).toEqual(done.score)
  })

  it('Leihkader sind je Paarung gleich', () => {
    const g = makeCareer(5, 1)
    const due = dueCupTie(g)!
    const opp = due.tie.homeId === g.userTeamId ? due.tie.awayId : due.tie.homeId
    expect(guestSquad(g, due.tie, opp).map((p) => p.id)).toEqual(guestSquad(g, due.tie, opp).map((p) => p.id))
  })

  it('am Saisonende sind alle Pokale entschieden, Sieger zählen für die nächste Saison', { timeout: 30000 }, () => {
    const g = finishSeason(makeCareer(6, 10))
    for (const c of g.cups) {
      expect(c.current).toBe(c.rounds.length)
      expect(c.winnerId).toBeDefined()
    }
    const summary = g.history[g.history.length - 1]
    expect(summary.cup).toMatch(/^Bezirkspokal Oberbayern: /)
    const winners = Object.fromEntries(g.cups.map((c) => [c.kind, c.winnerId]))
    const next = startNewSeason(g)
    expect(next.cupWinners).toEqual(winners)
    expect(next.cups.every((c) => c.current === 0 && c.rounds[0].ties.length > 0)).toBe(true)
    if (teamById(next, winners.toto!).reserve === false) expect(allEntrants(next)).toContain(winners.toto)
  })
})

describe('Pokale der Landesverbände', () => {
  it('Westfalen: Westfalenpokal und Kreispokal mit Vereinen des Verbands', () => {
    const g = makeCareer(3, 8, 0, 'muensterland')
    const names = g.cups.map((c) => c.name)
    expect(names).toContain('DFB-Pokal')
    expect(names).toContain('Westfalenpokal')
    expect(names).toContain('Kreispokal Münster')
    const e = cupEntrants(g)
    for (const id of e.toto) expect(teamById(g, id).verband).toBe('wf')
    expect(e.toto.length).toBeGreaterThanOrEqual(16)
  })

  it('kleine Verbände füllen den Landespokal mit der 6. Klasse auf', () => {
    const g = makeCareer(4, 9, 0, 'saarland')
    expect(g.cups.map((c) => c.name)).toContain('Saarlandpokal')
    const e = cupEntrants(g)
    expect(e.toto.length).toBeGreaterThanOrEqual(16)
    for (const id of e.toto) expect(teamById(g, id).verband).toBe('sl')
  })

  it('Bayern behält Toto-Pokal und Bezirkspokal', () => {
    const g = makeCareer(5, 9, 0, 'schwaben')
    expect(g.cups.map((c) => c.name)).toEqual(['DFB-Pokal', 'Toto-Pokal', 'Bezirkspokal Schwaben'])
  })
})

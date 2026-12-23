import { beforeAll, describe, expect, it } from 'vitest'
import type { GameState, LedgerKind } from '../types'
import { etatOf, financePlan } from './etat'
import { payroll } from './finance'
import { startNewSeason } from './newseason'
import { computeTransition } from './promotion'
import { leagueById, squadOf, teamById, userLeague } from './query'
import { createRng } from './rng'
import { finishSeason, makeCareer, makePlayer } from './testkit'
import { contractAsk, contractDemand, extensionBlocker, offerContract, preferredYears, salaryFloor, VETERAN_CUT } from './transfers'
import { roundMoney, salaryFor } from './value'
import {
  describeRaises,
  economyAfterPromotion,
  economyAfterSeason,
  economyCap,
  nextSeasonEconomy,
  nextSeasonPayroll,
  nextSeasonView,
  PROMOTION_RAISE,
  RELEGATION_KEEP,
  seasonSurplus,
  START_HEADROOM,
  successRaises,
} from './wages'
import { wagePlan } from './wageplan'
import { budgetFor, levelDef } from './world'

const entry = (season: number, kind: LedgerKind, amount: number) => ({ season, matchday: 1, kind, amount, text: '' })

describe('Erfolgsboni', () => {
  const base = { objectiveMet: true, place: 5, cup: undefined, euro: undefined }

  it('Saisonziel erreicht +10 %, verfehlt −2 %, nach dem Aufstieg zählt es nicht extra', () => {
    expect(successRaises(base)).toEqual([{ label: 'Saisonziel erreicht', share: 0.1 }])
    expect(successRaises({ ...base, objectiveMet: false })).toEqual([{ label: 'Saisonziel verfehlt', share: -0.02 }])
    expect(successRaises(base, true)).toEqual([])
  })

  it('Meisterschaft, Pokalsieg und Europapokal', () => {
    const shares = (s: Parameters<typeof successRaises>[0]) => Object.fromEntries(successRaises(s, true).map((r) => [r.label, r.share]))
    expect(shares({ ...base, place: 1 })).toEqual({ Meisterschaft: 0.05 })
    expect(shares({ ...base, cup: 'DFB-Pokal: Sieger' })).toEqual({ Pokalsieg: 0.05 })
    expect(shares({ ...base, cup: 'DFB-Pokal: Finale' })).toEqual({})
    expect(shares({ ...base, euro: 'Meisterpokal: Sieger' })).toEqual({ Europapokalsieg: 0.1 })
    expect(shares({ ...base, euro: 'Meisterpokal: Viertelfinale' })).toEqual({ 'Europapokal: K.-o.-Runde': 0.05 })
    expect(shares({ ...base, euro: 'Europapokal: Ligaphase (Platz 27)' })).toEqual({ Europapokal: 0.03 })
  })
})

describe('Überschuss', () => {
  const state = (entries: ReturnType<typeof entry>[]) => ({ season: { number: 2 } as GameState['season'], ledger: entries })

  it('zählt alle Buchungen der Saison außer alten Umschichtungen', () => {
    const s = state([entry(2, 'tv', 500_000), entry(2, 'gehalt', -300_000), entry(2, 'umbuchung', -100_000), entry(1, 'tv', 900_000)])
    expect(seasonSurplus(s)).toBe(200_000)
    expect(seasonSurplus(s, 1)).toBe(900_000)
  })
})

describe('Wirtschaftskraft', () => {
  const met = [{ label: 'Saisonziel erreicht', share: 0.1 }]

  it('wächst mit Erfolg – unabhängig von Gehältern und Gewinn', () => {
    // 3. Liga: Die Obergrenze liegt weit darüber
    const step = economyAfterSeason(1_000_000, met, 3)
    expect(step.economy).toBe(1_100_000)
    expect(describeRaises(step.parts, (n) => String(n))).toBe('Saisonziel erreicht +100000')
    const missed = economyAfterSeason(1_000_000, [{ label: 'Saisonziel verfehlt', share: -0.02 }], 3)
    expect(missed.economy).toBe(980_000)
    expect(missed.parts).toEqual([{ label: 'Saisonziel verfehlt', amount: -20_000 }])
    expect(describeRaises(missed.parts, (n) => String(n))).toBe('Saisonziel verfehlt −20000')
  })

  it('höchstens bis zur Spitze der Klasse; wer darüber liegt, wächst nicht weiter', () => {
    const cap = economyCap(8)
    expect(cap).toBe(budgetFor(levelDef(8).strength[1] + 4))
    const capped = economyAfterSeason(cap * 0.95, met, 8)
    expect(capped.economy).toBe(roundMoney(cap))
    expect(capped.parts.at(-1)?.label).toBe('gedeckelt (Spitze der Klasse erreicht)')
    expect(economyAfterSeason(cap * 2, met, 8).economy).toBe(roundMoney(cap * 2))
    // verfehltes Ziel senkt sie trotzdem
    expect(economyAfterSeason(cap * 2, [{ label: 'Saisonziel verfehlt', share: -0.02 }], 8).economy).toBe(roundMoney(cap * 2 * 0.98))
    // höhere Klassen erlauben mehr
    expect(economyCap(1)).toBeGreaterThan(economyCap(3))
  })

  it('Aufstieg: Sprung plus Boni', () => {
    const step = economyAfterPromotion(1_000_000, 1_250_000, [{ label: 'Meisterschaft', share: 0.05 }])
    expect(step.economy).toBe(1_300_000)
    expect(step.parts.map((p) => p.label)).toEqual(['Aufstieg', 'Meisterschaft'])
  })

  it('neue Saison: Klassenerhalt, Aufstieg und Abstieg', () => {
    const summary = { objectiveMet: true, place: 1, cup: 'DFB-Pokal: Sieger', euro: undefined }
    expect(nextSeasonEconomy({ before: 1_000_000, move: null, summary, level: 5 })).toEqual(economyAfterSeason(1_000_000, successRaises(summary), 5))
    const [low] = levelDef(4).strength
    const up = nextSeasonEconomy({ before: 1_000_000, move: 'auf', summary, level: 4 })
    expect(up).toEqual(economyAfterPromotion(1_000_000, Math.max(1_000_000 * (1 + PROMOTION_RAISE), budgetFor(low + 2)), successRaises(summary, true)))
    expect(up.parts.some((p) => p.label.startsWith('Saisonziel'))).toBe(false)
    const [, high] = levelDef(6).strength
    const down = nextSeasonEconomy({ before: 10_000_000, move: 'ab', summary, level: 6 })
    expect(down).toEqual({ economy: roundMoney(Math.max(budgetFor(high), 10_000_000 * RELEGATION_KEEP)), parts: [] })
  })
})

describe('Spielraum', () => {
  it('zum Karrierestart 25 % über den Gehältern, die anderen Vereine wie bisher', () => {
    const g = makeCareer(5, 6, 3)
    const own = teamById(g, g.userTeamId)
    expect(own.economy).toBe(roundMoney(payroll(g, own.id) * START_HEADROOM))
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    const t = teamById(g, other)
    expect(t.economy / payroll(g, other)).toBeCloseTo(1.12, 1)
  })
})

describe('Wirtschaftskraft zur neuen Saison', () => {
  let end: GameState
  beforeAll(() => {
    end = finishSeason(makeCareer(31))
  }, 60_000)

  it('Klassenerhalt mit erreichtem Ziel: +10 % (bis zur Spitze der Klasse), mit Meldungen zu Wirtschaftskraft und Kaderetat', () => {
    const g = structuredClone(end)
    g.transition = { ...g.transition!, userMove: null }
    delete g.transition.moves[g.userTeamId]
    Object.assign(g.history.at(-1)!, { objectiveMet: true, place: 4, cup: undefined, euro: undefined })
    const before = teamById(g, g.userTeamId).economy
    const level = userLeague(g).level
    const next = startNewSeason(g)
    expect(teamById(next, next.userTeamId).economy).toBe(roundMoney(Math.min(before + roundMoney(before * 0.1), Math.max(before, economyCap(level)))))
    expect(next.news.find((n) => n.text.startsWith('Wirtschaftskraft für die neue Saison'))?.text).toMatch(/Saisonziel erreicht \+/)
    const e = etatOf(next)
    expect(next.news.find((n) => n.text.startsWith('Kaderetat'))?.text).toContain(`davon`)
    expect(e.wageFrame).toBe(roundMoney(e.etat * next.wageShare))
  })

  it('Aufstieg: mindestens 25 % mehr, Meisterschaft obendrauf', () => {
    const g = structuredClone(end)
    for (const m of userLeague(g).matchdays.flat()) {
      if (m.homeId !== g.userTeamId && m.awayId !== g.userTeamId) continue
      const home = m.homeId === g.userTeamId
      m.result = { homeGoals: home ? 3 : 0, awayGoals: home ? 0 : 3 }
    }
    g.transition = computeTransition(g, createRng(1))
    expect(g.transition.userMove).toBe('auf')
    Object.assign(g.history.at(-1)!, { place: 1, cup: undefined, euro: undefined })
    const before = teamById(g, g.userTeamId).economy
    const level = leagueById(g, g.transition.moves[g.userTeamId])!.level
    const next = startNewSeason(g)
    const after = teamById(next, next.userTeamId).economy
    // Sprung auf mindestens +25 % (bzw. das Niveau der neuen Klasse), dazu 5 % für die Meisterschaft – gerundet
    const jump = Math.max(before * 1.25, budgetFor(levelDef(level).strength[0] + 2))
    expect(after).toBe(roundMoney(before + roundMoney(jump - before) + roundMoney(before * 0.05)))
    expect(after).toBeGreaterThanOrEqual(roundMoney(before * 1.25))
    const msg = next.news.find((n) => n.text.startsWith('Wirtschaftskraft für die neue Saison'))
    expect(msg?.text).toMatch(/Aufstieg \+.*Meisterschaft \+/)
  })

  describe('Verlängern nach dem letzten Spieltag', () => {
    /** Saisonende ohne Auf- und Abstieg, Ziel erreicht; alle Verträge laufen noch zwei Saisons, Alter ≤ 30 */
    function stayEnd(): GameState {
      const g = structuredClone(end)
      g.transition = { ...g.transition!, userMove: null }
      delete g.transition.moves[g.userTeamId]
      Object.assign(g.history.at(-1)!, { objectiveMet: true, place: 4, cup: undefined, euro: undefined })
      delete g.debt
      g.contractTalks = []
      // Vorabverträge aus der Rückrunde spielen hier keine Rolle
      g.preContracts = []
      g.preInterest = []
      for (const p of squadOf(g, g.userTeamId)) Object.assign(p, { contractYears: 2, wantsOut: false, age: Math.min(p.age, 30) })
      return g
    }

    it('während der Saison gibt es keine Vorschau', () => {
      const g = makeCareer(9, 6, 2)
      expect(nextSeasonView(g)).toBeNull()
    })

    it('nach einem Vereinswechsel oder Rauswurf auch nicht', () => {
      const g = stayEnd()
      expect(nextSeasonView(g)).not.toBeNull()
      expect(nextSeasonView({ ...g, gameOver: true })).toBeNull()
      const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
      expect(nextSeasonView({ ...g, userTeamId: other })).toBeNull()
    })

    it('zählt nur, wer bleibt: ohne Auslaufende und Leihspieler, mit Rückkehrern von der Leihe', () => {
      const g = stayEnd()
      const [leaving, borrowed, lent] = [...squadOf(g, g.userTeamId)].sort((a, b) => b.salary - a.salary)
      const before = payroll(g, g.userTeamId)
      leaving.contractYears = 0
      borrowed.loan = { fromId: 'anderer', fee: 0, season: 1, matchday: 0 }
      const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
      lent.teamId = other
      lent.loan = { fromId: g.userTeamId, fee: 0, season: 1, matchday: 0 }
      const view = nextSeasonView(g)!
      expect(view.payroll).toBe(before - leaving.salary - borrowed.salary)
      expect(nextSeasonPayroll(g, lent.id)).toBe(view.payroll - lent.salary)
      expect(view.move).toBeNull()
      expect(view.level).toBe(userLeague(g).level)
      // Der Finanzplan rechnet die nächste Saison mit genau diesen Gehältern
      expect(financePlan(g).nextWages).toBe(view.payroll)
    })

    it('die Vorschau trifft die Wirtschaftskraft der neuen Saison genau', () => {
      const g = stayEnd()
      const view = nextSeasonView(g)!
      const summary = g.history.at(-1)!
      expect(view).toMatchObject(nextSeasonEconomy({ before: view.before, move: null, summary, level: view.level }))
      const next = startNewSeason(g)
      expect(teamById(next, next.userTeamId).economy).toBe(view.economy)
    })

    it('Gehaltsrahmen voll: Verlängern geht trotzdem, solange der Finanzplan im Plus bleibt', () => {
      const g = stayEnd()
      const team = teamById(g, g.userTeamId)
      const [leaving, ...rest] = [...squadOf(g, g.userTeamId)].sort((a, b) => b.salary - a.salary)
      const keep = rest[0]
      leaving.contractYears = 0
      keep.contractYears = 0
      keep.salary = roundMoney(keep.salary / 3) // will deutlich mehr verdienen
      const years = preferredYears(keep)
      const ask = contractAsk(g, keep, years)
      team.balance = 10 * ask // genug Geld für den Finanzplan
      expect(financePlan(g).end).toBeGreaterThan(ask)
      expect(extensionBlocker(g, keep, years, ask)).toBeNull()
      const res = offerContract(g, keep.id, ask, years)
      expect(res.outcome).toBe('angenommen')
      const next = startNewSeason(res.state)
      expect(next.players[keep.id]?.teamId).toBe(next.userTeamId)
      expect(next.players[leaving.id]?.teamId ?? null).not.toBe(next.userTeamId)
    })

    it('ohne Geld sperrt der Finanzplan die Verlängerung', () => {
      const g = stayEnd()
      const team = teamById(g, g.userTeamId)
      const keep = [...squadOf(g, team.id)].sort((a, b) => a.salary - b.salary)[0]
      keep.contractYears = 0
      // Gehälter weit über den Einnahmen, kein Geld auf dem Konto
      for (const p of squadOf(g, team.id)) p.salary *= 5
      team.balance = 0
      expect(financePlan(g).end).toBeLessThan(0)
      expect(extensionBlocker(g, keep, preferredYears(keep))).toMatch(/Finanzplan/)
    })
  })
})

describe('Ältere Spieler', () => {
  it('ab 30 verlängern sie für bis zu 20 % weniger, wenn ihr Marktgehalt gesunken ist', () => {
    const old = makePlayer('ZM', 60, 'alt', { age: 32, salary: 2_000_000, contractYears: 0 })
    expect(salaryFor(old.strength, old.age)).toBeLessThan(old.salary * 0.5)
    expect(salaryFloor(old)).toBe(old.salary * (1 - VETERAN_CUT))
    const demand = contractDemand(old, preferredYears(old))
    expect(demand).toBeLessThan(old.salary)
    expect(demand).toBeGreaterThanOrEqual(old.salary * (1 - VETERAN_CUT) - 5_000)
    // Jüngere nie unter dem bisherigen Gehalt
    const young = { ...old, age: 27 }
    expect(contractDemand(young, preferredYears(young))).toBeGreaterThanOrEqual(young.salary)
    // Wer noch gut ist, fordert weiter sein Marktgehalt
    const star = makePlayer('ZM', 80, 'star', { age: 31, salary: 100_000, contractYears: 0 })
    expect(contractDemand(star, preferredYears(star))).toBeGreaterThan(salaryFor(80, 31))
  })
})

describe('Gehaltsplanung', () => {
  it('frei werdende Gehälter, Forderungen der Auslaufenden, Rahmen und Finanzplan', () => {
    const g = makeCareer(9, 6, 2)
    const squad = squadOf(g, g.userTeamId)
    const [a, b, c] = squad
    for (const p of squad) p.contractYears = 2
    a.contractYears = 0
    b.contractYears = 0
    b.age = 36 // beendet seine Karriere
    c.loan = { fromId: 'anderer', fee: 0, season: 1, matchday: 0 }
    const plan = wagePlan(g)
    expect(plan.expiring.map((e) => e.player.id).sort()).toEqual([a.id, b.id].sort())
    expect(plan.loansBack.map((p) => p.id)).toEqual([c.id])
    expect(plan.freed).toBe(a.salary + b.salary + c.salary)
    expect(plan.expiring.find((e) => e.player.id === b.id)!.ask).toBeNull()
    expect(plan.renewNow).toBe(a.salary)
    expect(plan.renewAsk).toBe(plan.expiring.find((e) => e.player.id === a.id)!.ask)
    expect(plan.payroll).toBe(payroll(g, g.userTeamId))
    g.ledger.push(entry(g.season.number, 'zuschauer', 400_000))
    expect(wagePlan(g).surplus).toBe(seasonSurplus(g))
    expect(plan.cap).toBe(etatOf(g).wageFrame)
    expect(plan.plan).toEqual(financePlan(g))
    expect(plan.next).toBeNull()
  })
})

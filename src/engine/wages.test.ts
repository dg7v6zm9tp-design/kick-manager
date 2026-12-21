import { beforeAll, describe, expect, it } from 'vitest'
import type { GameState, LedgerKind } from '../types'
import { payroll } from './finance'
import { startNewSeason } from './newseason'
import { computeTransition } from './promotion'
import { squadOf, teamById, userLeague } from './query'
import { createRng } from './rng'
import { finishSeason, makeCareer, makePlayer } from './testkit'
import { contractAsk, contractDemand, extensionBlocker, offerContract, preferredYears, salaryFloor, VETERAN_CUT } from './transfers'
import { roundMoney, salaryFor } from './value'
import {
  budgetAfterPromotion,
  budgetAfterSeason,
  describeRaises,
  MAX_HEADROOM,
  MIN_HEADROOM,
  nextSeasonBudget,
  nextSeasonPayroll,
  nextSeasonView,
  PROFIT_CAP,
  PROFIT_SHARE,
  profitRaise,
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
  const state = (entries: ReturnType<typeof entry>[], debt?: number) => ({ season: { number: 2 } as GameState['season'], ledger: entries, debt })

  it('zählt alle Buchungen der Saison außer Umschichtungen', () => {
    const s = state([entry(2, 'tv', 500_000), entry(2, 'gehalt', -300_000), entry(2, 'umbuchung', -100_000), entry(1, 'tv', 900_000)])
    expect(seasonSurplus(s)).toBe(200_000)
    expect(seasonSurplus(s, 1)).toBe(900_000)
  })

  it('30 % fließen ins Budget, höchstens 15 % des Budgets, nichts bei Verlust oder Schulden', () => {
    const s = state([entry(2, 'tv', 1_000_000)])
    expect(profitRaise(s, 10_000_000)).toBe(1_000_000 * PROFIT_SHARE)
    expect(profitRaise(s, 1_000_000)).toBe(1_000_000 * PROFIT_CAP)
    expect(profitRaise(state([entry(2, 'gehalt', -5)]), 1_000_000)).toBe(0)
    expect(profitRaise(state([entry(2, 'tv', 1_000_000)], 50_000), 10_000_000)).toBe(0)
  })

  it('neues Budget: Boni plus Überschussanteil, mindestens 5 % über den Gehältern', () => {
    const step = budgetAfterSeason(1_000_000, 900_000, [{ label: 'Saisonziel erreicht', share: 0.1 }], 50_000)
    expect(step.budget).toBe(1_150_000)
    expect(describeRaises(step.parts, (n) => String(n))).toBe('Saisonziel erreicht +100000, Anteil am Überschuss +50000')
    const missed = budgetAfterSeason(1_000_000, 990_000, [{ label: 'Saisonziel verfehlt', share: -0.02 }], 0)
    expect(missed.budget).toBe(roundMoney(990_000 * MIN_HEADROOM))
    expect(missed.parts).toEqual([{ label: 'Saisonziel verfehlt', amount: -20_000 }])
    expect(describeRaises(missed.parts, (n) => String(n))).toBe('Saisonziel verfehlt −20000')
  })

  it('ungenutztes Budget türmt sich nicht auf: höchstens 50 % über den Gehältern', () => {
    const raise = [{ label: 'Saisonziel erreicht', share: 0.1 }]
    // Gehälter 700.000: Deckel bei 1,05 Mio.
    const capped = budgetAfterSeason(1_000_000, 700_000, raise, 100_000)
    expect(capped.budget).toBe(roundMoney(700_000 * MAX_HEADROOM))
    expect(capped.parts.at(-1)).toEqual({ label: 'gedeckelt (höchstens 50 % über den Gehältern)', amount: -150_000 })
    // schon darüber: bleibt, wächst aber nicht weiter
    expect(budgetAfterSeason(1_000_000, 400_000, raise, 100_000).budget).toBe(1_000_000)
    // verfehltes Ziel senkt es trotzdem
    expect(budgetAfterSeason(1_000_000, 400_000, [{ label: 'Saisonziel verfehlt', share: -0.02 }], 0).budget).toBe(980_000)
  })

  it('Aufstieg: Sprung plus Boni, ohne Deckel', () => {
    const step = budgetAfterPromotion(1_000_000, 1_250_000, [{ label: 'Meisterschaft', share: 0.05 }], 20_000)
    expect(step.budget).toBe(roundMoney(1_320_000))
    expect(step.parts.map((p) => p.amount)).toEqual([250_000, 50_000, 20_000])
    expect(step.parts.map((p) => p.label)).toEqual(['Aufstieg', 'Meisterschaft', 'Anteil am Überschuss'])
  })
})

describe('Spielraum', () => {
  it('zum Karrierestart 25 % über den Gehältern, die anderen Vereine wie bisher', () => {
    const g = makeCareer(5, 6, 3)
    const own = teamById(g, g.userTeamId)
    expect(own.salaryBudget).toBe(roundMoney(payroll(g, own.id) * START_HEADROOM))
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    const t = teamById(g, other)
    expect(t.salaryBudget / payroll(g, other)).toBeCloseTo(1.12, 1)
  })
})

describe('Budget zur neuen Saison', () => {
  let end: GameState
  beforeAll(() => {
    end = finishSeason(makeCareer(31))
  }, 60_000)

  it('Klassenerhalt mit erreichtem Ziel: +10 % und Überschussanteil, mit Meldung', () => {
    const g = structuredClone(end)
    g.transition = { ...g.transition!, userMove: null }
    delete g.transition.moves[g.userTeamId]
    Object.assign(g.history.at(-1)!, { objectiveMet: true, place: 4, cup: undefined, euro: undefined })
    delete g.debt
    const before = teamById(g, g.userTeamId).salaryBudget
    const profit = profitRaise(g, before)
    const next = startNewSeason(g)
    const after = teamById(next, next.userTeamId).salaryBudget
    const ceiling = Math.max(before, payroll(next, next.userTeamId) * MAX_HEADROOM)
    expect(after).toBeGreaterThanOrEqual(Math.min(before + roundMoney(before * 0.1) + profit, ceiling) - 1_000)
    expect(after).toBeLessThanOrEqual(Math.max(ceiling, before + roundMoney(before * 0.1) + profit) + 1_000)
    const msg = next.news.find((n) => n.text.startsWith('Gehaltsbudget für die neue Saison'))
    expect(msg?.text).toMatch(/Saisonziel erreicht \+/)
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
    const before = teamById(g, g.userTeamId).salaryBudget
    const next = startNewSeason(g)
    const after = teamById(next, next.userTeamId).salaryBudget
    expect(after).toBeGreaterThanOrEqual(roundMoney(before * 1.25) + roundMoney(before * 0.05))
    expect(after).toBeGreaterThanOrEqual(payroll(next, next.userTeamId))
    const msg = next.news.find((n) => n.text.startsWith('Gehaltsbudget für die neue Saison'))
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
      g.budgetShift = 0
      g.contractTalks = []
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
    })

    it('rechnet das Budget wie der Saisonwechsel – die Vorschau liegt nie darüber', () => {
      const g = stayEnd()
      const team = teamById(g, g.userTeamId)
      const view = nextSeasonView(g)!
      const summary = g.history.at(-1)!
      const expected = nextSeasonBudget({ before: team.salaryBudget, pay: Math.min(view.payroll, team.salaryBudget), move: null, summary, profit: profitRaise(g, team.salaryBudget), level: view.level })
      expect(view.budget).toBe(expected.budget)
      expect(view.parts).toEqual(expected.parts)
      const next = startNewSeason(g)
      expect(teamById(next, next.userTeamId).salaryBudget).toBeGreaterThanOrEqual(view.budget)
    })

    it('voller Gehaltsrahmen: Wer ausläuft, macht Platz für die Verlängerung eines anderen', () => {
      const g = stayEnd()
      const team = teamById(g, g.userTeamId)
      const [leaving, ...rest] = [...squadOf(g, g.userTeamId)].sort((a, b) => b.salary - a.salary)
      const keep = rest[0]
      leaving.contractYears = 0
      keep.contractYears = 0
      keep.salary = roundMoney(keep.salary / 3) // will deutlich mehr verdienen
      team.salaryBudget = payroll(g, team.id) // Rahmen bis auf den letzten Euro ausgeschöpft
      const years = preferredYears(keep)
      const ask = contractAsk(g, keep, years)
      // Bisher: Die Forderung passt nicht in den laufenden Rahmen – während der Saison gilt das weiter
      expect(payroll(g, team.id) - keep.salary + ask).toBeGreaterThan(team.salaryBudget)
      expect(extensionBlocker({ ...g, seasonEnded: false }, keep, years, ask)).toBe('Das neue Gehalt sprengt dein Gehaltsbudget.')
      // Jetzt zählt die neue Saison, in der der Topverdiener schon weg ist
      expect(extensionBlocker(g, keep, years, ask)).toBeNull()
      const res = offerContract(g, keep.id, ask, years)
      expect(res.outcome).toBe('angenommen')
      const next = startNewSeason(res.state)
      expect(next.players[keep.id]?.teamId).toBe(next.userTeamId)
      expect(next.players[leaving.id]?.teamId ?? null).not.toBe(next.userTeamId)
      expect(payroll(next, next.userTeamId)).toBeLessThanOrEqual(teamById(next, next.userTeamId).salaryBudget)
    })

    it('Verlängerungen treiben die Vorschau nicht immer weiter nach oben', () => {
      const g = stayEnd()
      const team = teamById(g, g.userTeamId)
      // Gehälter weit über dem Budget zählen höchstens bis zum bisherigen Budget
      for (const p of squadOf(g, team.id)) p.salary *= 10
      const view = nextSeasonView(g)!
      const summary = g.history.at(-1)!
      const capped = nextSeasonBudget({ before: team.salaryBudget, pay: team.salaryBudget, move: null, summary, profit: profitRaise(g, team.salaryBudget), level: view.level })
      expect(view.budget).toBe(capped.budget)
      expect(view.budget).toBeLessThanOrEqual(team.salaryBudget * MAX_HEADROOM)
    })

    it('nach dem Abstieg wird gegen das gekürzte Budget geprüft', () => {
      const g = stayEnd()
      const team = teamById(g, g.userTeamId)
      const level = userLeague(g).level
      const lower = g.leagues.find((l) => l.level === level + 1)!
      g.transition = { ...g.transition!, userMove: 'ab', moves: { ...g.transition!.moves, [team.id]: lower.id } }
      // Gehälter weit über dem Niveau der neuen Klasse
      for (const p of squadOf(g, team.id)) p.salary *= 3
      const keep = [...squadOf(g, team.id)].sort((a, b) => a.salary - b.salary)[0]
      keep.contractYears = 0
      team.salaryBudget = payroll(g, team.id)
      const view = nextSeasonView(g, keep.id)!
      expect(view.move).toBe('ab')
      expect(view.level).toBe(level + 1)
      expect(view.budget).toBe(roundMoney(Math.max(budgetFor(levelDef(level + 1).strength[1]), team.salaryBudget * 0.7)))
      expect(view.payroll).toBeGreaterThan(view.budget)
      const years = preferredYears(keep)
      expect(extensionBlocker(g, keep, years)).toMatch(/Gehaltsbudget für die neue Saison \(voraussichtlich/)
    })
  })
})

describe('Budgetregeln der neuen Saison', () => {
  const summary = { objectiveMet: true, place: 1, cup: 'DFB-Pokal: Sieger', euro: undefined }

  it('Klassenerhalt: Erfolg und Überschuss mit Boden und Deckel', () => {
    const step = nextSeasonBudget({ before: 1_000_000, pay: 900_000, move: null, summary, profit: 50_000, level: 5 })
    expect(step).toEqual(budgetAfterSeason(1_000_000, 900_000, successRaises(summary), 50_000))
  })

  it('Aufstieg: Sprung in die neue Klasse, Saisonziel zählt nicht extra', () => {
    const [low] = levelDef(4).strength
    const step = nextSeasonBudget({ before: 1_000_000, pay: 900_000, move: 'auf', summary, profit: 50_000, level: 4 })
    const jump = Math.max(900_000 * START_HEADROOM, 1_250_000, budgetFor(low + 2))
    expect(step).toEqual(budgetAfterPromotion(1_000_000, jump, successRaises(summary, true), 50_000))
    expect(step.parts.some((p) => p.label.startsWith('Saisonziel'))).toBe(false)
  })

  it('Abstieg: 70 %, mindestens das Budget eines Spitzenteams der neuen Klasse', () => {
    const [, high] = levelDef(6).strength
    const step = nextSeasonBudget({ before: 10_000_000, pay: 9_000_000, move: 'ab', summary, profit: 50_000, level: 6 })
    expect(step.budget).toBe(roundMoney(Math.max(budgetFor(high), 7_000_000)))
    expect(step.parts).toEqual([])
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
  it('frei werdende Gehälter, Forderungen der Auslaufenden und Überschussanteil', () => {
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
    expect(wagePlan(g).profit).toBe(profitRaise(g, teamById(g, g.userTeamId).salaryBudget))
  })
})

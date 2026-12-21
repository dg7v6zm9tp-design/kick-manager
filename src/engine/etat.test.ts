import { describe, expect, it } from 'vitest'
import type { LedgerKind } from '../types'
import {
  boardEtatCheck,
  clampWageShare,
  DEFAULT_WAGE_SHARE,
  ETAT_SHARE,
  etatOf,
  extensionChange,
  financePlan,
  frameCheck,
  frameWarning,
  grantEtatGrace,
  planBlocker,
  planEnd,
  planRoom,
  runningCosts,
  seasonForecast,
  setWageShare,
  transferSpent,
  wagePenalty,
} from './etat'
import { payroll } from './finance'
import { parseSave, serializeSave } from './save'
import { playMatchday } from './season'
import { squadOf, teamById, userLeague } from './query'
import { finishSeason, makeCareer, makePlayer, skipCups } from './testkit'
import { startNewSeason } from './newseason'
import { leagueIdOf } from './world'
import { buyBlocker, newSalary } from './transfers'
import { roundMoney } from './value'

const entry = (season: number, kind: LedgerKind, amount: number) => ({ season, matchday: 1, kind, amount, text: '' })

describe('Kaderetat', () => {
  it('kommt aus den erwarteten Einnahmen nach den laufenden Kosten', () => {
    const g = makeCareer(3, 5, 1)
    const e = etatOf(g)
    const f = seasonForecast(g)
    expect(f.total).toBe(f.zuschauer + f.medien + f.sponsor + f.siege + f.fanartikel + f.platzierung)
    expect(f.medien).toBeGreaterThan(0)
    expect(f.platzierung).toBeGreaterThan(0)
    expect(e.etat).toBe(roundMoney(ETAT_SHARE * (f.total - runningCosts(g))))
    expect(e.wageShare).toBe(DEFAULT_WAGE_SHARE)
    expect(e.wageFrame).toBe(roundMoney(e.etat * DEFAULT_WAGE_SHARE))
    expect(e.transferFrame).toBe(e.etat - e.wageFrame)
  })

  it('zum Karrierestart liegen die Gehälter im Rahmen und der Finanzplan im Plus – in allen Klassen', () => {
    for (const [seed, level, pick] of [
      [3, 1, 9],
      [5, 3, 3],
      [7, 5, 1],
      [9, 8, 0],
    ] as const) {
      const g = makeCareer(seed, level, pick)
      const e = etatOf(g)
      expect(e.payroll, `Klasse ${level}`).toBeLessThan(e.wageFrame)
      // Spielraum, aber kein Freibrief: höchstens rund 35 % über den Gehältern
      expect(e.wageFrame / e.payroll, `Klasse ${level}`).toBeLessThan(1.35)
      expect(financePlan(g).end, `Klasse ${level}`).toBeGreaterThan(0)
    }
  })

  it('wächst mit dem Stadion und schrumpft mit teurem Personal', () => {
    // 3. Liga: Zuschauer sind ein großer Teil der Einnahmen
    const g = makeCareer(5, 3, 3)
    const base = etatOf(g)
    const bigger = structuredClone(g)
    const team = teamById(bigger, bigger.userTeamId)
    team.reputation += 15 // mehr Nachfrage …
    team.stadium = { ...team.stadium, capacity: team.stadium.capacity * 3 } // … und Platz dafür
    expect(etatOf(bigger).income.zuschauer).toBeGreaterThan(base.income.zuschauer)
    expect(etatOf(bigger).etat).toBeGreaterThan(base.etat)
    const staffed = structuredClone(g)
    staffed.staff = { co: { name: 'A', level: 3 }, torwart: { name: 'B', level: 3 } }
    expect(runningCosts(staffed)).toBeGreaterThan(runningCosts(g))
    expect(etatOf(staffed).etat).toBeLessThan(base.etat)
  })

  it('Regler: 50–100 % in 5er-Schritten', () => {
    expect(clampWageShare(0.83)).toBe(0.85)
    expect(clampWageShare(0.2)).toBe(0.5)
    expect(clampWageShare(1.4)).toBe(1)
    expect(clampWageShare(Number.NaN)).toBe(DEFAULT_WAGE_SHARE)
    const g = makeCareer(3, 5, 1)
    const res = setWageShare(g, 0.6)
    expect(res.outcome).toBe('angenommen')
    expect(res.state.wageShare).toBe(0.6)
    const e = etatOf(res.state)
    expect(e.wageFrame).toBe(roundMoney(e.etat * 0.6))
    expect(res.message).toContain('für Ablösen')
    expect(setWageShare({ ...g, gameOver: true }, 0.6).outcome).toBe('fehler')
  })

  it('Transferrahmen: Ablösen, Handgelder und Leihgebühren dieser Saison, Verkäufe abgezogen', () => {
    const g = makeCareer(3, 5, 1)
    const n = g.season.number
    g.ledger.push(entry(n, 'ablöse-aus', -300_000), entry(n, 'handgeld', -20_000), entry(n, 'ablöse-ein', 100_000), entry(n - 1, 'ablöse-aus', -999_000), entry(n, 'gehalt', -50_000))
    expect(transferSpent(g)).toBe(220_000)
  })
})

describe('Finanzplan', () => {
  it('rechnet bis zum Ende der nächsten Saison', () => {
    const g = makeCareer(3, 5, 1)
    const plan = financePlan(g)
    const team = teamById(g, g.userTeamId)
    expect(plan.cash).toBe(team.balance)
    expect(plan.remaining).toBe(userLeague(g).matchdays.length)
    expect(plan.restWages).toBe(payroll(g, team.id))
    expect(plan.seasonEnd).toBe(plan.cash + plan.restIncome - plan.restWages - plan.restCosts)
    expect(plan.end).toBe(plan.seasonEnd + plan.nextIncome - plan.nextWages - plan.nextCosts)
    // Verbindlichkeiten zählen gegen das Konto
    expect(financePlan({ ...g, debt: 50_000 }).cash).toBe(team.balance - 50_000)
  })

  it('Geschäfte: Zahlung sofort, Gehalt anteilig bis Saisonende und ganz in der nächsten Saison', () => {
    const g = makeCareer(3, 5, 1)
    const plan = financePlan({ ...g, season: { ...g.season } })
    const half = { ...plan, remaining: plan.rounds / 2 }
    expect(planEnd(half, { pay: 100_000, salaryNow: 200_000, salaryNext: 200_000 })).toBe(half.end - 100_000 - 100_000 - 200_000)
    expect(planEnd(plan, {})).toBe(plan.end)
  })

  it('sperrt, was ins Minus führt – sparen geht immer', () => {
    const g = makeCareer(3, 5, 1)
    const room = planRoom(g)
    expect(room).toBeGreaterThan(0)
    expect(planBlocker(g, { salaryNow: room, salaryNext: room })).toBeNull()
    expect(planBlocker(g, { salaryNow: room * 2, salaryNext: room * 2 })).toMatch(/Finanzplan/)
    const broke = structuredClone(g)
    for (const p of squadOf(broke, broke.userTeamId)) p.salary *= 5
    teamById(broke, broke.userTeamId).balance = 0
    expect(financePlan(broke).end).toBeLessThan(0)
    expect(planBlocker(broke, { salaryNow: 1_000, salaryNext: 1_000 })).toMatch(/schon im Minus/)
    expect(planBlocker(broke, { salaryNow: -10_000, salaryNext: -10_000 })).toBeNull()
  })

  it('Verlängerung: neues Gehalt sofort, nächste Saison ganz, wenn der Vertrag sonst ausliefe', () => {
    const p = makePlayer('ZM', 60, 'x', { salary: 100_000, contractYears: 0 })
    expect(extensionChange(p, 150_000)).toEqual({ salaryNow: 50_000, salaryNext: 150_000 })
    expect(extensionChange({ ...p, contractYears: 1 }, 150_000)).toEqual({ salaryNow: 50_000, salaryNext: 50_000 })
  })

  it('Kauf über dem Gehaltsrahmen ist erlaubt, solange das Geld reicht – über dem Finanzplan nicht', () => {
    const g = makeCareer(3, 5, 1)
    g.season.played = 0
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    const star = makePlayer('ST', 80, other, { id: 'star', salary: 50_000, marketValue: 100_000 })
    g.players[star.id] = star
    // Gehaltsrahmen ausgeschöpft, aber viel Geld auf dem Konto
    const e = etatOf(g)
    const team = teamById(g, g.userTeamId)
    team.balance = 100 * newSalary(star)
    expect(e.payroll + newSalary(star)).toBeGreaterThan(0)
    expect(buyBlocker(g, star, 0)).toBeNull()
    team.balance = 0
    for (const p of squadOf(g, team.id)) p.salary *= 5
    expect(buyBlocker(g, star, 0)).toMatch(/Finanzplan/)
  })
})

describe('Vorstand und Rahmen', () => {
  it('bis 10 % drüber geduldet, dann 1 bis 3 Punkte je Spieltag', () => {
    expect(wagePenalty(0)).toBe(0)
    expect(wagePenalty(0.1)).toBe(0)
    expect(wagePenalty(0.11)).toBe(1)
    expect(wagePenalty(0.3)).toBe(2)
    expect(wagePenalty(0.8)).toBe(3)
  })

  it('Gehälter weit über dem Rahmen kosten Vertrauen, die Meldung kommt nur einmal', () => {
    const g = makeCareer(3, 5, 1)
    const e = etatOf(g)
    // Gehälter 40 % über dem Rahmen
    const factor = (e.wageFrame * 1.4) / e.payroll
    for (const p of squadOf(g, g.userTeamId)) p.salary = Math.round(p.salary * factor)
    expect(frameCheck(g).penalty).toBe(2)
    g.boardConfidence = 60
    const msg = boardEtatCheck(g)
    expect(msg).toMatch(/Vorstand ist unzufrieden: die Gehälter liegen/)
    expect(g.boardConfidence).toBe(58)
    expect(boardEtatCheck(g)).toBeNull()
    expect(g.boardConfidence).toBe(56)
  })

  it('im Rahmen passiert nichts', () => {
    const g = makeCareer(3, 5, 1)
    g.boardConfidence = 60
    expect(boardEtatCheck(g)).toBeNull()
    expect(g.boardConfidence).toBe(60)
    expect(g.etatWarning).toBe(0)
  })

  it('Transferrahmen überzogen: 1 Punkt je Spieltag', () => {
    const g = makeCareer(3, 5, 1)
    const e = etatOf(g)
    g.ledger.push(entry(g.season.number, 'ablöse-aus', -Math.round(e.transferFrame * 2 + 10_000)))
    expect(frameCheck(g).penalty).toBe(1)
    expect(boardEtatCheck(g)).toMatch(/Ablösen .* über dem Transferrahmen/)
  })

  it('Hinweis vor einem Geschäft über dem Rahmen', () => {
    const g = makeCareer(3, 5, 1)
    const e = etatOf(g)
    expect(frameWarning(g, { salaryNow: 1_000, salaryNext: 1_000 })).toBeNull()
    expect(frameWarning(g, { salaryNow: e.wageFrame, salaryNext: e.wageFrame })).toMatch(/Gehälter danach/)
    expect(frameWarning(g, { pay: e.etat })).toMatch(/Transferrahmen/)
  })

  it('nach einem Ligaspieltag prüft der Vorstand den Rahmen', () => {
    let g = skipCups(makeCareer(3, 5, 1))
    const e = etatOf(g)
    const factor = (e.wageFrame * 1.8) / e.payroll
    for (const p of squadOf(g, g.userTeamId)) p.salary = Math.round(p.salary * factor)
    g.boardConfidence = 60
    g = playMatchday(g)
    expect(g.news.some((n) => n.kind === 'vorstand' && n.text.startsWith('Der Vorstand ist unzufrieden'))).toBe(true)
    expect(g.etatWarning).toBe(3)
  })
})

describe('Schonfrist nach Abstieg oder Vereinswechsel', () => {
  const inflate = (g: ReturnType<typeof makeCareer>, times: number) => {
    const e = etatOf(g)
    const factor = (e.wageFrame * times) / e.payroll
    for (const p of squadOf(g, g.userTeamId)) p.salary = Math.round(p.salary * factor)
  }

  it('übernommene Gehälter über dem Rahmen kosten eine Saison lang kein Vertrauen', () => {
    const g = makeCareer(3, 5, 1)
    inflate(g, 1.4)
    expect(frameCheck(g).penalty).toBe(2)
    expect(grantEtatGrace(g)).toMatch(/Schonfrist/)
    expect(g.etatGrace).toBe(payroll(g, g.userTeamId))
    expect(etatOf(g).wageLimit).toBe(g.etatGrace)
    expect(frameCheck(g).penalty).toBe(0)
    g.boardConfidence = 60
    expect(boardEtatCheck(g)).toBeNull()
    expect(g.boardConfidence).toBe(60)
    // wer draufpackt, bekommt trotzdem Ärger
    expect(frameWarning(g, { salaryNow: 1_000 })).toBeNull()
    expect(frameWarning(g, { salaryNow: g.etatGrace! * 0.2 })).toMatch(/Gehälter danach/)
    inflate(g, 1.4 * 1.3)
    expect(frameCheck(g).penalty).toBe(2)
  })

  it('keine Schonfrist, wenn die Gehälter ohnehin passen', () => {
    const g = makeCareer(3, 5, 1)
    expect(grantEtatGrace(g)).toBeNull()
    expect(g.etatGrace).toBeUndefined()
    expect(etatOf(g).wageLimit).toBe(etatOf(g).wageFrame)
  })

  it('im Saisonwechsel: nach dem Abstieg Schonfrist, beim Klassenerhalt nur die Mahnung', () => {
    const end = finishSeason(makeCareer(3, 5, 1))
    for (const p of squadOf(end, end.userTeamId)) p.contractYears = Math.max(p.contractYears, 2)
    inflate(end, 1.6)

    const down = structuredClone(end)
    down.transition = { ...structuredClone(end.transition!), moves: { ...end.transition!.moves, [end.userTeamId]: leagueIdOf(6) }, userMove: 'ab' }
    const next = startNewSeason(down)
    expect(userLeague(next).level).toBe(6)
    expect(next.etatGrace).toBe(payroll(next, next.userTeamId))
    expect(next.news.some((n) => n.text.startsWith('Schonfrist'))).toBe(true)
    expect(frameCheck(next).penalty).toBe(0)

    const stay = structuredClone(end)
    stay.transition = { ...structuredClone(end.transition!), moves: {}, userMove: null }
    const kept = startNewSeason(stay)
    expect(kept.etatGrace).toBeUndefined()
    expect(kept.news.some((n) => /über dem Gehaltsrahmen/.test(n.text))).toBe(true)
    expect(frameCheck(kept).penalty).toBeGreaterThan(0)

    // eine Saison später ist die Schonfrist vorbei
    const later = startNewSeason(finishSeason(next))
    expect(later.etatGrace).toBeUndefined()
  })
})

describe('Alte Spielstände', () => {
  it('Version 3: Gehaltsbudget wird Wirtschaftskraft, laufende Umschichtung wird abgerechnet', () => {
    const g = makeCareer(3, 5, 1)
    const raw = JSON.parse(serializeSave(g)) as { version: number; state: Record<string, unknown> }
    raw.version = 3
    const teams = raw.state.teams as Record<string, unknown>[]
    for (const t of teams) {
      t.salaryBudget = t.economy
      delete t.economy
    }
    const user = teams.find((t) => t.id === g.userTeamId)!
    const balance = user.balance as number
    const rounds = userLeague(g).matchdays.length
    // Konto → Budget: 340.000 pro Saison umgeschichtet, noch alle Spieltage offen
    raw.state.budgetShift = 340_000
    delete raw.state.wageShare
    const { state } = parseSave(JSON.stringify(raw))
    const own = teamById(state, state.userTeamId)
    expect(own.economy).toBe(teamById(g, g.userTeamId).economy)
    expect((own as unknown as Record<string, unknown>).salaryBudget).toBeUndefined()
    expect((state as unknown as Record<string, unknown>).budgetShift).toBeUndefined()
    expect(state.wageShare).toBe(DEFAULT_WAGE_SHARE)
    expect(own.balance).toBe(balance + Math.round(340_000 / rounds) * rounds)
    expect(state.ledger.at(-1)?.text).toContain('Umschichtung abgerechnet')
  })
})

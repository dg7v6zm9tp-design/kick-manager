import { describe, expect, it } from 'vitest'
import { MAX_SHIFT_UP, settleBudgetShift, shiftBudget, shiftLimits, shiftNow } from './budget'
import { mediaMoney, payroll, salaryCap } from './finance'
import { startNewSeason } from './newseason'
import { teamById, userLeague } from './query'
import { finishSeason, makeCareer, playRound } from './testkit'
import { buyBlocker } from './transfers'

/** Summe der Umschichtungsbuchungen der laufenden Saison */
function shiftBookings(g: ReturnType<typeof makeCareer>): number {
  return g.ledger.filter((e) => e.season === g.season.number && e.kind === 'umbuchung').reduce((s, e) => s + e.amount, 0)
}

describe('Gehaltsbudget umschichten', () => {
  it('Konto → Budget: Gehaltsrahmen steigt, die Gehälter bis Saisonende gehen sofort vom Konto', () => {
    const g = makeCareer(1, 6)
    const team = teamById(g, g.userTeamId)
    team.balance = 5_000_000
    const limits = shiftLimits(g)
    expect(limits.blocked).toBeNull()
    expect(limits.remaining).toBe(limits.rounds)
    const amount = Math.floor(limits.up / 2)
    const r = shiftBudget(g, amount)
    expect(r.outcome).toBe('angenommen')
    const after = teamById(r.state, r.state.userTeamId)
    expect(r.state.budgetShift).toBe(amount)
    expect(salaryCap(r.state, after)).toBe(team.salaryBudget + amount)
    // Einnahmen hängen weiter am Gehaltsbudget allein
    expect(after.salaryBudget).toBe(team.salaryBudget)
    expect(mediaMoney(after, 6, 34)).toBe(mediaMoney(team, 6, 34))
    expect(after.balance).toBe(5_000_000 - shiftNow(limits, amount))
  })

  it('Vorstand erlaubt höchstens 50 % mehr, und nur mit gedecktem Konto', () => {
    const g = makeCareer(1, 6)
    const team = teamById(g, g.userTeamId)
    team.balance = 100_000_000
    expect(shiftLimits(g).up).toBeLessThanOrEqual(team.salaryBudget * MAX_SHIFT_UP)
    expect(shiftBudget(g, team.salaryBudget).outcome).toBe('fehler')
    team.balance = 0
    expect(shiftLimits(g).up).toBe(0)
    expect(shiftBudget(g, 1000).message).toMatch(/Kontostand/)
  })

  it('Budget → Konto: nur ungenutztes Budget, Vorschuss sofort aufs Konto', () => {
    const g = makeCareer(2, 7)
    const team = teamById(g, g.userTeamId)
    const free = team.salaryBudget - payroll(g, team.id)
    expect(shiftLimits(g).down).toBe(Math.round(Math.max(0, free)))
    expect(shiftBudget(g, -(free + 10_000)).outcome).toBe('fehler')
    const take = Math.floor(free / 2)
    const r = shiftBudget(g, -take)
    expect(r.outcome).toBe('angenommen')
    expect(r.state.budgetShift).toBe(-take)
    expect(teamById(r.state, team.id).balance).toBe(team.balance + shiftNow(shiftLimits(g), take))
    expect(salaryCap(r.state, teamById(r.state, team.id))).toBe(team.salaryBudget - take)
  })

  it('der Gehaltsrahmen gilt für Neuzugänge', () => {
    const g = makeCareer(3, 6)
    const team = teamById(g, g.userTeamId)
    team.balance = 50_000_000
    // Budget ausgeschöpft: neue Gehälter passen nicht mehr
    team.salaryBudget = payroll(g, team.id)
    const target = Object.values(g.players).find((p) => p.teamId === null)!
    expect(buyBlocker(g, target, 0)).toMatch(/Gehaltsbudget/)
    const r = shiftBudget(g, Math.min(shiftLimits(g).up, target.salary * 3 + 50_000))
    expect(r.outcome).toBe('angenommen')
    expect(buyBlocker(r.state, target, 0) ?? '').not.toMatch(/Gehaltsbudget/)
  })

  it('über die Saison gleicht sich die Umschichtung genau aus und verfällt danach', { timeout: 60000 }, () => {
    let g = makeCareer(5, 7)
    teamById(g, g.userTeamId).balance = 2_000_000
    g = playRound(playRound(g))
    const limits = shiftLimits(g)
    expect(limits.remaining).toBe(limits.rounds - 2)
    const amount = Math.floor(limits.up / 3)
    g = shiftBudget(g, amount).state
    const upfront = shiftBookings(g)
    expect(upfront).toBe(-shiftNow(limits, amount))
    g = finishSeason(g)
    // Vorauszahlung und Rückflüsse heben sich (bis auf Rundung) auf
    expect(Math.abs(shiftBookings(g))).toBeLessThanOrEqual(limits.rounds)
    expect(shiftLimits(g).blocked).not.toBeNull()
    const next = startNewSeason(g)
    expect(next.budgetShift).toBe(0)
  })

  it('Verrechnung je Spieltag: Gehaltstopf zurück, Vorschuss abgebucht', () => {
    const g = makeCareer(1, 7)
    const rounds = userLeague(g).matchdays.length
    g.budgetShift = 34_000
    const before = teamById(g, g.userTeamId).balance
    settleBudgetShift(g)
    expect(teamById(g, g.userTeamId).balance).toBe(before + Math.round(34_000 / rounds))
    g.budgetShift = -34_000
    settleBudgetShift(g)
    expect(teamById(g, g.userTeamId).balance).toBe(before)
  })

  it('umgeschichtete Gehälter wachsen nicht ins neue Grundbudget hinein', { timeout: 60000 }, () => {
    const end = finishSeason(makeCareer(7, 6, 6))
    const t = teamById(end, end.userTeamId)
    // künstlich über dem Budget: ein Teil der Gehälter lief über die Umschichtung
    t.salaryBudget = Math.round(payroll(end, t.id) * 0.8)
    const plain = startNewSeason(end)
    const shifted = structuredClone(end)
    shifted.budgetShift = Math.round(t.salaryBudget * 0.3)
    const next = startNewSeason(shifted)
    const a = teamById(plain, plain.userTeamId)
    const b = teamById(next, next.userTeamId)
    expect(b.salaryBudget).toBeLessThanOrEqual(a.salaryBudget)
    if (payroll(next, b.id) > b.salaryBudget && next.transition === null) {
      expect(next.news.some((n) => /über dem Gehaltsbudget|über dem Budget/.test(n.text))).toBe(true)
    }
  })
})

describe('Umschichtung im Spielablauf', () => {
  it('nach jedem Ligaspieltag wird der Anteil gebucht', () => {
    let g = makeCareer(8, 7)
    teamById(g, g.userTeamId).balance = 1_000_000
    const rounds = userLeague(g).matchdays.length
    g = shiftBudget(g, 34_000).state
    const n = g.ledger.length
    g = playRound(g)
    const rows = g.ledger.slice(n).filter((e) => e.kind === 'umbuchung')
    expect(rows).toHaveLength(1)
    expect(rows[0].amount).toBe(Math.round(34_000 / rounds))
  })
})

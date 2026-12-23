import { describe, expect, it } from 'vitest'
import type { CareerLine, GameState, Transition } from '../types'
import { buildDept } from './academy'
import { clubLevel, compensationRate, SELL_ON, trainedSeasons, trainingCompensation } from './claims'
import { checkLicense, CONDITION_PENALTY, deductionOf, licenseDeadline, NLZ_ACADEMY } from './license'
import { teamById, userLeague } from './query'
import { roundMoney } from './value'
import { makeCareer } from './testkit'
import { movePlayer } from './transfers'
import { promoteYouth, YOUTH_MAX_AGE, youthSquad } from './youth'
import {
  academySubsidy,
  cancelYouthDeal,
  DEAL_AGE,
  payYouthDeals,
  paySubsidy,
  poachRisk,
  poachYouth,
  resellGraduates,
  signYouthDeal,
  youthDealBlocker,
  youthDealPay,
} from './youthfunds'

function rich(g: GameState): GameState {
  const s = structuredClone(g)
  teamById(s, s.userTeamId).balance = 100_000_000
  return s
}

describe('Ausbildungsentschädigung', () => {
  it('je Ausbildungssaison nach Klasse des neuen Vereins, vor 16 höchstens 10.000 €', () => {
    expect(compensationRate(1)).toBe(90_000)
    expect(compensationRate(3)).toBe(30_000)
    expect(compensationRate(12)).toBe(1_500)
    // 17 und 16 voll, 15 und 14 gedeckelt
    expect(trainingCompensation(17, 4, 1)).toBe(2 * 90_000 + 2 * 10_000)
    expect(trainingCompensation(17, 4, 8)).toBe(4 * 1_500)
    // ab 21 zählt nichts mehr dazu, über 23 gibt es keine Entschädigung
    expect(trainingCompensation(23, 2, 2)).toBe(2 * 60_000)
    expect(trainingCompensation(24, 5, 1)).toBe(0)
    // vor dem 12. Lebensjahr wird nicht ausgebildet
    expect(trainingCompensation(13, 5, 4)).toBe(2 * 10_000)
  })

  it('Ausbildungssaisons aus den Karrieredaten', () => {
    const line = (season: number, team: string): CareerLine => [season, team, 1, 0, 0]
    const p = { teamId: 'y-a', career: [line(1, 'y15-a'), line(2, 'y17-a'), line(2, 'y17-b'), line(3, 'a')] }
    expect(trainedSeasons(p, 'a')).toBe(3)
    expect(trainedSeasons({ teamId: 'a', career: [] }, 'a')).toBe(1)
  })

  it('Verkauf eines Eigengewächses: Beteiligung am Weiterverkauf und Entschädigung bis 23', () => {
    let g = makeCareer(1, 4)
    const talent = youthSquad(g, 'U19')[0]
    g = structuredClone(promoteYouth(g, talent.id).state)
    const others = userLeague(g).teamIds.filter((id) => id !== g.userTeamId)
    for (const id of others) teamById(g, id).balance = 50_000_000
    // wir verkaufen an einen Ligarivalen
    movePlayer(g, talent.id, others[0], 400_000)
    expect(g.players[talent.id].sellOn).toEqual({ teamId: g.userTeamId, pct: SELL_ON })
    expect(g.graduates![g.userTeamId][0].sellOn).toBe(SELL_ON)
    // der Rivale verkauft weiter
    const before = teamById(g, g.userTeamId).balance
    const age = g.players[talent.id].age
    movePlayer(g, talent.id, others[1], 1_000_000)
    const comp = trainingCompensation(age, g.graduates![g.userTeamId][0].trained ?? 1, clubLevel(g, others[1]))
    expect(comp).toBeGreaterThan(0)
    expect(teamById(g, g.userTeamId).balance - before).toBe(150_000 + comp)
    expect(g.players[talent.id].sellOn).toBeUndefined()
    expect(g.graduates![g.userTeamId][0].resale).toMatchObject({ fee: 1_000_000, share: 150_000 })
    const texts = g.ledger.filter((e) => e.amount > 0).map((e) => e.text)
    expect(texts).toContain(`Weiterverkaufsbeteiligung ${talent.firstName} ${talent.lastName}`)
    expect(texts).toContain(`Ausbildungsentschädigung ${talent.firstName} ${talent.lastName}`)
    expect(g.news.some((n) => n.text.startsWith('Weiterverkauf:'))).toBe(true)
  })

  it('Weiterverkauf außerhalb der simulierten Ligen', () => {
    const g = makeCareer(1, 4)
    let hit: GameState | null = null
    for (let season = 2; season < 40 && !hit; season++) {
      const s = structuredClone(g)
      s.season.number = season
      s.graduates = {
        [s.userTeamId]: [
          { id: 'weg', firstName: 'Max', lastName: 'Weg', position: 'ST', age: 21, season: 1, start: 40, peak: 55, apps: 10, goals: 3, trained: 3, sold: { to: 'Irgendwo', fee: 200_000, season: 1 }, sellOn: SELL_ON },
        ],
      }
      const news = resellGraduates(s)
      if (news.length > 0) hit = s
    }
    expect(hit).not.toBeNull()
    const gr = hit!.graduates![hit!.userTeamId][0]
    expect(gr.resale!.share).toBe(roundMoney(gr.resale!.fee * SELL_ON))
    expect(gr.sellOn).toBeUndefined()
    expect(hit!.ledger.some((e) => e.text === 'Weiterverkaufsbeteiligung Max Weg')).toBe(true)
  })
})

describe('Förderverträge und Abwerbung', () => {
  it('ab 15, bis zur letzten U19-Saison, erste Saison sofort bezahlt', () => {
    const g = rich(makeCareer(1, 4))
    const kid = youthSquad(g, 'U15')[0]
    expect(youthDealBlocker(g, kid)).toContain(`${DEAL_AGE}`)
    const p = youthSquad(g, 'U17').find((x) => x.age === 15)!
    const before = teamById(g, g.userTeamId).balance
    const r = signYouthDeal(g, p.id)
    expect(r.outcome).toBe('angenommen')
    const deal = r.state.players[p.id].youthDeal!
    expect(deal.until).toBe(g.season.number + YOUTH_MAX_AGE - 15)
    expect(teamById(r.state, r.state.userTeamId).balance).toBe(before - deal.pay)
    expect(signYouthDeal(r.state, p.id).outcome).toBe('fehler')
    expect(cancelYouthDeal(r.state, p.id).state.players[p.id].youthDeal).toBeUndefined()
    // Partnerschule macht die Förderung günstiger
    const base = rich(makeCareer(1, 4))
    teamById(base, base.userTeamId).academy = 1
    const school = buildDept(base, 'schule')
    expect(school.outcome).toBe('angenommen')
    expect(youthDealPay(school.state, { potential: 95 })).toBeLessThan(youthDealPay(g, { potential: 95 }))
    // beim Aufrücken endet der Fördervertrag
    const promoted = promoteYouth(r.state, p.id).state
    expect(promoted.players[p.id].youthDeal).toBeUndefined()
  })

  it('zum Saisonstart wird die Förderung gebucht', () => {
    let g = rich(makeCareer(1, 4))
    const ps = youthSquad(g).filter((p) => p.age >= DEAL_AGE).slice(0, 2)
    for (const p of ps) g = signYouthDeal(g, p.id).state
    const s = structuredClone(g)
    const news = payYouthDeals(s)
    const sum = ps.reduce((t, p) => t + g.players[p.id].youthDeal!.pay, 0)
    expect(s.ledger.at(-1)).toMatchObject({ amount: -sum, text: 'Förderverträge (2 Talente)' })
    expect(news).toContain('2 Talente')
  })

  it('große Talente ohne Fördervertrag werden abgeworben – gegen Entschädigung', () => {
    const g = structuredClone(makeCareer(2, 8))
    const level = userLeague(g).level
    expect(level).toBe(8)
    // drei echte Ausnahmetalente
    const stars = youthSquad(g).filter((p) => p.age >= 14 && p.age < YOUTH_MAX_AGE).slice(0, 3)
    for (const p of stars) p.potential = 90
    for (const p of stars) expect(poachRisk(g, p)).toBeGreaterThan(0.3)
    // mit Fördervertrag kein Risiko
    const protectedState = structuredClone(g)
    for (const p of stars) protectedState.players[p.id].youthDeal = { until: 9, pay: 300 }
    for (const p of stars) expect(poachRisk(protectedState, protectedState.players[p.id])).toBe(0)
    expect(poachYouth(structuredClone(protectedState)).filter((t) => stars.some((p) => t.includes(p.lastName)))).toHaveLength(0)
    // ohne: über einige Sommer geht mindestens einer, höchstens zwei je Sommer
    let gone = 0
    for (let season = 1; season <= 6; season++) {
      const s = structuredClone(g)
      s.season.number = season
      const before = teamById(s, s.userTeamId).balance
      const news = poachYouth(s)
      expect(news.length).toBeLessThanOrEqual(2)
      if (news.length > 0) {
        gone += news.length
        expect(teamById(s, s.userTeamId).balance).toBeGreaterThan(before)
        expect(news[0]).toContain('Ausbildungsentschädigung')
      }
    }
    expect(gone).toBeGreaterThan(0)
  })
})

describe('Verband: Zuschuss und Nachwuchsleistungszentrum', () => {
  it('Zuschuss nur ab der 3. Liga und ab dem Leistungszentrum', () => {
    const pro = makeCareer(1, 3)
    expect(userLeague(pro).level).toBe(3)
    const s = structuredClone(pro)
    teamById(s, s.userTeamId).academy = 2
    const amount = academySubsidy(s)
    expect(amount).toBe(roundMoney(teamById(s, s.userTeamId).economy * 0.004))
    expect(amount).toBeGreaterThan(0)
    expect(paySubsidy(s)).toContain('fördert')
    teamById(s, s.userTeamId).academy = 1
    expect(academySubsidy(s)).toBe(0)
    const amateur = structuredClone(makeCareer(1, 4))
    teamById(amateur, amateur.userTeamId).academy = 4
    expect(academySubsidy(amateur)).toBe(0)
  })

  it('Lizenz für die 2. Liga nur mit Nachwuchsleistungszentrum, sonst Punktabzug zur Winterpause', () => {
    const g = rich(makeCareer(1, 3))
    teamById(g, g.userTeamId).academy = 2
    const s = structuredClone(g)
    const target = s.leagues.find((l) => l.level === 2 && l.kind !== 'jugend')!
    const transition: Transition = { moves: { [s.userTeamId]: target.id }, newcomers: {}, playoffs: [], userMove: 'auf' }
    expect(checkLicense(s, transition)).toBe('auflagen')
    expect(s.license).toMatchObject({ academy: NLZ_ACADEMY })
    expect(s.news.at(-1)!.text).toContain('Nachwuchsleistungszentrum')
    // neue Saison: ohne Ausbau Punktabzug
    const miss = structuredClone(s)
    miss.season.number = s.license!.season
    licenseDeadline(miss)
    expect(miss.license!.met).toBe(false)
    expect(deductionOf(userLeague(miss), miss.userTeamId)).toBe(CONDITION_PENALTY)
    // mit Ausbau erfüllt
    const ok = structuredClone(s)
    ok.season.number = s.license!.season
    teamById(ok, ok.userTeamId).academy = NLZ_ACADEMY
    licenseDeadline(ok)
    expect(ok.license!.met).toBe(true)
    expect(deductionOf(userLeague(ok), ok.userTeamId)).toBe(0)
    // mit Nachwuchsleistungszentrum gibt es die Lizenz ohne Auflagen
    const fine = structuredClone(g)
    teamById(fine, fine.userTeamId).academy = NLZ_ACADEMY
    checkLicense(fine, { ...transition, moves: { [fine.userTeamId]: target.id } })
    expect(fine.license?.academy).toBeUndefined()
  })
})

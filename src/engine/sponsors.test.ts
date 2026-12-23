import { describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import { seasonForecast } from './etat'
import { shopSalesPerGame } from './facilities'
import { activeSideDeals, applyMatchFinances, mediaMoney, SIDE_SHARE, sideCut, sidePayment } from './finance'
import { fansOf } from './fans'
import { startNewSeason } from './newseason'
import { teamById, userLeague } from './query'
import { parseSave, serializeSave } from './save'
import {
  createSideOffers,
  leaveSideDeals,
  payPromotionBonus,
  renewSideDeals,
  seasonValue,
  SIDE_ORDER,
  signSideDeal,
  sideDealOf,
  slotValue,
} from './sponsors'
import { finishSeason, makeCareer } from './testkit'

const career = (level = 4): GameState => makeCareer(5, level, 2)
const offerIndex = (g: GameState, slot: string, variant = 0) => g.sideOffers!.map((o, i) => [o, i] as const).filter(([o]) => o.slot === slot)[variant][1]

describe('Nebensponsoren', () => {
  it('zum Start zwei Angebote je Werbefläche, mehr Geld als der pauschale Anteil', () => {
    const g = career()
    expect(g.sideDeals).toEqual([])
    expect(g.sideOffers).toHaveLength(SIDE_ORDER.length * 2)
    for (const o of g.sideOffers!) {
      expect(o.name.length).toBeGreaterThan(0)
      // bei erwarteter Kulisse mindestens so viel wie ohne Vertrag (Ausrüster: plus Fanartikel)
      if (o.slot !== 'ausruester') expect(seasonValue(g, o)).toBeGreaterThan(slotValue(g, o.slot) * 0.85)
    }
    // reproduzierbar
    expect(createSideOffers(g)).toEqual(g.sideOffers)
    // keine doppelten Namen
    expect(new Set(g.sideOffers!.map((o) => o.name)).size).toBe(g.sideOffers!.length)
  })

  it('Unterschrift: Fläche belegt, übrige Angebote dieser Fläche weg, Laufzeit ab jetzt', () => {
    const g = career()
    const i = offerIndex(g, 'aermel', 1)
    const r = signSideDeal(g, i)
    expect(r.outcome).toBe('angenommen')
    const deal = sideDealOf(r.state, 'aermel')!
    expect(deal.until).toBe(g.season.number + 1)
    expect(r.state.sideOffers!.some((o) => o.slot === 'aermel')).toBe(false)
    expect(r.state.sideOffers).toHaveLength(g.sideOffers!.length - 2)
    expect(signSideDeal(r.state, 999).outcome).toBe('fehler')
  })

  it('Stadionname: neuer Name, verärgerte Fans, nach Vertragsende wieder der alte', () => {
    const g = career()
    const team = teamById(g, g.userTeamId)
    const before = team.stadium.name
    const mood = fansOf(g).mood
    const r = signSideDeal(g, offerIndex(g, 'stadion', 0))
    const deal = sideDealOf(r.state, 'stadion')!
    expect(teamById(r.state, g.userTeamId).stadium.name).toBe(deal.stadiumName)
    expect(deal.formerName).toBe(before)
    expect(fansOf(r.state).mood).toBeLessThan(mood)
    // drei Saisons später ist der Vertrag aus
    const s = structuredClone(r.state)
    s.season.number += 3
    const news = renewSideDeals(s)
    expect(teamById(s, s.userTeamId).stadium.name).toBe(before)
    expect(news.some((t) => t.includes(`wieder ${before}`))).toBe(true)
    expect(s.sideOffers!.some((o) => o.slot === 'stadion')).toBe(true)
  })

  it('Spieltag: das Sponsoring sinkt um den Anteil, der Vertrag zahlt dafür mehr', () => {
    const g = career()
    const team = teamById(g, g.userTeamId)
    const league = userLeague(g)
    const rounds = league.matchdays.length
    const media = mediaMoney(team, league.level, rounds)
    const signed = signSideDeal(signSideDeal(g, offerIndex(g, 'training', 0)).state, offerIndex(signSideDeal(g, offerIndex(g, 'training', 0)).state, 'banden', 0)).state
    const deals = activeSideDeals(signed)
    expect(deals.map((d) => d.slot).sort()).toEqual(['banden', 'training'])
    expect(sideCut(deals, media)).toBe(Math.round(media * SIDE_SHARE.training) + Math.round(media * SIDE_SHARE.banden))
    const other = league.teamIds.find((id) => id !== g.userTeamId)!
    const balance = teamById(signed, g.userTeamId).balance
    const ledger = signed.ledger.length
    applyMatchFinances(signed, g.userTeamId, other, 1, 0, 5000)
    const booked = signed.ledger.slice(ledger)
    const side = booked.find((e) => e.text.includes('Nebensponsoren'))!
    const expected = deals.reduce((s, d) => s + sidePayment(d, rounds, true, 5000, team.stadium.capacity), 0)
    expect(side.amount).toBe(expected)
    expect(teamById(signed, g.userTeamId).balance).toBeGreaterThan(balance)
    // Auswärts: Banden zahlen nichts, der Trainingsanzug seinen festen Anteil
    const training = deals.find((d) => d.slot === 'training')!
    const banden = deals.find((d) => d.slot === 'banden')!
    expect(sidePayment(banden, rounds, false, 9999, 10000)).toBe(0)
    expect(sidePayment(training, rounds, false, 0, 1)).toBe(Math.round(training.perSeason / rounds))
    expect(sidePayment(banden, rounds, true, 2000, 10000)).toBeLessThan(sidePayment(banden, rounds, true, 8000, 10000))
  })

  it('der Kaderetat rechnet die Verträge ein', () => {
    const g = career()
    const before = seasonForecast(g).total
    const signed = signSideDeal(g, offerIndex(g, 'training', 0)).state
    expect(seasonForecast(signed).total).toBeGreaterThan(before)
  })

  it('Ausrüster steigert den Fanartikel-Umsatz', () => {
    const g = career()
    const base = shopSalesPerGame(g)
    const signed = signSideDeal(g, offerIndex(g, 'ausruester', 0)).state
    expect(shopSalesPerGame(signed)).toBeGreaterThan(base)
  })

  it('Aufstiegsprämie nur bei Aufstieg', () => {
    const g = signSideDeal(career(), offerIndex(career(), 'aermel', 1)).state
    expect(payPromotionBonus(structuredClone(g), false)).toBeNull()
    const s = structuredClone(g)
    const before = teamById(s, s.userTeamId).balance
    expect(payPromotionBonus(s, true)).toMatch(/Aufstiegsprämie/)
    expect(teamById(s, s.userTeamId).balance).toBe(before + sideDealOf(g, 'aermel')!.promotionBonus!)
  })

  it('Verträge laufen über die Saison, neue Angebote nur für freie Flächen', () => {
    const g = signSideDeal(career(), offerIndex(career(), 'stadion', 1)).state
    const next = startNewSeason(finishSeason(g))
    expect(sideDealOf(next, 'stadion')).toBeDefined()
    expect(next.sideOffers!.some((o) => o.slot === 'stadion')).toBe(false)
    expect(next.sideOffers!.filter((o) => o.slot === 'banden')).toHaveLength(2)
  })

  it('Vereinswechsel: Verträge enden, das Stadion heißt wieder wie früher', () => {
    const g = career()
    const name = teamById(g, g.userTeamId).stadium.name
    const s = signSideDeal(g, offerIndex(g, 'stadion', 0)).state
    leaveSideDeals(s)
    expect(s.sideDeals).toEqual([])
    expect(teamById(s, s.userTeamId).stadium.name).toBe(name)
  })

  it('alte Spielstände bekommen beim Laden Angebote', () => {
    const g = career()
    delete g.sideOffers
    delete g.sideDeals
    const { state } = parseSave(serializeSave(g, '2026-01-01T00:00:00.000Z'))
    expect(state.sideDeals).toEqual([])
    expect(state.sideOffers!.length).toBe(SIDE_ORDER.length * 2)
  })
})

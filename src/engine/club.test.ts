import { describe, expect, it } from 'vitest'
import type { GameState, SponsorDeal } from '../types'
import {
  buildOffers,
  buildSeats,
  chooseSponsor,
  createSponsorOffers,
  ensureSponsor,
  expectedWinRate,
  expectedHomeCrowd,
  fullHouse,
  homeCrowdStats,
  MAX_CAPACITY,
  MIN_SEATS,
  payGoalBonus,
  progressBuild,
  roundPerMatch,
  seatCost,
  setTicket,
  startBuild,
  SUMMER_BUILD,
} from './club'
import {
  baseCapacity,
  CONSTRUCTION_LOSS,
  demandFactor,
  FULL_HOUSE_BONUS,
  gatePrice,
  mediaMoney,
  NORMAL_TICKET,
  sponsorBase,
  ticketFactor,
  ticketPrice,
  TICKET_LEVELS,
  usableCapacity,
  winBonus,
} from './finance'
import { acceptJob } from './jobs'
import { startNewSeason } from './newseason'
import { teamById, userLeague } from './query'
import { createRng } from './rng'
import { parseSave, serializeSave } from './save'
import { buildMatchSide, playMatchday } from './season'
import { finishSeason, makeCareer, playRound, skipCups } from './testkit'

const user = (g: GameState) => teamById(g, g.userTeamId)
const rich = (g: GameState, amount = 1e9): GameState => {
  const s = structuredClone(g)
  user(s).balance = amount
  return s
}

describe('Stadionausbau', () => {
  it('Ausbaustufen: mindestens 100 Plätze, runde Zahlen, höchstens 80.000', () => {
    expect(buildSeats(200, 0.1)).toBe(MIN_SEATS)
    expect(buildSeats(1500, 0.5)).toBe(750)
    expect(buildSeats(3000, 0.5)).toBe(1500)
    expect(buildSeats(12_345, 0.5)).toBe(6000)
    expect(buildSeats(30_000, 1)).toBe(30_000)
    expect(buildSeats(MAX_CAPACITY - 300, 1)).toBe(300)
    expect(buildSeats(MAX_CAPACITY, 0.5)).toBe(0)
  })

  it('Kosten richten sich nach Plätzen und Spielklasse', () => {
    const g = makeCareer(1, 6)
    const offers = buildOffers(g)
    expect(offers.map((o) => o.label)).toEqual(['Zusatztribüne', 'Neue Tribüne', 'Großer Umbau'])
    for (const o of offers) expect(o.cost).toBeGreaterThanOrEqual(o.seats * seatCost(6) * 0.9)
    expect(offers[0].seats).toBeLessThan(offers[2].seats)
    expect(offers[0].total).toBeLessThan(offers[2].total)
    expect(seatCost(1)).toBeGreaterThan(seatCost(10))
  })

  it('Ausbau kostet sofort, sperrt Plätze und wird nach der Bauzeit fertig', () => {
    const g = rich(makeCareer(2, 7))
    const cap = user(g).stadium.capacity
    const offer = buildOffers(g)[0]
    const r = startBuild(g, 0)
    expect(r.outcome).toBe('angenommen')
    const s = r.state
    expect(user(s).balance).toBe(1e9 - offer.cost)
    expect(s.ledger.at(-1)).toMatchObject({ kind: 'stadion', amount: -offer.cost })
    expect(usableCapacity(s, user(s))).toBe(Math.round(cap * (1 - CONSTRUCTION_LOSS)))
    // kein zweiter Bau gleichzeitig
    expect(startBuild(s, 1).outcome).toBe('fehler')
    for (let i = 1; i < offer.total; i++) expect(progressBuild(s)).toBeNull()
    expect(progressBuild(s)).toContain('fasst jetzt')
    expect(user(s).stadium.capacity).toBe(cap + offer.seats)
    expect(user(s).stadium.built).toBe(offer.seats)
    expect(s.stadiumBuild).toBeNull()
    expect(usableCapacity(s, user(s))).toBe(cap + offer.seats)
  })

  it('ohne Geld oder ohne Verein wird nicht gebaut', () => {
    const g = rich(makeCareer(3, 7), 0)
    expect(startBuild(g, 0).outcome).toBe('fehler')
    const sacked = { ...rich(g), gameOver: true }
    expect(startBuild(sacked, 0).outcome).toBe('fehler')
  })

  it('im Saisonverlauf: Fertigstellung nach den Ligaspieltagen mit Meldung', () => {
    let g = startBuild(rich(makeCareer(4, 8)), 0).state
    const total = g.stadiumBuild!.total
    const cap = user(g).stadium.capacity
    for (let i = 0; i < total; i++) g = playRound(g)
    expect(g.stadiumBuild).toBeNull()
    expect(user(g).stadium.capacity).toBeGreaterThan(cap)
    expect(g.news.some((n) => n.text.startsWith('Der Stadionausbau ist fertig'))).toBe(true)
  })

  it('die Sommerpause zählt für den Bau mit', () => {
    let g = finishSeason(rich(makeCareer(5, 8)))
    g = startBuild(g, 2).state
    const left = g.stadiumBuild!.left
    const next = startNewSeason(g)
    expect(next.stadiumBuild!.left).toBe(left - SUMMER_BUILD)
  })

  it('beim Vereinswechsel wird der bezahlte Ausbau für den alten Verein fertig', () => {
    let g = finishSeason(rich(makeCareer(6, 8)))
    g = startBuild(g, 0).state
    g.ticket = 0
    const old = user(g)
    const cap = old.stadium.capacity
    g.jobOffers = [{ teamId: g.teams.find((t) => t.id !== old.id && t.leagueId === old.leagueId)!.id, text: '' }]
    const moved = acceptJob(g, g.jobOffers[0].teamId)
    expect(moved.stadiumBuild).toBeNull()
    expect(teamById(moved, old.id).stadium.capacity).toBeGreaterThan(cap)
    expect(moved.ticket).toBe(NORMAL_TICKET)
    expect(moved.sponsor).toBeNull()
  })

  it('Fernsehgeld und Grundsponsoring hängen nicht am eigenen Ausbau', () => {
    const g = rich(makeCareer(7, 4))
    const before = mediaMoney(user(g), 4, 34)
    let s = startBuild(g, 2).state
    while (s.stadiumBuild) progressBuild(s)
    expect(baseCapacity(user(s))).toBe(user(g).stadium.capacity)
    expect(mediaMoney(user(s), 4, 34)).toBe(before)
  })
})

describe('Eintrittspreise', () => {
  it('teurer heißt weniger Nachfrage, aber nicht weniger Geld', () => {
    for (let i = 1; i < TICKET_LEVELS.length; i++) {
      const a = TICKET_LEVELS[i - 1].factor
      const b = TICKET_LEVELS[i].factor
      expect(demandFactor(b)).toBeLessThan(demandFactor(a))
      expect(demandFactor(b) * b).toBeGreaterThan(demandFactor(a) * a)
    }
    expect(TICKET_LEVELS[NORMAL_TICKET].factor).toBe(1)
  })

  it('Preise auf 50 Cent gerundet, nur der eigene Verein weicht ab', () => {
    const g = { ...makeCareer(8, 10), ticket: 0 }
    expect(gatePrice(g, g.userTeamId, 10)).toBe(2)
    expect(gatePrice(g, g.userTeamId, 1)).toBe(19)
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    expect(ticketFactor(g, other)).toBe(1)
    expect(gatePrice(g, other, 6)).toBe(ticketPrice(6))
    expect(ticketFactor({ ...g, gameOver: true }, g.userTeamId)).toBe(1)
  })

  it('Erwartung je Preisstufe: billig füllt, teuer leert', () => {
    const g = makeCareer(9, 6)
    const crowds = TICKET_LEVELS.map((_, i) => expectedHomeCrowd(g, i))
    for (let i = 1; i < crowds.length; i++) expect(crowds[i].demand).toBeLessThan(crowds[i - 1].demand)
    for (const c of crowds) expect(c.attendance).toBeLessThanOrEqual(c.capacity)
    expect(setTicket(g, 4).ticket).toBe(4)
    expect(setTicket(g, 9)).toBe(g)
  })

  it('Zuschauereinnahmen werden zum eigenen Preis gebucht', () => {
    let g = skipCups({ ...makeCareer(10, 7), ticket: 4 })
    // bis zum ersten Heimspiel in der Liga spielen (Pokalspiele zählen nicht)
    const leagueGate = (e: GameState['ledger'][number]) => e.kind === 'zuschauer' && !/pokal/i.test(e.text)
    for (let i = 0; i < 4 && !g.ledger.some(leagueGate); i++) g = playRound(g)
    const gate = g.ledger.find(leagueGate)!
    const match = userLeague(g).matchdays.flat().find((m) => m.homeId === g.userTeamId && m.result)!
    expect(gate.amount).toBe(Math.round(match.result!.attendance! * gatePrice(g, g.userTeamId, userLeague(g).level)))
  })

  it('volles Haus: nur bei Heimspielen des eigenen Vereins, mit Stärkebonus', () => {
    const g = makeCareer(11, 6)
    user(g).stadium.capacity = 50
    const opp = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    expect(fullHouse(g, g.userTeamId, opp)).toBe(true)
    expect(fullHouse(g, opp, g.userTeamId)).toBe(false)
    const home = buildMatchSide(g, g.userTeamId, opp, true, createRng(1))
    const away = buildMatchSide(g, g.userTeamId, opp, false, createRng(1))
    expect(home.mods!.cohesion).toBeCloseTo(FULL_HOUSE_BONUS)
    expect(away.mods!.cohesion).toBe(1)
    user(g).stadium.capacity = 1_000_000
    expect(fullHouse(g, g.userTeamId, opp)).toBe(false)
  })

  it('Zuschauerstatistik und Ansehen nach einer ausverkauften Saison', () => {
    const g = makeCareer(12, 8)
    user(g).stadium.capacity = 40
    const end = finishSeason(g)
    const stats = homeCrowdStats(end)
    expect(stats.games).toBe(userLeague(end).matchdays.length / 2)
    expect(stats.occupancy).toBeGreaterThanOrEqual(0.9)
    const next = startNewSeason(end)
    expect(next.news.some((n) => n.text.startsWith('Volle Ränge'))).toBe(true)
  })
})

describe('Hauptsponsor', () => {
  it('drei Angebote: Festbetrag, Siegprämie, Zielprämie', () => {
    const g = makeCareer(13, 6)
    const offers = createSponsorOffers(g, createRng(1))
    expect(offers.map((o) => o.kind)).toEqual(['fest', 'sieg', 'ziel'])
    expect(new Set(offers.map((o) => o.name)).size).toBe(3)
    const [fest, sieg, ziel] = offers
    expect(fest.perMatch).toBeGreaterThan(ziel.perMatch)
    expect(ziel.perMatch).toBeGreaterThan(sieg.perMatch)
    expect(sieg.winBonus).toBeGreaterThan(ziel.winBonus)
    expect(ziel.winBonus).toBeGreaterThan(fest.winBonus)
    expect(ziel.goalBonus).toBeGreaterThan(0)
    expect(fest.goalBonus + sieg.goalBonus).toBe(0)
    // Profis bekommen Konzerne, Amateure Betriebe aus dem Ort
    expect(createSponsorOffers(makeCareer(13, 1), createRng(1)).every((o) => !o.name.includes(' Huber'))).toBe(true)
  })

  it('bei erwartetem Erfolg sind alle Angebote ähnlich viel wert – in jeder Spielklasse', () => {
    for (const [level, pick] of [[1, 0], [3, 5], [5, 0], [8, 10], [10, 3]] as const) {
      const g = makeCareer(14, level, pick)
      const team = user(g)
      const league = userLeague(g)
      const rounds = league.matchdays.length
      const rate = expectedWinRate(g.season.objective, league.teamIds.length)
      const standard = sponsorBase(team, level, rounds) * rounds + winBonus(team) * rounds * rate
      const value = (o: SponsorDeal, wins: number, met: number) => o.perMatch * rounds + o.winBonus * rounds * wins + o.goalBonus * met
      const [fest, sieg, ziel] = createSponsorOffers(g, createRng(2))
      for (const o of [fest, sieg, ziel]) {
        expect(value(o, rate, 0.5) / standard, `L${level} ${o.kind}`).toBeGreaterThan(0.85)
        expect(value(o, rate, 0.5) / standard, `L${level} ${o.kind}`).toBeLessThan(1.15)
      }
      // wer öfter gewinnt als erwartet, fährt mit der Siegprämie besser – wer seltener gewinnt, mit dem Festbetrag
      expect(value(sieg, rate + 0.15, 0)).toBeGreaterThan(value(fest, rate + 0.15, 0))
      expect(value(fest, rate - 0.1, 0)).toBeGreaterThan(value(sieg, rate - 0.1, 0))
      expect(value(ziel, rate, 1)).toBeGreaterThan(value(ziel, rate, 0))
    }
  })

  it('erwartete Siegquote folgt dem Saisonziel', () => {
    expect(expectedWinRate({ targetPlace: 1, label: '' }, 18)).toBeGreaterThan(expectedWinRate({ targetPlace: 15, label: '' }, 18))
    expect(expectedWinRate({ targetPlace: 1, label: '' }, 18)).toBeLessThanOrEqual(0.8)
    expect(expectedWinRate({ targetPlace: 18, label: '' }, 18)).toBeGreaterThanOrEqual(0.15)
  })

  it('zum Karrierestart liegen Angebote vor; wählen geht genau einmal', () => {
    const g = makeCareer(15, 7)
    expect(g.sponsor).toBeNull()
    expect(g.sponsorOffers).toHaveLength(3)
    const r = chooseSponsor(g, 1)
    expect(r.outcome).toBe('angenommen')
    expect(r.state.sponsor).toEqual(g.sponsorOffers[1])
    expect(r.state.sponsorOffers).toEqual([])
    expect(chooseSponsor(r.state, 0).outcome).toBe('fehler')
  })

  it('ohne Wahl unterschreibt der Vorstand vor dem ersten Ligaspiel den Festbetrag', () => {
    const g = playRound(makeCareer(16, 7))
    expect(g.sponsor?.kind).toBe('fest')
    expect(g.news.some((n) => n.text.startsWith('Du hast keinen Hauptsponsor gewählt'))).toBe(true)
    const s = structuredClone(g)
    expect(ensureSponsor(s)).toBeNull()
  })

  it('Sponsorgeld und Siegprämie laufen über den Vertrag', () => {
    const g = chooseSponsor(makeCareer(17, 7), 1).state
    let s = g
    for (let i = 0; i < 6; i++) s = playRound(s)
    const deal = s.sponsor!
    const main = s.ledger.filter((e) => e.text === `Hauptsponsor ${deal.name}`)
    expect(main).toHaveLength(6)
    for (const e of main) expect(e.amount).toBe(deal.perMatch)
    const wins = s.ledger.filter((e) => e.kind === 'praemie' && e.text === `Siegprämie ${deal.name}`)
    for (const e of wins) expect(e.amount).toBe(deal.winBonus)
    expect(s.ledger.some((e) => e.text === 'Siegprämie')).toBe(false)
  })

  it('Zielprämie nur bei erreichtem Saisonziel', () => {
    const g = chooseSponsor(makeCareer(18, 7), 2).state
    const s1 = structuredClone(g)
    expect(payGoalBonus(s1, false)).toBeNull()
    expect(payGoalBonus(s1, true)).toContain('Zielprämie')
    expect(s1.ledger.at(-1)).toMatchObject({ kind: 'sponsor', amount: g.sponsor!.goalBonus })
    const fest = chooseSponsor(makeCareer(18, 7), 0).state
    expect(payGoalBonus(fest, true)).toBeNull()
  })

  it('neue Saison: neue Angebote, alter Vertrag endet', () => {
    const g = finishSeason(chooseSponsor(makeCareer(19, 8), 0).state)
    const next = startNewSeason(g)
    expect(next.sponsor).toBeNull()
    expect(next.sponsorOffers).toHaveLength(3)
  })

  it('kleine Beträge bleiben fein gerundet', () => {
    expect(roundPerMatch(123)).toBe(120)
    expect(roundPerMatch(4321)).toBe(4300)
    expect(roundPerMatch(45_678)).toBe(45_500)
  })
})

describe('Speicherstand', () => {
  it('neue Felder bekommen Standardwerte, kaputte Werte fallen auf', () => {
    const g = chooseSponsor(makeCareer(20, 8), 0).state
    const back = parseSave(serializeSave(g)).state
    expect(back.sponsor).toEqual(g.sponsor)
    const old = structuredClone(g) as Partial<GameState>
    delete old.ticket
    delete old.sponsor
    delete old.sponsorOffers
    delete old.stadiumBuild
    const migrated = parseSave(serializeSave(old as GameState)).state
    expect(migrated.ticket).toBe(NORMAL_TICKET)
    expect(migrated.sponsor).toBeNull()
    expect(migrated.sponsorOffers).toEqual([])
    expect(migrated.stadiumBuild).toBeNull()
    expect(() => parseSave(serializeSave({ ...g, ticket: 7 }))).toThrow()
  })

  it('alte Stände ohne Sponsor spielen mit dem bisherigen Sponsoring weiter', () => {
    const g = { ...makeCareer(21, 8), sponsorOffers: [] }
    const s = playRound(g)
    expect(s.sponsor).toBeNull()
    expect(s.ledger.some((e) => e.text.startsWith('Hauptsponsor'))).toBe(false)
    expect(playMatchday(s).ledger.length).toBeGreaterThan(s.ledger.length)
  })
})

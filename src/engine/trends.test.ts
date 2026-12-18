import { describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import { fansOf, PROTEST_START, recordMood, shiftFans } from './fans'
import { startNewSeason } from './newseason'
import { teamById, userLeague } from './query'
import { leagueTable } from './table'
import { finishSeason, makeCareer, playRound } from './testkit'
import { attendanceTrend, balanceTrend, matchNote, moodTrend, placeTrend, trendOf, trendSummary } from './trends'

const base = makeCareer(5)
let played: GameState = base
for (let i = 0; i < 6; i++) played = playRound(played)

describe('Tabellenplatz', () => {
  it('ein Punkt je gespieltem Spieltag, passend zur Tabelle', () => {
    const t = placeTrend(played)
    const league = userLeague(played)
    expect(t.points.map((p) => p.matchday)).toEqual([1, 2, 3, 4, 5, 6])
    for (const p of t.points) {
      const place = leagueTable(played, league, p.matchday).findIndex((r) => r.teamId === played.userTeamId) + 1
      expect(p.value).toBe(place)
      expect(p.note).toMatch(/^\d+:\d+ (gegen|bei) |spielfrei/)
    }
    expect(t.invert).toBe(true)
    expect(t.domain).toEqual([1, league.teamIds.length])
    expect(t.reference?.value).toBe(played.season.objective.targetPlace)
    expect(t.rounds).toBe(league.matchdays.length)
  })

  it('leer vor dem ersten Spieltag', () => {
    expect(placeTrend(base).points).toEqual([])
    expect(trendSummary(placeTrend(base))).toBeNull()
  })
})

describe('Kontostand', () => {
  it('endet beim aktuellen Kontostand und rechnet die Buchungen zurück', () => {
    const t = balanceTrend(played)
    const balance = teamById(played, played.userTeamId).balance
    const pending = played.ledger.filter((e) => e.season === played.season.number && e.matchday > played.season.played).reduce((s, e) => s + e.amount, 0)
    expect(t.points.map((p) => p.matchday)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(t.points[6].value).toBe(balance - pending)
    // Differenz zweier Punkte = Buchungen dieses Spieltags
    for (let md = 1; md <= 6; md++) {
      const sum = played.ledger.filter((e) => e.season === played.season.number && e.matchday === md).reduce((s, e) => s + e.amount, 0)
      expect(t.points[md].value - t.points[md - 1].value).toBe(sum)
    }
    expect(t.reference?.value).toBe(t.points[0].value)
    expect(t.domain[0]).toBeLessThanOrEqual(0)
  })

  it('eine Buchung nach dem letzten Spieltag verändert den Verlauf nicht', () => {
    const g = structuredClone(played)
    teamById(g, g.userTeamId).balance += 5000
    g.ledger.push({ season: g.season.number, matchday: g.season.played + 1, kind: 'ablöse-ein', amount: 5000, text: 'Verkauf' })
    expect(balanceTrend(g).points).toEqual(balanceTrend(played).points)
  })
})

describe('Zuschauer', () => {
  it('nur Heimspiele der Liga, Bezugslinie = Plätze', () => {
    const t = attendanceTrend(played)
    const league = userLeague(played)
    const homes = league.matchdays.slice(0, 6).filter((md) => md.some((m) => m.homeId === played.userTeamId)).length
    expect(t.points.length).toBe(homes)
    for (const p of t.points) {
      const m = league.matchdays[p.matchday - 1].find((x) => x.homeId === played.userTeamId)!
      expect(p.value).toBe(m.result!.attendance)
      expect(p.note).toContain('gegen')
    }
    const capacity = teamById(played, played.userTeamId).stadium.capacity
    expect(t.reference?.value).toBe(capacity)
    expect(t.domain[1]).toBeGreaterThanOrEqual(capacity)
  })
})

describe('Fanstimmung', () => {
  it('Saisonstart und jeder Ligaspieltag werden mitgeschrieben', () => {
    expect(moodTrend(base).points).toEqual([{ matchday: 0, value: 60, note: 'Saisonstart' }])
    const t = moodTrend(played)
    expect(t.points.map((p) => p.matchday)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(t.points[6].value).toBe(fansOf(played).mood)
    expect(t.reference?.value).toBe(PROTEST_START)
    expect(t.domain).toEqual([0, 100])
  })

  it('derselbe Spieltag wird ersetzt, nicht doppelt gespeichert', () => {
    const g = structuredClone(played)
    shiftFans(g, 10, 'Test')
    recordMood(g, 6)
    const pts = moodTrend(g).points.filter((p) => p.matchday === 6)
    expect(pts).toHaveLength(1)
    expect(pts[0].value).toBe(fansOf(g).mood)
  })

  it('neue Saison beginnt mit Spieltag 0, ältere Saisons werden gekürzt', () => {
    const next = startNewSeason(finishSeason(played))
    const t = moodTrend(next)
    expect(t.points).toEqual([{ matchday: 0, value: fansOf(next).mood, note: 'Saisonstart' }])
    const seasons = new Set((next.fans?.trend ?? []).map((p) => p.season))
    expect([...seasons].every((s) => s >= next.season.number - 1)).toBe(true)
  })

  it('alte Spielstände ohne Verlauf zeigen den aktuellen Stand', () => {
    const g = structuredClone(played)
    g.fans = { ...g.fans!, trend: undefined }
    expect(moodTrend(g).points).toEqual([{ matchday: 6, value: g.fans.mood }])
  })
})

describe('Hilfen', () => {
  it('trendOf wählt den Verlauf, trendSummary findet den besten Wert', () => {
    expect(trendOf(played, 'platz').kind).toBe('platz')
    expect(trendOf(played, 'konto').kind).toBe('konto')
    expect(trendOf(played, 'zuschauer').kind).toBe('zuschauer')
    expect(trendOf(played, 'stimmung').kind).toBe('stimmung')
    const t = placeTrend(played)
    const s = trendSummary(t)!
    expect(s.best.value).toBe(Math.min(...t.points.map((p) => p.value)))
    expect(s.last.matchday).toBe(6)
  })

  it('matchNote aus Sicht des eigenen Vereins', () => {
    const league = userLeague(played)
    const m = league.matchdays[0].find((x) => x.homeId === played.userTeamId || x.awayId === played.userTeamId)!
    const home = m.homeId === played.userTeamId
    const note = matchNote(played, m)!
    const own = home ? m.result!.homeGoals : m.result!.awayGoals
    expect(note.startsWith(`${own}:`)).toBe(true)
    expect(note).toContain(home ? 'gegen' : 'bei')
    expect(matchNote(played, undefined)).toBeUndefined()
  })
})

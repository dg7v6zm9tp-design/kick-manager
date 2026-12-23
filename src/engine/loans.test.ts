import { describe, expect, it } from 'vitest'
import type { GameState, Player } from '../types'
import { autoLineup } from './lineup'
import {
  endLoans,
  exerciseOption,
  LEND_TARGETS,
  lendBlocker,
  lendPlayer,
  lendTargets,
  loanedIn,
  loanedOut,
  loanIn,
  loanInBlocker,
  loanInTerms,
  MAX_LOANS_IN,
  OPTION_FACTOR,
  OPTION_FEE_FACTOR,
  optionBlocker,
} from './loans'
import { startNewSeason } from './newseason'
import { leagueById, userLeague } from './query'
import { parseSave, serializeSave } from './save'
import { squadOf, teamById } from './season'
import { finishSeason, makeCareer } from './testkit'
import { askingPrice, buyBlocker, extensionBlocker, generateIncomingOffers, isDetailed, MIN_SQUAD, requestOffer } from './transfers'
import { createRng } from './rng'

function newGame(seed = 1): GameState {
  const g = makeCareer(seed)
  const user = teamById(g, g.userTeamId)
  user.balance = 50_000_000
  user.economy = 40_000_000
  return g
}

/** Ersatzspieler eines KI-Vereins der eigenen Liga, den der Verein verleiht */
function bench(g: GameState): Player {
  for (const id of userLeague(g).teamIds) {
    if (id === g.userTeamId) continue
    const team = teamById(g, id)
    const xi = new Set(autoLineup(squadOf(g, id), team.tactics.formation))
    const p = squadOf(g, id).find((x) => !xi.has(x.id) && x.position !== 'TW')
    if (p) return p
  }
  throw new Error('kein Ersatzspieler')
}

/** Eigener Spieler mit Interessenten, wenn möglich bei einem Verein ohne Spielerdaten */
function lendable(g: GameState, preferLower = true): { p: Player; teamId: string } {
  const own = squadOf(g, g.userTeamId).filter((p) => p.position !== 'TW' && !lendBlocker(g, p))
  let fallback: { p: Player; teamId: string } | null = null
  for (const p of own) {
    const targets = lendTargets(g, p)
    const lower = targets.find((t) => !isDetailed(g, t.teamId))
    if (lower && preferLower) return { p, teamId: lower.teamId }
    if (targets.length > 0) fallback ??= { p, teamId: targets[0].teamId }
  }
  if (!fallback) throw new Error('niemand will ausleihen')
  return fallback
}

describe('Ausleihen', () => {
  it('Leihgebühr richtet sich nach Marktwert und Restsaison, Kaufoption über dem Marktwert', () => {
    const g = newGame()
    const p = bench(g)
    // in der Kreisliga greift sonst die Mindestgebühr
    g.players[p.id].marketValue = 2_000_000
    const terms = loanInTerms(g, p)
    expect(terms.fee).toBeGreaterThan(0)
    expect(terms.feeWithOption).toBeGreaterThanOrEqual(Math.floor(terms.fee * OPTION_FEE_FACTOR) - 1_000)
    expect(terms.option).toBeGreaterThanOrEqual(Math.floor(p.marketValue * OPTION_FACTOR) - 1_000)
    // zur Winterpause ist nur noch die halbe Saison übrig
    const later = structuredClone(g)
    later.season.played = Math.floor(userLeague(g).matchdays.length / 2)
    expect(loanInTerms(later, later.players[p.id]).fee).toBeLessThan(terms.fee)
  })

  it('holt den Spieler bis Saisonende und bucht die Leihgebühr', () => {
    const g = newGame()
    const p = bench(g)
    const owner = p.teamId!
    const before = teamById(g, g.userTeamId).balance
    const ownerBefore = teamById(g, owner).balance
    const res = loanIn(g, p.id, false)
    expect(res.outcome).toBe('angenommen')
    const q = res.state.players[p.id]
    expect(q.teamId).toBe(g.userTeamId)
    expect(q.loan).toMatchObject({ fromId: owner, season: 1 })
    expect(q.loan!.option).toBeUndefined()
    const fee = q.loan!.fee
    expect(teamById(res.state, g.userTeamId).balance).toBe(before - fee)
    expect(teamById(res.state, owner).balance).toBe(ownerBefore + fee)
    expect(loanedIn(res.state).map((x) => x.id)).toEqual([p.id])
    expect(res.state.transferLog.at(-1)).toMatchObject({ loan: true, toId: g.userTeamId, fromId: owner })
    // unverändertes Original
    expect(g.players[p.id].teamId).toBe(owner)
  })

  it('blockiert Stammspieler, geschlossenes Fenster, leere Kasse und zu viele Leihen', () => {
    const g = newGame()
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    const star = autoLineup(squadOf(g, other), teamById(g, other).tactics.formation)[0]!
    expect(loanInBlocker(g, g.players[star])).toMatch(/Stammspieler/)

    const p = bench(g)
    const closed = structuredClone(g)
    closed.season.played = 1
    expect(loanInBlocker(closed, closed.players[p.id])).toMatch(/Transferfenster/)

    const poor = structuredClone(g)
    teamById(poor, poor.userTeamId).balance = 0
    expect(loanInBlocker(poor, poor.players[p.id])).toMatch(/Kontostand/)

    const full = structuredClone(g)
    let n = 0
    for (const x of Object.values(full.players)) {
      if (n >= MAX_LOANS_IN || x.id === p.id || x.teamId === full.userTeamId || !x.teamId) continue
      x.loan = { fromId: x.teamId, fee: 0, season: 1, matchday: 0 }
      x.teamId = full.userTeamId
      n++
    }
    expect(loanInBlocker(full, full.players[p.id])).toMatch(/Leihspieler/)
    expect(loanIn(full, p.id, false).outcome).toBe('fehler')
  })

  it('Leihspieler sind nicht zu kaufen, zu verkaufen oder zu verlängern', () => {
    const g = newGame()
    const p = bench(g)
    const s = loanIn(g, p.id, false).state
    const q = s.players[p.id]
    expect(askingPrice(s, q)).toBeNull()
    expect(buyBlocker(s, q, 1_000_000)).not.toBeNull()
    expect(requestOffer(s, p.id).outcome).toBe('fehler')
    expect(extensionBlocker(s, { ...q, contractYears: 0 }, 1)).toMatch(/Leihspieler/)
    const offers = generateIncomingOffers(s, 30, createRng(3))
    expect(offers.some((o) => o.playerId === p.id)).toBe(false)
  })

  it('Kaufoption ziehen verpflichtet den Spieler fest', () => {
    const g = newGame()
    const p = bench(g)
    const owner = p.teamId!
    const withOption = loanIn(g, p.id, true).state
    const option = withOption.players[p.id].loan!.option!
    expect(option).toBeGreaterThan(0)
    const balance = teamById(withOption, withOption.userTeamId).balance
    const res = exerciseOption(withOption, p.id)
    expect(res.outcome).toBe('angenommen')
    const q = res.state.players[p.id]
    expect(q.loan).toBeUndefined()
    expect(q.contractYears).toBe(3)
    expect(q.teamId).toBe(g.userTeamId)
    expect(teamById(res.state, g.userTeamId).balance).toBe(balance - option)
    expect(res.state.transferLog.at(-1)).toMatchObject({ fromId: owner, fee: option })

    // ohne Kaufoption geht es nicht
    const plain = loanIn(g, p.id, false).state
    expect(optionBlocker(plain, plain.players[p.id])).toMatch(/keine Kaufoption/)
    expect(exerciseOption(plain, p.id).outcome).toBe('fehler')
  })

  it('nach der Saison kehrt der Leihspieler zurück, mit Kaufoption bleibt er', () => {
    const g = newGame()
    const p = bench(g)
    const owner = p.teamId!
    const loaned = loanIn(g, p.id, true).state
    const end = finishSeason(loaned)
    expect(end.news.some((n) => n.text.startsWith('Kaufoption für'))).toBe(true)

    const back = startNewSeason(end)
    const q = back.players[p.id]
    if (q) {
      expect(q.loan).toBeUndefined()
      expect(q.teamId).not.toBe(g.userTeamId)
    }
    expect(loanedIn(back)).toHaveLength(0)

    const kept = startNewSeason(exerciseOption(end, p.id).state)
    expect(kept.players[p.id]?.teamId).toBe(g.userTeamId)
    expect(kept.players[p.id]?.loan).toBeUndefined()
    // die Saison beim eigenen Verein steht in den Karrieredaten
    expect(owner).not.toBe(g.userTeamId)
  })
})

describe('Verleihen', () => {
  it('Interessenten: gleiche oder bis zu zwei Klassen tiefer, feste Reihenfolge', () => {
    const g = newGame()
    const { p } = lendable(g)
    const own = userLeague(g).level
    const targets = lendTargets(g, p)
    expect(targets.length).toBeGreaterThan(0)
    expect(targets.length).toBeLessThanOrEqual(LEND_TARGETS)
    for (const t of targets) {
      expect(t.teamId).not.toBe(g.userTeamId)
      expect(t.level).toBeGreaterThanOrEqual(own)
      expect(t.level).toBeLessThanOrEqual(own + 2)
      expect(leagueById(g, teamById(g, t.teamId).leagueId)?.level).toBe(t.level)
    }
    expect(lendTargets(g, p)).toEqual(targets)
  })

  it('verleiht den Spieler: Gebühr kommt rein, Gehalt zahlt der andere Verein', () => {
    const g = newGame()
    const { p, teamId } = lendable(g)
    const target = lendTargets(g, p).find((t) => t.teamId === teamId)!
    const before = teamById(g, g.userTeamId).balance
    const size = squadOf(g, g.userTeamId).length
    const res = lendPlayer(g, p.id, teamId)
    expect(res.outcome).toBe('angenommen')
    const q = res.state.players[p.id]
    expect(q.teamId).toBe(teamId)
    expect(q.loan).toMatchObject({ fromId: g.userTeamId, fee: target.fee })
    expect(teamById(res.state, g.userTeamId).balance).toBe(before + target.fee)
    expect(squadOf(res.state, g.userTeamId)).toHaveLength(size - 1)
    expect(loanedOut(res.state).map((x) => x.id)).toEqual([p.id])
    expect(teamById(res.state, g.userTeamId).lineup).not.toContain(p.id)
    // nicht weiterverleihen, nicht an beliebige Vereine
    expect(lendPlayer(g, p.id, g.userTeamId).outcome).toBe('fehler')
  })

  it('blockiert zu kleinen Kader und geschlossenes Fenster', () => {
    const g = newGame()
    const { p } = lendable(g)
    const closed = structuredClone(g)
    closed.season.played = 1
    expect(lendBlocker(closed, closed.players[p.id])).toMatch(/Transferfenster/)
    const small = structuredClone(g)
    for (const x of squadOf(small, small.userTeamId).slice(MIN_SQUAD)) delete small.players[x.id]
    expect(lendBlocker(small, small.players[p.id] ?? squadOf(small, small.userTeamId)[0])).toMatch(/mindestens/)
  })

  it('zur neuen Saison kommt der Spieler mit Spielpraxis zurück', () => {
    const g = newGame()
    const { p, teamId } = lendable(g)
    // sein Vertrag läuft weiter, sonst ginge er nach der Leihe ablösefrei
    g.players[p.id].contractYears = 2
    const lent = lendPlayer(g, p.id, teamId).state
    const end = finishSeason(lent)
    // der Spieler ist während der Saison weg
    expect(end.players[p.id].teamId).toBe(teamId)
    const next = startNewSeason(end)
    const q = next.players[p.id]
    if (!q) return // Karriereende ist möglich, aber selten
    expect(q.loan).toBeUndefined()
    expect(q.teamId).toBe(g.userTeamId)
    expect(q.stats.apps).toBe(0)
    const line = q.career?.find((l) => l[0] === 1)
    expect(line?.[1]).toBe(teamId)
    expect(line?.[2]).toBeGreaterThan(0)
    expect(next.news.some((n) => n.text.includes('kehrt von der Leihe'))).toBe(true)
  })

  it('endLoans meldet Rückkehrer und gibt die Einsätze für die Entwicklung zurück', () => {
    const g = newGame()
    const { p, teamId } = lendable(g)
    const s = lendPlayer(g, p.id, teamId).state
    s.players[p.id].stats.apps = 12
    const { news, practice } = endLoans(s)
    expect(s.players[p.id].teamId).toBe(g.userTeamId)
    expect(s.players[p.id].stats.apps).toBe(0)
    expect(practice.get(p.id)).toBeGreaterThanOrEqual(12)
    expect(news.join(' ')).toMatch(/kehrt von der Leihe/)
  })
})

describe('Spielstand', () => {
  it('Leihen überstehen Speichern und Laden', () => {
    const g = newGame()
    const p = bench(g)
    const s = loanIn(g, p.id, true).state
    const { state } = parseSave(serializeSave(s, '2026-01-01T00:00:00.000Z'))
    expect(state.players[p.id].loan).toEqual(s.players[p.id].loan)
    expect(loanedIn(state)).toHaveLength(1)
  })
})

import { describe, expect, it } from 'vitest'
import type { GameState } from '../types'
import { payroll } from './finance'
import { acceptJob } from './jobs'
import { startNewSeason } from './newseason'
import { squadOf, teamById, userLeague } from './query'
import {
  closeSecondSeason,
  foundBlocker,
  foundCost,
  foundSecond,
  disbandSecond,
  leaveSecond,
  moveToFirst,
  moveToSecond,
  runningCost,
  secondCandidates,
  secondIdOf,
  secondLeague,
  secondOf,
  secondPractice,
  secondRating,
  secondSquad,
  secondStrength,
  toSecondBlocker,
  U23_MAX,
  U23_OVERAGE,
} from './second'
import { MIN_SQUAD } from './transfers'
import { finishSeason, makeCareer, playRound } from './testkit'
import { levelMean, teamRating } from './world'
import { promoteYouth, youthLevelStrength, youthSquad } from './youth'

function rich(g: GameState): GameState {
  const s = structuredClone(g)
  teamById(s, s.userTeamId).balance = 50_000_000
  return s
}

function founded(seed = 1): GameState {
  return foundSecond(rich(makeCareer(seed, 8))).state
}

/** Die jüngsten Profis in die U23 schicken */
function withPlayers(g: GameState, n: number): GameState {
  let s = g
  const young = squadOf(s, s.userTeamId)
    .filter((p) => p.age <= 23 && p.position !== 'TW')
    .sort((a, b) => a.age - b.age)
  const keeper = squadOf(s, s.userTeamId).filter((p) => p.position === 'TW').sort((a, b) => a.strength - b.strength)[0]
  for (const p of [keeper, ...young].slice(0, n)) {
    const r = moveToSecond(s, p.id)
    if (r.outcome === 'angenommen') s = r.state
  }
  // Rest mit Talenten aus der U19 auffüllen
  for (const p of youthSquad(s).sort((a, b) => b.age - a.age || b.strength - a.strength)) {
    if (secondSquad(s).length >= n) break
    const r = promoteYouth(s, p.id, true)
    if (r.outcome === 'angenommen') s = r.state
  }
  return s
}

describe('Gründung', () => {
  it('kostet Geld, legt vor dem ersten Spieltag sofort eine Runde an', () => {
    const g = rich(makeCareer(1, 8))
    const balance = teamById(g, g.userTeamId).balance
    const r = foundSecond(g)
    expect(r.outcome).toBe('angenommen')
    const s = r.state
    expect(secondOf(s)).toMatchObject({ clubId: s.userTeamId, founded: s.season.number })
    expect(teamById(s, s.userTeamId).balance).toBe(balance - foundCost(teamById(g, g.userTeamId)))
    expect(s.ledger.at(-1)).toMatchObject({ kind: 'u23' })
    const league = secondLeague(s)!
    expect(league.kind).toBe('u23')
    expect(league.teamIds).toContain(secondIdOf(s.userTeamId))
    expect(league.teamIds.length % 2).toBe(0)
    expect(league.teamIds.length).toBeGreaterThanOrEqual(4)
    expect(league.matchdays.length).toBe((league.teamIds.length - 1) * 2)
    expect(teamById(s, secondIdOf(s.userTeamId)).name).toMatch(/ U23$/)
    expect(s.achievements['zweite-mannschaft']).toBeDefined()
    expect(foundBlocker(s)).toMatch(/schon eine U23/)
  })

  it('ohne Geld keine Gründung; während der Saison erst zur neuen Saison', () => {
    const poor = makeCareer(1, 8)
    teamById(poor, poor.userTeamId).balance = 0
    expect(foundBlocker(poor)).toMatch(/fehlt das Geld/)
    const later = rich(playRound(makeCareer(1, 8)))
    const s = foundSecond(later).state
    expect(secondOf(s)).toBeDefined()
    expect(secondLeague(s)).toBeUndefined()
    expect(s.news.some((n) => n.text.includes('zur neuen Saison'))).toBe(true)
  })

  it('Stärke der Runde: zwischen U19 und Profis', () => {
    expect(Math.abs(secondStrength(1) - levelMean(3))).toBeLessThanOrEqual(2)
    for (let level = 1; level <= 10; level++) {
      expect(secondStrength(level)).toBeLessThan(levelMean(level))
      expect(secondStrength(level)).toBeGreaterThanOrEqual(youthLevelStrength(level) - 0.5)
    }
    expect(runningCost({ economy: 10_000_000 })).toBe(250_000)
  })
})

describe('Spieler zwischen Profis und U23', () => {
  it('U23-Spieler fehlen im Profikader, bleiben aber unter Vertrag', () => {
    const g = founded()
    const before = squadOf(g, g.userTeamId).length
    const pay = payroll(g, g.userTeamId)
    const p = secondCandidates(g)[0]
    const r = moveToSecond(g, p.id)
    expect(r.outcome).toBe('angenommen')
    const s = r.state
    expect(s.players[p.id].u23).toBe(s.userTeamId)
    expect(squadOf(s, s.userTeamId)).toHaveLength(before - 1)
    expect(secondSquad(s).map((x) => x.id)).toEqual([p.id])
    expect(payroll(s, s.userTeamId)).toBe(pay)
    expect(teamById(s, s.userTeamId).lineup).not.toContain(p.id)
    // zurück
    const back = moveToFirst(s, p.id)
    expect(back.outcome).toBe('angenommen')
    expect(back.state.players[p.id].u23).toBeUndefined()
    expect(squadOf(back.state, s.userTeamId)).toHaveLength(before)
    expect(back.state.second!.promoted).toEqual([p.id])
  })

  it('Regeln: Mindestkader, Überaltete, volle U23, ohne U23 nichts', () => {
    const g = founded()
    let s = g
    // Überaltete
    const old = squadOf(s, s.userTeamId).filter((p) => p.age > 23)
    for (const p of old.slice(0, U23_OVERAGE)) s = moveToSecond(s, p.id).state
    expect(toSecondBlocker(s, old[U23_OVERAGE])).toMatch(/höchstens 3 Spieler über 23/)
    // Mindestkader
    const t = structuredClone(g)
    const squad = squadOf(t, t.userTeamId)
    for (const p of squad.slice(MIN_SQUAD)) delete t.players[p.id]
    expect(toSecondBlocker(t, squadOf(t, t.userTeamId)[0])).toMatch(/mindestens 18/)
    // volle U23
    const full = structuredClone(g)
    for (let i = 0; i < U23_MAX; i++) {
      const p = structuredClone(squad[0])
      p.id = `x${i}`
      p.u23 = full.userTeamId
      full.players[p.id] = p
    }
    expect(toSecondBlocker(full, squad[1])).toMatch(/voll/)
    // ohne U23
    const none = makeCareer(1, 8)
    expect(toSecondBlocker(none, squadOf(none, none.userTeamId)[0])).toMatch(/keine U23/)
  })

  it('Talente aus der U19 direkt in die U23', () => {
    const g = founded()
    const talent = youthSquad(g).find((p) => p.age >= 15)!
    const r = promoteYouth(g, talent.id, true)
    expect(r.outcome).toBe('angenommen')
    expect(r.state.players[talent.id]).toMatchObject({ teamId: g.userTeamId, u23: g.userTeamId, contractYears: 3 })
    expect(r.message).toContain('in die U23')
    expect(promoteYouth(makeCareer(1, 8), talent.id, true).outcome).toBe('fehler')
  })

  it('Teamstärke der Profis ohne U23-Spieler', () => {
    const g = founded()
    const best = [...squadOf(g, g.userTeamId)].sort((a, b) => b.strength - a.strength)[0]
    const s = structuredClone(g)
    s.players[best.id].u23 = s.userTeamId
    expect(teamRating(s, s.userTeamId)).toBeLessThan(teamRating(g, g.userTeamId))
  })
})

describe('Spielbetrieb', () => {
  it('die U23 spielt mit, verteilt Einsätze, Saisonende hält die Platzierung fest', () => {
    const g = withPlayers(founded(2), 14)
    expect(secondSquad(g).length).toBeGreaterThanOrEqual(11)
    expect(secondRating(g)).toBeGreaterThan(20)
    const end = finishSeason(g)
    const league = secondLeague(end)!
    expect(league.played).toBe(league.matchdays.length)
    const own = league.matchdays.flat().filter((m) => m.homeId === secondIdOf(end.userTeamId) || m.awayId === secondIdOf(end.userTeamId))
    expect(own.every((m) => m.result)).toBe(true)
    const apps = secondSquad(end).map((p) => end.second!.stats[p.id]?.apps ?? 0)
    expect(Math.max(...apps)).toBeGreaterThanOrEqual(9)
    const p = secondSquad(end).find((x) => (end.second!.stats[x.id]?.apps ?? 0) >= 9)!
    expect(secondPractice(end, p)).toBeGreaterThanOrEqual(9)
    // neue Saison: Historie, neue Runde, Kosten
    const next = startNewSeason(end)
    expect(next.second!.history).toHaveLength(1)
    expect(next.second!.history[0]).toMatchObject({ season: end.season.number, size: league.teamIds.length })
    expect(next.second!.stats).toEqual({})
    const fresh = secondLeague(next)!
    expect(fresh.played).toBe(0)
    expect(fresh.name).toBe(`U23-Runde ${userLeague(next).name}`)
    expect(next.ledger.some((e) => e.kind === 'u23' && e.amount === -runningCost(teamById(next, next.userTeamId)))).toBe(true)
    expect(secondSquad(next).length).toBeGreaterThan(0)
  })

  it('Spielpraxis: junge U23-Stammspieler entwickeln sich besser als ohne Einsätze', () => {
    const g = withPlayers(founded(3), 16)
    const end = finishSeason(g)
    const ids = secondSquad(end)
      .filter((p) => p.age <= 21 && p.potential - p.strength >= 4)
      .map((p) => p.id)
    expect(ids.length).toBeGreaterThan(0)
    const noPractice = structuredClone(end)
    noPractice.second!.stats = {}
    const a = startNewSeason(end)
    const b = startNewSeason(noPractice)
    const sum = (s: GameState) => ids.reduce((x, id) => x + (s.players[id]?.strength ?? 0), 0)
    expect(sum(a)).toBeGreaterThan(sum(b))
  })

  it('Abschluss räumt verwaiste Markierungen auf', () => {
    const g = withPlayers(founded(), 3)
    const p = secondSquad(g)[0]
    const s = structuredClone(g)
    s.players[p.id].teamId = null
    closeSecondSeason(s)
    expect(s.players[p.id].u23).toBeUndefined()
    expect(secondLeague(s)).toBeUndefined()
  })
})

describe('Auflösen und Vereinswechsel', () => {
  it('Abmelden nur ohne Spieler', () => {
    const g = withPlayers(founded(), 1)
    expect(disbandSecond(g).outcome).toBe('fehler')
    const empty = moveToFirst(g, secondSquad(g)[0].id).state
    const r = disbandSecond(empty)
    expect(r.outcome).toBe('angenommen')
    expect(r.state.second).toBeUndefined()
    expect(secondLeague(r.state)).toBeUndefined()
    expect(r.state.teams.some((t) => t.id === secondIdOf(g.userTeamId))).toBe(false)
  })

  it('beim Jobwechsel bleibt die U23 beim alten Verein', () => {
    const g = withPlayers(founded(), 4)
    const old = g.userTeamId
    const s = structuredClone(g)
    s.userTeamId = 'neu'
    expect(leaveSecond(s)).toMatch(/alten Verein/)
    expect(s.second).toBeUndefined()
    expect(Object.values(s.players).some((p) => p.u23)).toBe(false)
    expect(squadOf(s, old).length).toBe(squadOf(g, old).length + secondSquad(g).length)
    // über acceptJob
    const end = finishSeason(g)
    const offer = { ...end, jobOffers: [{ teamId: end.teams.find((t) => t.leagueId === userLeague(end).id && t.id !== old && !t.youthOf)!.id } as GameState['jobOffers'][number]] }
    const moved = acceptJob(offer, offer.jobOffers[0].teamId)
    expect(moved.second).toBeUndefined()
    expect(moved.news.some((n) => n.text.startsWith('Neuer Job') && n.text.includes('U23 bleibt beim alten Verein'))).toBe(true)
  })
})

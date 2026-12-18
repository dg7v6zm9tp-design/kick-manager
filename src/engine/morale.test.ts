import { describe, expect, it } from 'vitest'
import { acceptJob } from './jobs'
import { effectiveStrength, moraleFactor } from './lineup'
import { createMatch, sideRatings } from './match'
import {
  applyMatchMorale,
  changeMorale,
  clearForeign,
  MORALE_DEFAULT,
  moraleLevel,
  moraleOf,
  NEW_SIGNING,
  SETTLED,
  settleMorale,
  squadRoles,
  teamMorale,
  unhappyPlayers,
  WANTS_OUT,
} from './morale'
import { squadOf, teamById, userLeague } from './query'
import { makeCareer, makePlayer, makeSide, makeSquad, playRound } from './testkit'
import { movePlayer } from './transfers'
import type { GameState } from '../types'

function ownSquad(g: GameState) {
  return squadOf(g, g.userTeamId)
}

describe('Moral', () => {
  it('fehlt = 60, Stufen und Stärkefaktor', () => {
    const p = makePlayer('ZM', 60, 'x')
    expect(moraleOf(p)).toBe(MORALE_DEFAULT)
    expect(moraleLevel(90).label).toBe('sehr zufrieden')
    expect(moraleLevel(60).label).toBe('zufrieden')
    expect(moraleLevel(40).label).toBe('unzufrieden')
    expect(moraleLevel(10).label).toBe('frustriert')
    expect(moraleFactor(60)).toBe(1)
    expect(moraleFactor(100)).toBeCloseTo(1.02)
    expect(moraleFactor(0)).toBeCloseTo(0.97)
    const happy = makePlayer('ZM', 60, 'x', { morale: 100 })
    const sad = makePlayer('ZM', 60, 'x', { morale: 0 })
    expect(effectiveStrength(happy, 'ZM')).toBeGreaterThan(effectiveStrength(p, 'ZM'))
    expect(effectiveStrength(sad, 'ZM')).toBeLessThan(effectiveStrength(p, 'ZM'))
  })

  it('wirkt in der Match-Engine auf die Mannschaftsstärke', () => {
    const base = makeSquad('h', 60)
    const happy = base.map((p) => ({ ...p, morale: 100 }))
    const away = makeSquad('a', 60)
    const r0 = sideRatings(createMatch(makeSide('h', base), makeSide('a', away), 1), 'home')
    const r1 = sideRatings(createMatch(makeSide('h', happy), makeSide('a', away), 1), 'home')
    expect(r1.mid).toBeGreaterThan(r0.mid)
    expect(r1.mid / r0.mid).toBeCloseTo(1.02, 2)
  })

  it('Rollen im Kader nach Stärke im Mannschaftsteil', () => {
    const g = makeCareer(3)
    const roles = squadRoles(g, g.userTeamId)
    const squad = ownSquad(g)
    const keepers = squad.filter((p) => p.position === 'TW').sort((a, b) => b.strength - a.strength)
    expect(roles[keepers[0].id]).toBe('stamm')
    if (keepers[1]) expect(roles[keepers[1].id]).toBe('rotation')
    const counts = { stamm: 0, rotation: 0, reserve: 0 }
    for (const p of squad) counts[roles[p.id]]++
    expect(counts.stamm).toBe(11)
    expect(counts.rotation + counts.reserve).toBe(squad.length - 11)
  })

  it('Stammspieler ohne Einsatz werden unzufrieden, Ergänzungsspieler mit Einsatz glücklich', () => {
    const g = makeCareer(4)
    const roles = squadRoles(g, g.userTeamId)
    const squad = ownSquad(g)
    const star = squad.find((p) => roles[p.id] === 'stamm')!
    const reserve = squad.find((p) => roles[p.id] === 'reserve' && p.age > 20)!
    for (let i = 0; i < 4; i++) applyMatchMorale(g, { minutes: { [reserve.id]: 90 }, grades: {}, outcome: 'U' })
    expect(moraleOf(g.players[star.id])).toBeLessThan(45)
    expect(moraleOf(g.players[reserve.id])).toBeGreaterThan(70)
  })

  it('Siege heben, Niederlagen senken die Stimmung', () => {
    const win = makeCareer(5)
    const loss = structuredClone(win)
    const minutes = Object.fromEntries(win.teams.find((t) => t.id === win.userTeamId)!.lineup.filter(Boolean).map((id) => [id!, 90]))
    applyMatchMorale(win, { minutes, grades: {}, outcome: 'S' })
    applyMatchMorale(loss, { minutes, grades: {}, outcome: 'N' })
    expect(teamMorale(win, win.userTeamId)).toBeGreaterThan(teamMorale(loss, loss.userTeamId))
  })

  it('Wechselbitte unter 25, Rückzug ab 40 – jeweils mit Meldung', () => {
    const g = makeCareer(6)
    const p = ownSquad(g)[0]
    const news = g.news.length
    changeMorale(g, p, WANTS_OUT - MORALE_DEFAULT - 1)
    expect(p.wantsOut).toBe(true)
    expect(g.news.length).toBe(news + 1)
    expect(unhappyPlayers(g)[0].id).toBe(p.id)
    changeMorale(g, p, SETTLED - moraleOf(p))
    expect(p.wantsOut).toBeUndefined()
    expect(g.news.length).toBe(news + 2)
  })

  it('Pausen glätten die Stimmung, fremde Spieler haben keine Moral', () => {
    const g = makeCareer(7)
    const p = ownSquad(g)[0]
    p.morale = 20
    p.wantsOut = true
    settleMorale(g, 0.5)
    expect(p.morale).toBe(40)
    expect(p.wantsOut).toBeUndefined()
    const other = Object.values(g.players).find((x) => x.teamId && x.teamId !== g.userTeamId)!
    other.morale = 10
    clearForeign(g)
    expect(other.morale).toBeUndefined()
  })

  it('Neuzugänge starten gut gelaunt, Abgänge verlieren ihre Moral', () => {
    const g = makeCareer(8)
    const league = userLeague(g)
    const otherTeam = league.teamIds.find((id) => id !== g.userTeamId)!
    const buy = squadOf(g, otherTeam)[0]
    movePlayer(g, buy.id, g.userTeamId, 0)
    expect(g.players[buy.id].morale).toBe(NEW_SIGNING)
    const sell = ownSquad(g).find((p) => p.id !== buy.id)!
    sell.morale = 30
    movePlayer(g, sell.id, otherTeam, 0)
    expect(g.players[sell.id].morale).toBeUndefined()
  })

  it('wird nach jedem Ligaspieltag für den eigenen Kader berechnet', () => {
    let g = makeCareer(9)
    for (let i = 0; i < 3; i++) g = playRound(g)
    const squad = ownSquad(g)
    expect(squad.some((p) => p.morale !== undefined)).toBe(true)
    const foreign = Object.values(g.players).filter((p) => p.teamId !== g.userTeamId)
    expect(foreign.every((p) => p.morale === undefined)).toBe(true)
  })

  it('Jobwechsel löscht die Moral des alten Kaders', () => {
    const g = makeCareer(10)
    for (const p of ownSquad(g)) p.morale = 30
    g.seasonEnded = true
    const target = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    g.jobOffers = [{ teamId: target, text: '' }]
    const next = acceptJob(g, target)
    expect(Object.values(next.players).every((p) => p.teamId === next.userTeamId || p.morale === undefined)).toBe(true)
    expect(teamById(next, next.userTeamId).id).toBe(target)
  })
})

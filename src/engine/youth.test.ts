import { describe, expect, it } from 'vitest'
import { createIdSource } from './generator'
import { startNewSeason } from './newseason'
import { createRng } from './rng'
import { playMatchday, squadOf, teamById, topScorers } from './season'
import { finishSeason, makeCareer } from './testkit'
import { askingPrice, MAX_SQUAD } from './transfers'
import {
  clubBaseName,
  createYouthPlayer,
  leavingYouth,
  promoteYouth,
  releaseYouth,
  setYouthScout,
  YOUTH_LEAGUE_SIZE,
  YOUTH_MAX_AGE,
  youthIdOf,
  youthLeague,
  youthLeagueName,
  youthLevelStrength,
  youthScoutFee,
  youthSquad,
  youthTeam,
} from './youth'

describe('U19 und Jugendliga', () => {
  it('zum Karrierestart gibt es eine U19 mit 15- bis 18-Jährigen in einer eigenen Liga', () => {
    const g = makeCareer(1, 8)
    const team = youthTeam(g)!
    expect(team.id).toBe(youthIdOf(g.userTeamId))
    expect(team.youthOf).toBe(g.userTeamId)
    const squad = youthSquad(g)
    expect(squad.length).toBe(18)
    for (const p of squad) {
      expect(p.age).toBeGreaterThanOrEqual(15)
      expect(p.age).toBeLessThanOrEqual(YOUTH_MAX_AGE)
      expect(p.potential).toBeGreaterThanOrEqual(p.strength)
    }
    expect(squad.filter((p) => p.position === 'TW').length).toBeGreaterThanOrEqual(2)
    const league = youthLeague(g)!
    expect(league.kind).toBe('jugend')
    expect(league.teamIds).toHaveLength(YOUTH_LEAGUE_SIZE)
    expect(league.matchdays).toHaveLength(2 * (YOUTH_LEAGUE_SIZE - 1))
    expect(league.name).toBe(youthLeagueName(8))
    // U19-Spieler gehören nicht zum Kader der ersten Mannschaft
    expect(squadOf(g, g.userTeamId).some((p) => p.age < 17)).toBe(false)
  })

  it('die U19 gehört zum Verein, nicht zur zweiten Mannschaft; jeder Ort nur einmal', () => {
    expect(clubBaseName('TV Garmisch-Partenkirchen II')).toBe('TV Garmisch-Partenkirchen')
    expect(clubBaseName('FC Bayern München II')).toBe('FC Bayern München')
    expect(clubBaseName('SV Iffeldorf')).toBe('SV Iffeldorf')
    let reserves = 0
    for (let seed = 1; seed <= 3; seed++) {
      for (let pick = 0; pick < 14; pick++) {
        const g = makeCareer(seed, 10, pick)
        if (/ II+$/.test(teamById(g, g.userTeamId).name)) reserves++
        const team = youthTeam(g)!
        expect(team.name.endsWith(' U19')).toBe(true)
        expect(team.name).not.toMatch(/ II+ U19$/)
        const names = youthLeague(g)!.teamIds.map((id) => teamById(g, id).shortName)
        expect(new Set(names).size).toBe(names.length)
        for (const n of names) expect(n).not.toMatch(/ II+$/)
      }
    }
    // mindestens ein eigener Verein war eine zweite Mannschaft
    expect(reserves).toBeGreaterThan(0)
  })

  it('Jugendligen heißen je nach Klasse anders', () => {
    expect(youthLeagueName(1)).toBe('A-Junioren-Bundesliga')
    expect(youthLeagueName(3)).toBe('A-Junioren-Regionalliga')
    expect(youthLeagueName(4)).toBe('A-Junioren-Bayernliga')
    expect(youthLeagueName(4, 'wf')).toBe('A-Junioren-Westfalenliga')
    expect(youthLeagueName(10)).toBe('A-Junioren-Kreisliga')
  })

  it('Profi-Talente sind stärker als Talente vom Dorf', () => {
    expect(youthLevelStrength(1)).toBeGreaterThan(youthLevelStrength(5))
    expect(youthLevelStrength(5)).toBeGreaterThan(youthLevelStrength(10))
    const rng = createRng(3)
    const ids = createIdSource()
    const avg = (scout: number) => {
      let sum = 0
      for (let i = 0; i < 200; i++) sum += createYouthPlayer(rng, ids, 'y', 6, 15, 'ZM', scout).potential
      return sum / 200
    }
    // besseres Scouting, mehr Potenzial
    expect(avg(3)).toBeGreaterThan(avg(0) + 3)
  })

  it('die Jugendliga läuft mit, Tore und Einsätze werden verteilt', () => {
    let g = makeCareer(2, 8)
    for (let i = 0; i < 10; i++) g = playMatchday(g)
    const league = youthLeague(g)!
    expect(league.played).toBeGreaterThan(0)
    const own = league.matchdays.flat().filter((m) => m.result && (m.homeId === youthTeam(g)!.id || m.awayId === youthTeam(g)!.id))
    expect(own.length).toBe(league.played)
    const squad = youthSquad(g)
    const goals = squad.reduce((s, p) => s + p.stats.goals, 0)
    const scored = own.reduce((s, m) => s + (m.homeId === youthTeam(g)!.id ? m.result!.homeGoals : m.result!.awayGoals), 0)
    expect(goals).toBe(scored)
    expect(squad.some((p) => p.stats.apps > 0)).toBe(true)
    // U19-Tore zählen nicht für die Torjägerliste der ersten Mannschaft
    const youthIds = new Set(squad.map((p) => p.id))
    expect(topScorers(g).some((r) => youthIds.has(r.player.id))).toBe(false)
  })

  it('U19-Spieler stehen nicht auf dem Transfermarkt', () => {
    const g = makeCareer(1, 8)
    expect(askingPrice(g, youthSquad(g)[0])).toBeNull()
  })
})

describe('Hochziehen und Freigeben', () => {
  it('zieht einen Spieler mit Profivertrag in den Kader', () => {
    const g = makeCareer(1, 8)
    const p = youthSquad(g)[0]
    const r = promoteYouth(g, p.id)
    expect(r.outcome).toBe('angenommen')
    const q = r.state.players[p.id]
    expect(q.teamId).toBe(g.userTeamId)
    expect(q.contractYears).toBe(3)
    expect(q.salary).toBeGreaterThan(0)
    expect(q.shirt).toBeGreaterThan(0)
    expect(q.stats.goals).toBe(0)
    expect(youthSquad(r.state)).toHaveLength(youthSquad(g).length - 1)
  })

  it('nicht bei vollem Kader', () => {
    const g = structuredClone(makeCareer(1, 8))
    const extra = youthSquad(g).slice(0, MAX_SQUAD - squadOf(g, g.userTeamId).length)
    let s = g
    for (const p of extra) s = promoteYouth(s, p.id).state
    expect(squadOf(s, s.userTeamId)).toHaveLength(MAX_SQUAD)
    const r = promoteYouth(s, youthSquad(s)[0].id)
    expect(r.outcome).toBe('fehler')
    expect(r.state).toBe(s)
  })

  it('freigeben entfernt den Spieler, aber die U19 behält mindestens 13', () => {
    let g = makeCareer(1, 8)
    const first = youthSquad(g)[0]
    g = releaseYouth(g, first.id).state
    expect(g.players[first.id]).toBeUndefined()
    while (youthSquad(g).length > 13) g = releaseYouth(g, youthSquad(g)[0].id).state
    expect(releaseYouth(g, youthSquad(g)[0].id).outcome).toBe('fehler')
  })
})

describe('Saisonwechsel der U19', () => {
  it('Zu alte gehen, neue Talente kommen, Gegner werden neu bestimmt', { timeout: 30000 }, () => {
    const g = finishSeason(makeCareer(3, 9))
    const old = leavingYouth(g)
    expect(old.length).toBeGreaterThan(0)
    // einen hochziehen, die anderen gehen
    const kept = old[0]
    const s = promoteYouth(g, kept.id).state
    const next = startNewSeason(s)
    expect(next.players[kept.id].teamId).toBe(next.userTeamId)
    for (const p of old.slice(1)) expect(next.players[p.id]).toBeUndefined()
    const squad = youthSquad(next)
    for (const p of squad) expect(p.age).toBeLessThanOrEqual(YOUTH_MAX_AGE)
    expect(squad.filter((p) => p.age <= 16 && !g.players[p.id]).length).toBeGreaterThanOrEqual(4)
    for (const p of squad) expect(p.stats.apps).toBe(0)
    const league = youthLeague(next)!
    expect(league.played).toBe(0)
    expect(league.teamIds).toHaveLength(YOUTH_LEAGUE_SIZE)
    // nur ein Jugendliga-Satz an Teams
    expect(next.teams.filter((t) => t.youthOf)).toHaveLength(YOUTH_LEAGUE_SIZE)
  })
})

describe('Jugendscouting', () => {
  it('Ausbau kostet die Differenz, Rückbau spart erst nächste Saison', () => {
    const g = structuredClone(makeCareer(1, 6))
    const team = teamById(g, g.userTeamId)
    team.balance = 10_000_000
    const r1 = setYouthScout(g, 2)
    expect(r1.outcome).toBe('angenommen')
    const paid1 = g.teams.find((t) => t.id === g.userTeamId)!.balance - teamById(r1.state, g.userTeamId).balance
    expect(paid1).toBe(youthScoutFee(team, 2))
    const r2 = setYouthScout(r1.state, 3)
    const paid2 = teamById(r1.state, g.userTeamId).balance - teamById(r2.state, g.userTeamId).balance
    expect(paid2).toBe(youthScoutFee(team, 3) - youthScoutFee(team, 2))
    const r3 = setYouthScout(r2.state, 1)
    expect(teamById(r3.state, g.userTeamId).balance).toBe(teamById(r2.state, g.userTeamId).balance)
    expect(r3.state.youthScout).toBe(1)
  })

  it('ohne Geld kein Ausbau', () => {
    const g = structuredClone(makeCareer(1, 6))
    teamById(g, g.userTeamId).balance = 0
    expect(setYouthScout(g, 3).outcome).toBe('fehler')
  })
})

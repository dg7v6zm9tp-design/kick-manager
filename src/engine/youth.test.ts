import { describe, expect, it } from 'vitest'
import { createIdSource } from './generator'
import { startNewSeason } from './newseason'
import { createRng } from './rng'
import { playMatchday, squadOf, teamById, topScorers } from './season'
import { finishSeason, makeCareer } from './testkit'
import { askingPrice, MAX_SQUAD } from './transfers'
import { academyCapacity, academyLevel } from './academy'
import {
  clubBaseName,
  createYouthPlayer,
  GROUP_AGES,
  groupOfAge,
  leavingYouth,
  PRO_CONTRACT_AGE,
  promoteYouth,
  releaseYouth,
  setYouthScout,
  YOUTH_GROUPS,
  YOUTH_LEAGUE_SIZE,
  YOUTH_MAX_AGE,
  YOUTH_MIN_AGE,
  youthIdOf,
  youthIdsOf,
  youthLeague,
  youthLeagueName,
  youthLevelStrength,
  youthScoutFee,
  youthSquad,
  youthTeam,
} from './youth'

describe('Jahrgänge und Jugendligen', () => {
  it('zum Karrierestart gibt es U19, U17 und U15 mit 13- bis 18-Jährigen, jede in einer eigenen Liga', () => {
    const g = makeCareer(1, 8)
    const team = youthTeam(g)!
    expect(team.id).toBe(youthIdOf(g.userTeamId))
    expect(team.youthOf).toBe(g.userTeamId)
    const squad = youthSquad(g)
    // rund 85 % der Plätze belegt (mindestens 11 je Jahrgang), der Rest bleibt für den Sichtungstag
    expect(squad.length).toBeGreaterThanOrEqual(Math.round(academyCapacity(academyLevel(g)) * 0.85))
    expect(squad.length).toBeLessThanOrEqual(academyCapacity(academyLevel(g)))
    for (const p of squad) {
      expect(p.age).toBeGreaterThanOrEqual(YOUTH_MIN_AGE)
      expect(p.age).toBeLessThanOrEqual(YOUTH_MAX_AGE)
      expect(p.potential).toBeGreaterThanOrEqual(p.strength)
    }
    for (const grp of YOUTH_GROUPS) {
      const t = youthTeam(g, grp)!
      expect(t.ageGroup).toBe(grp)
      expect(t.name.endsWith(` ${grp}`)).toBe(true)
      const players = youthSquad(g, grp)
      expect(players.length).toBeGreaterThanOrEqual(11)
      for (const p of players) expect(groupOfAge(p.age)).toBe(grp)
      expect(players.filter((p) => p.position === 'TW').length).toBeGreaterThanOrEqual(grp === 'U19' ? 2 : 1)
      const league = youthLeague(g, grp)!
      expect(league.kind).toBe('jugend')
      expect(league.ageGroup).toBe(grp)
      expect(league.teamIds).toHaveLength(YOUTH_LEAGUE_SIZE)
      expect(league.teamIds[0]).toBe(t.id)
      expect(league.matchdays).toHaveLength(2 * (YOUTH_LEAGUE_SIZE - 1))
      expect(league.name).toBe(youthLeagueName(8, 'by', grp))
    }
    expect(youthIdsOf(g.userTeamId)).toEqual(YOUTH_GROUPS.map((grp) => youthIdOf(g.userTeamId, grp)))
    // Ältere Jahrgänge sind stärker
    expect(youthLevelStrength(8, 'U19')).toBeGreaterThan(youthLevelStrength(8, 'U17'))
    expect(youthLevelStrength(8, 'U17')).toBeGreaterThan(youthLevelStrength(8, 'U15'))
    // Jugendspieler gehören nicht zum Kader der ersten Mannschaft
    expect(squadOf(g, g.userTeamId).some((p) => p.age < 17)).toBe(false)
  })

  it('Jahrgang nach Alter', () => {
    expect(groupOfAge(13)).toBe('U15')
    expect(groupOfAge(14)).toBe('U15')
    expect(groupOfAge(15)).toBe('U17')
    expect(groupOfAge(16)).toBe('U17')
    expect(groupOfAge(17)).toBe('U19')
    expect(groupOfAge(18)).toBe('U19')
    expect(GROUP_AGES.U15).toEqual([13, 14])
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
        expect(youthTeam(g, 'U15')!.name).not.toMatch(/ II+ U15$/)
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
    expect(youthLeagueName(1, 'by', 'U17')).toBe('B-Junioren-Bundesliga')
    // C-Junioren haben keine Bundesliga
    expect(youthLeagueName(1, 'by', 'U15')).toBe('C-Junioren-Regionalliga')
    expect(youthLeagueName(8, 'by', 'U15')).toBe('C-Junioren-Bezirksoberliga')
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

  it('die Jugendligen laufen mit, Tore und Einsätze werden im eigenen Jahrgang verteilt', () => {
    let g = makeCareer(2, 8)
    for (let i = 0; i < 10; i++) g = playMatchday(g)
    for (const grp of YOUTH_GROUPS) {
      const league = youthLeague(g, grp)!
      const id = youthTeam(g, grp)!.id
      expect(league.played).toBeGreaterThan(0)
      const own = league.matchdays.flat().filter((m) => m.result && (m.homeId === id || m.awayId === id))
      expect(own.length).toBe(league.played)
      const players = youthSquad(g, grp)
      const goals = players.reduce((s, p) => s + p.stats.goals, 0)
      const scored = own.reduce((s, m) => s + (m.homeId === id ? m.result!.homeGoals : m.result!.awayGoals), 0)
      expect(goals).toBe(scored)
      expect(players.some((p) => p.stats.apps > 0)).toBe(true)
    }
    const squad = youthSquad(g)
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
    const p = youthSquad(g, 'U19')[0]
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

  it('nicht bei vollem Kader und nicht unter 15', () => {
    const g = structuredClone(makeCareer(1, 8))
    const old = () => youthSquad(s).filter((p) => p.age >= PRO_CONTRACT_AGE)
    let s = g
    const extra = old().slice(0, MAX_SQUAD - squadOf(g, g.userTeamId).length)
    for (const p of extra) s = promoteYouth(s, p.id).state
    expect(squadOf(s, s.userTeamId)).toHaveLength(MAX_SQUAD)
    const r = promoteYouth(s, old()[0].id)
    expect(r.outcome).toBe('fehler')
    expect(r.state).toBe(s)
    const kid = youthSquad(g, 'U15')[0]
    const young = promoteYouth(g, kid.id)
    expect(young.outcome).toBe('fehler')
    expect(young.message).toContain(`${PRO_CONTRACT_AGE}`)
  })

  it('freigeben entfernt den Spieler aus jedem Jahrgang', () => {
    let g = makeCareer(1, 8)
    for (const grp of YOUTH_GROUPS) {
      const first = youthSquad(g, grp)[0]
      const r = releaseYouth(g, first.id)
      expect(r.outcome).toBe('angenommen')
      g = r.state
      expect(g.players[first.id]).toBeUndefined()
    }
    expect(releaseYouth(g, squadOf(g, g.userTeamId)[0].id).outcome).toBe('fehler')
  })
})

describe('Saisonwechsel der Jugend', () => {
  it('Zu alte gehen, alle rücken nach Alter auf, Gegner werden neu bestimmt', { timeout: 30000 }, () => {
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
    for (const p of squad) {
      expect(p.age).toBeLessThanOrEqual(YOUTH_MAX_AGE)
      expect(p.stats.apps).toBe(0)
      // jeder steht im Team seines Jahrgangs
      expect(p.teamId).toBe(youthIdOf(next.userTeamId, groupOfAge(p.age)))
    }
    // wer im Vorjahr 14 war, ist jetzt in der U17
    const moved = Object.values(g.players).filter((p) => p.teamId === youthIdOf(g.userTeamId, 'U15') && p.age === 14)
    expect(moved.length).toBeGreaterThan(0)
    for (const p of moved) expect(next.players[p.id].teamId).toBe(youthIdOf(next.userTeamId, 'U17'))
    // Neue Talente kommen über den Sichtungstag, nicht von selbst
    expect(next.youthTrial?.season).toBe(next.season.number)
    expect(next.youthTrial!.candidates.length).toBeGreaterThan(0)
    for (const grp of YOUTH_GROUPS) {
      const league = youthLeague(next, grp)!
      expect(league.played).toBe(0)
      expect(league.teamIds).toHaveLength(YOUTH_LEAGUE_SIZE)
    }
    // nur ein Jugendliga-Satz an Teams je Jahrgang
    expect(next.teams.filter((t) => t.youthOf)).toHaveLength(3 * YOUTH_LEAGUE_SIZE)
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

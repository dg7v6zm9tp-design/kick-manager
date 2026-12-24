import { describe, expect, it } from 'vitest'
import type { GameState, SeasonSummary } from '../types'
import { unlockAchievements } from './achievements'
import { acceptJob } from './jobs'
import { loanInBlocker } from './loans'
import { teamById, userLeague } from './query'
import { scenarioAllows } from './scenarios'
import {
  applyDifficulty,
  boardAfterMatch,
  checkScenario,
  DEBT,
  DIFFICULTIES,
  INVEST,
  PENALTY,
  reachedLevel,
  SCENARIOS,
  scenarioById,
  scenarioStatus,
  seasonsLeft,
  startScenario,
  TALENT_APPS,
} from './scenarios'
import { signingRule } from './scenariorules'
import { leagueTable } from './table'
import { finishSeason, makeCareer, playRound } from './testkit'
import { buyBlocker } from './transfers'
import { roundMoney } from './value'

/** Saisonbilanz für den Szenario-Verein ergänzen (simuliert eine beendete Saison) */
function addSeason(s: GameState, extra: Partial<SeasonSummary>): void {
  const base: SeasonSummary = {
    season: s.season.number,
    label: s.season.label,
    league: 'Liga',
    level: userLeague(s).level,
    teamId: s.userTeamId,
    place: 8,
    points: 40,
    goalsFor: 40,
    goalsAgainst: 40,
    champion: 'x',
    topScorer: null,
    objective: s.season.objective,
    objectiveMet: true,
  }
  s.history.push({ ...base, ...extra })
}

function started(id: string, level: number, d: 'leicht' | 'normal' | 'schwer' = 'normal', seed = 1): GameState {
  const g = makeCareer(seed, level)
  startScenario(g, id, d)
  return g
}

describe('Schwierigkeitsgrad', () => {
  it('Startkapital, Vorstand und Spielstärke', () => {
    const g = makeCareer(1, 6)
    const base = teamById(g, g.userTeamId).balance
    const easy = structuredClone(g)
    applyDifficulty(easy, 'leicht')
    const hard = structuredClone(g)
    applyDifficulty(hard, 'schwer')
    expect(teamById(easy, easy.userTeamId).balance).toBeGreaterThan(base)
    expect(teamById(hard, hard.userTeamId).balance).toBeLessThan(base)
    expect(hard.difficulty).toBe('schwer')
    // Verluste an Vertrauen: leicht gedämpft, schwer verstärkt, Gewinne unverändert
    expect(boardAfterMatch(easy, 60, 50)).toBe(54)
    expect(boardAfterMatch(g, 60, 50)).toBe(50)
    expect(boardAfterMatch(hard, 60, 50)).toBe(46)
    expect(boardAfterMatch(hard, 60, 70)).toBe(70)
  })

  it('wirkt sich auf die Ergebnisse aus', () => {
    const play = (d: 'leicht' | 'schwer') => {
      const g = makeCareer(4, 6)
      applyDifficulty(g, d)
      const end = finishSeason(g)
      return leagueTable(end, userLeague(end)).find((r) => r.teamId === end.userTeamId)!.points
    }
    expect(play('leicht')).toBeGreaterThanOrEqual(play('schwer'))
  })
})

describe('Szenarien', () => {
  it('mindestens zehn, alle vollständig beschrieben', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(10)
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length)
    for (const s of SCENARIOS) {
      for (const d of DIFFICULTIES) {
        expect(s.seasons[d], s.id).toBeGreaterThanOrEqual(1)
        expect(s.goal(d).length, s.id).toBeGreaterThan(10)
      }
      expect(s.levels(10).length, s.id).toBeGreaterThan(0)
    }
  })

  it('Start: Frist, Startmeldung, Vereinsauswahl', () => {
    const g = started('rueckkehr', 3, 'schwer')
    expect(g.scenario).toMatchObject({ id: 'rueckkehr', difficulty: 'schwer', status: 'laeuft', startSeason: 1, deadline: 3, clubId: g.userTeamId })
    expect(g.news.at(-1)!.text).toMatch(/^Szenario „Zurück in die Bundesliga“ \(Schwer\)/)
    expect(seasonsLeft(g, g.scenario!)).toBe(3)
    expect(scenarioStatus(g)!.progress).toBe('Höchste Klasse: 3. Liga')
    const def = scenarioById('rueckkehr')!
    expect(scenarioAllows(def, 3, 2, 20, 10)).toBe(true)
    expect(scenarioAllows(def, 3, 12, 20, 10)).toBe(false)
    expect(scenarioAllows(def, 4, 0, 18, 10)).toBe(false)
    expect(scenarioAllows(scenarioById('dorf')!, 9, 0, 14, 9)).toBe(true)
  })

  it('Pleiteverein: Schulden zum Start, Abstieg lässt es scheitern', () => {
    const g = started('pleite', 5, 'normal')
    const team = teamById(g, g.userTeamId)
    expect(team.balance).toBe(0)
    expect(g.debt).toBe(roundMoney(team.economy * DEBT.normal))
    expect(g.debt).toBeGreaterThan(0)
    const down = structuredClone(g)
    addSeason(down, { move: 'ab' })
    expect(checkScenario(down)).toBe(true)
    expect(down.scenario).toMatchObject({ status: 'gescheitert', reason: 'Abgestiegen – der Sanierungsplan ist gescheitert.' })
    // schuldenfrei am Saisonende ohne Abstieg
    const ok = structuredClone(g)
    delete ok.debt
    ok.seasonEnded = true
    addSeason(ok, {})
    expect(checkScenario(ok)).toBe(true)
    expect(ok.scenario!.status).toBe('geschafft')
    expect(ok.news.at(-1)!.text).toMatch(/^Szenario geschafft: „Pleiteverein sanieren“ \(Normal\) nach 1 Saison! ★★/)
    // Erfolge prüft der Spieltag direkt nach dem Szenario
    unlockAchievements(ok)
    expect(ok.achievements.szenario).toBeDefined()
    expect(ok.achievements['szenario-schwer']).toBeUndefined()
  })

  it('Investor und Punktabzug verändern den Start', () => {
    const plain = makeCareer(2, 5)
    const inv = started('investor', 5, 'leicht', 2)
    const t = teamById(inv, inv.userTeamId)
    expect(t.balance - teamById(plain, plain.userTeamId).balance * 1.5).toBeGreaterThanOrEqual(t.economy * INVEST.leicht - 1000)
    const hyp = started('hypothek', 4, 'schwer')
    expect(userLeague(hyp).deductions?.[hyp.userTeamId]).toBe(PENALTY.schwer)
    expect(leagueTable(hyp, userLeague(hyp)).find((r) => r.teamId === hyp.userTeamId)!.points).toBe(-PENALTY.schwer)
    expect(hyp.season.objective.kind).toBe('klassenerhalt')
  })

  it('Aufstiege zählen sofort; Frist läuft ab', () => {
    const g = started('rueckkehr', 3, 'normal')
    expect(reachedLevel(g, g.scenario!)).toBe(3)
    const one = structuredClone(g)
    addSeason(one, { move: 'auf', level: 3 })
    expect(reachedLevel(one, one.scenario!)).toBe(2)
    expect(checkScenario(one)).toBe(false)
    addSeason(one, { move: 'auf', level: 2, season: 2 })
    expect(checkScenario(one)).toBe(true)
    expect(one.scenario!.status).toBe('geschafft')
    // Frist: am Ende der letzten Saison nicht geschafft
    const late = structuredClone(g)
    late.season.number = late.scenario!.deadline
    late.seasonEnded = true
    expect(checkScenario(late)).toBe(true)
    expect(late.scenario).toMatchObject({ status: 'gescheitert', reason: 'Die Zeit ist abgelaufen.' })
    // entschieden bleibt entschieden
    expect(checkScenario(late)).toBe(false)
  })

  it('Durchmarsch braucht Aufstiege in Folge', () => {
    const g = started('durchmarsch', 7, 'normal')
    addSeason(g, { move: 'auf', season: 1 })
    addSeason(g, { move: null, season: 2 })
    addSeason(g, { move: 'auf', season: 3 })
    addSeason(g, { move: 'auf', season: 4 })
    expect(checkScenario(g)).toBe(false)
    expect(scenarioStatus(g)!.progress).toBe('Aktuelle Serie: 2 von 3 Aufstiegen')
    addSeason(g, { move: 'auf', season: 5 })
    expect(checkScenario(g)).toBe(true)
  })

  it('Pokal, Europa, Meister, Abstiegskampf', () => {
    const cup = started('pokalschreck', 3, 'leicht')
    addSeason(cup, { cup: 'DFB-Pokal: Viertelfinale', level: 3 })
    expect(checkScenario(cup)).toBe(false)
    addSeason(cup, { cup: 'DFB-Pokal: Halbfinale', level: 3, season: 2 })
    expect(checkScenario(cup)).toBe(true)
    const bl = started('pokalschreck', 3, 'leicht')
    addSeason(bl, { cup: 'DFB-Pokal: Sieger', level: 1 })
    expect(checkScenario(bl)).toBe(false)

    const eu = started('europa', 2, 'normal')
    addSeason(eu, { euro: 'Europapokal: Achtelfinale', level: 1 })
    expect(checkScenario(eu)).toBe(false)
    addSeason(eu, { euro: 'Konferenzpokal: Viertelfinale', level: 1, season: 2 })
    expect(checkScenario(eu)).toBe(true)

    const m = started('meister', 1, 'normal')
    addSeason(m, { place: 2, level: 1 })
    expect(checkScenario(m)).toBe(false)
    expect(scenarioStatus(m)!.progress).toBe('Beste Platzierung: 2.')
    addSeason(m, { place: 1, level: 1, season: 2 })
    expect(checkScenario(m)).toBe(true)

    const a = started('abstiegskampf', 1, 'leicht')
    addSeason(a, { level: 1 })
    expect(checkScenario(a)).toBe(false)
    addSeason(a, { level: 1, season: 2 })
    expect(checkScenario(a)).toBe(true)
    const b = started('abstiegskampf', 1, 'leicht')
    addSeason(b, { level: 1, move: 'ab' })
    checkScenario(b)
    expect(b.scenario!.status).toBe('gescheitert')
  })

  it('Talentschmiede und Unbesiegbare werten das Saisonende aus', () => {
    const g = started('talentschmiede', 6, 'leicht')
    const own = Object.values(g.players).filter((p) => p.teamId === g.userTeamId).slice(0, 3)
    for (const p of own) {
      p.homegrown = g.userTeamId
      p.stats.apps = TALENT_APPS
    }
    expect(checkScenario(g)).toBe(false)
    g.seasonEnded = true
    expect(checkScenario(g)).toBe(true)

    const u = started('ungeschlagen', 6, 'leicht', 3)
    const end = finishSeason(u)
    const row = leagueTable(end, userLeague(end)).find((r) => r.teamId === end.userTeamId)!
    expect(end.scenario!.status).toBe(row.lost <= 2 ? 'geschafft' : 'laeuft')
  })

  it('Vereinswechsel und Entlassung beenden das Szenario', () => {
    const g = finishSeason(started('meister', 1, 'normal'))
    const other = g.teams.find((t) => t.id !== g.userTeamId && t.leagueId === userLeague(g).id)!
    g.jobOffers = [{ teamId: other.id, text: 'Angebot' } as unknown as GameState['jobOffers'][number]]
    if (g.scenario!.status === 'laeuft') {
      const moved = acceptJob(g, other.id)
      expect(moved.scenario).toMatchObject({ status: 'gescheitert' })
      expect(moved.scenario!.reason).toMatch(/verlassen/)
    }
    const fired = started('meister', 1)
    fired.gameOver = true
    checkScenario(fired)
    expect(fired.scenario).toMatchObject({ status: 'gescheitert', reason: 'Du wurdest entlassen.' })
  })

  it('Nur Eigengewächse sperrt Neuzugänge', () => {
    const g = started('eigengewaechse', 7)
    expect(signingRule(g)).toMatch(/Nur Eigengewächse/)
    const target = Object.values(g.players).find((p) => p.teamId && p.teamId !== g.userTeamId)!
    expect(buyBlocker(g, target, 0)).toMatch(/Nur Eigengewächse/)
    expect(loanInBlocker(g, target)).toMatch(/Nur Eigengewächse/)
    // nach dem Ende gilt die Regel nicht mehr
    g.scenario!.status = 'gescheitert'
    expect(signingRule(g)).toBeNull()
    // im echten Spiel: ein Aufstieg nach Saisonende
    const s = started('eigengewaechse', 7, 'leicht')
    addSeason(s, { move: 'auf' })
    expect(checkScenario(s)).toBe(true)
  })

  it('läuft im Spielbetrieb mit (Spieltag und neue Saison)', () => {
    let g = started('hypothek', 6, 'leicht', 5)
    g = playRound(g)
    expect(g.scenario!.status).toBe('laeuft')
    const end = finishSeason(g)
    const h = end.history.at(-1)!
    expect(end.scenario!.status).toBe(h.move === 'ab' || h.dismissed ? 'gescheitert' : 'geschafft')
  })
})

import { describe, expect, it } from 'vitest'
import type { GameState, SeasonSummary, TransferRecord } from '../types'
import { chronicleFileName, chronicleSpan, clubChronicle, filterChronicle, shareSelection, tenure, type ChronicleEntry } from './chronicle'
import { upgradeFacility } from './facilities'
import { addMilestone, MAX_MILESTONES } from './milestones'
import { teamById, userLeague } from './query'
import { startScenario } from './scenarios'
import { foundSecond } from './second'
import { finishSeason, makeCareer } from './testkit'

function summary(s: GameState, extra: Partial<SeasonSummary>): SeasonSummary {
  return {
    season: s.season.number,
    label: s.season.label,
    league: userLeague(s).name,
    level: userLeague(s).level,
    teamId: s.userTeamId,
    place: 7,
    points: 45,
    goalsFor: 40,
    goalsAgainst: 40,
    champion: 'x',
    topScorer: null,
    objective: s.season.objective,
    objectiveMet: true,
    ...extra,
  }
}

function transfer(s: GameState, extra: Partial<TransferRecord>): TransferRecord {
  return { id: `t${s.nextId++}`, season: s.season.number, matchday: 0, player: 'Max Muster', position: 'ST', age: 24, strength: 50, fromId: null, toId: s.userTeamId, fee: 0, ...extra }
}

describe('Vereinschronik', () => {
  it('beginnt mit dem Amtsantritt', () => {
    const g = makeCareer(1, 6)
    const c = clubChronicle(g, g.userTeamId)
    expect(c[0]).toMatchObject({ kind: 'amtsantritt', season: 1, weight: 2 })
    expect(c[0].title).toBe(`${g.managerName} übernimmt`)
    expect(c[0].text).toContain(teamById(g, g.userTeamId).name)
    expect(tenure(g, g.userTeamId)).toEqual(new Set([1]))
    expect(chronicleSpan(g, g.userTeamId)).toBe(g.season.label)
  })

  it('Titel, Aufstiege, Abstiege, Pokal und Europa aus den Saisonbilanzen', () => {
    const g = makeCareer(1, 5)
    g.history.push(summary(g, { season: 1, label: '2025/26', place: 1, move: 'auf', points: 70, cup: 'Bayerischer Toto-Pokal: Sieger' }))
    g.history.push(summary(g, { season: 2, label: '2026/27', place: 3, move: 'auf', points: 66, league: 'Regionalliga Bayern', level: 4, cup: 'DFB-Pokal: Halbfinale' }))
    g.history.push(summary(g, { season: 3, label: '2027/28', place: 18, move: 'ab', points: 30, league: '3. Liga', level: 3, euro: 'Konferenzpokal: Ligaphase (Platz 20)' }))
    g.history.push(summary(g, { season: 4, label: '2028/29', place: 9, points: 50, league: 'Regionalliga Bayern', level: 4, euro: 'Europapokal: Sieger', ownTopScorer: { name: 'Tom Tor', goals: 24 } }))
    g.season.number = 5
    g.season.label = '2029/30'
    const c = clubChronicle(g, g.userTeamId)
    const kinds = c.map((e) => `${e.season}:${e.kind}`)
    expect(kinds).toContain('1:titel')
    expect(c.find((e) => e.kind === 'titel')!.text).toBe('Aufstieg in die Regionalliga Bayern')
    expect(c.find((e) => e.kind === 'aufstieg')).toMatchObject({ season: 2, title: 'Aufstieg in die 3. Liga', weight: 3 })
    expect(c.find((e) => e.kind === 'abstieg')).toMatchObject({ season: 3, title: 'Abstieg aus der 3. Liga' })
    expect(c.filter((e) => e.kind === 'pokal').map((e) => e.title)).toEqual(['Bayerischer Toto-Pokal-Sieger', 'Halbfinale im DFB-Pokal'])
    expect(c.filter((e) => e.kind === 'europa').map((e) => e.title)).toEqual(['Erstmals im Europapokal: Konferenzpokal', 'Europapokal-Sieger'])
    expect(c.some((e) => e.kind === 'spieler' && e.title === 'Tom Tor trifft 24-mal')).toBe(true)
    expect(c.some((e) => e.kind === 'rekord' && e.title === 'Punkterekord: 66 Punkte')).toBe(false)
    // chronologisch
    for (let i = 1; i < c.length; i++) expect(c[i].season).toBeGreaterThanOrEqual(c[i - 1].season)
    expect(chronicleSpan(g, g.userTeamId)).toBe('2025–2030')
  })

  it('Entlassung und Wechsel zu einem anderen Verein', () => {
    const g = makeCareer(1, 6)
    const other = g.teams.find((t) => t.id !== g.userTeamId && t.leagueId === g.teams.find((x) => x.id === g.userTeamId)!.leagueId)!
    g.history.push(summary(g, { season: 1, label: '2025/26' }))
    g.history.push(summary(g, { season: 2, label: '2026/27', teamId: other.id }))
    g.history.push(summary(g, { season: 3, label: '2027/28', teamId: other.id, dismissed: true }))
    g.season.number = 4
    g.userTeamId = other.id
    g.gameOver = true
    const first = clubChronicle(g, g.history[0].teamId)
    expect(first.at(-1)).toMatchObject({ kind: 'abschied', title: 'Abschied', text: `${g.managerName} wechselt zu ${other.name}.` })
    const second = clubChronicle(g, other.id)
    expect(second[0]).toMatchObject({ kind: 'amtsantritt', season: 2 })
    expect(second.at(-1)).toMatchObject({ kind: 'abschied', title: 'Trennung', season: 3 })
  })

  it('Rekordtransfers nur während der Amtszeit und nur bei neuen Rekorden', () => {
    const g = makeCareer(1, 4)
    const id = g.userTeamId
    g.transferLog = [
      transfer(g, { fee: 50_000 }),
      transfer(g, { fee: 250_000, player: 'Teurer Mann' }),
      transfer(g, { fee: 120_000 }),
      transfer(g, { fee: 400_000, toId: 'x', fromId: id, player: 'Verkauft' }),
      transfer(g, { fee: 900_000, player: 'Leihe', loan: true }),
      transfer(g, { fee: 999_000, season: 7, player: 'Später' }),
    ]
    const t = clubChronicle(g, id).filter((e) => e.kind === 'transfer')
    expect(t.map((e) => e.title)).toEqual(['Rekordeinkauf: Teurer Mann', 'Rekordverkauf: Verkauft'])
  })

  it('Meilensteine aus Ausbau und Gründung', () => {
    let g = makeCareer(1, 6)
    teamById(g, g.userTeamId).balance = 50_000_000
    const up = upgradeFacility(g, 'training')
    expect(up.outcome).toBe('angenommen')
    g = up.state
    const found = foundSecond(g)
    expect(found.outcome).toBe('angenommen')
    g = found.state
    const c = clubChronicle(g, g.userTeamId)
    expect(c.some((e) => e.kind === 'verein' && e.title.startsWith('Trainingsgelände') && e.weight === 1)).toBe(true)
    expect(c.some((e) => e.kind === 'verein' && e.title === 'Gründung der zweiten Mannschaft (U23)' && e.weight === 2)).toBe(true)
    // begrenzt
    for (let i = 0; i < MAX_MILESTONES + 3; i++) addMilestone(g, { kind: 'verein', title: `M${i}`, weight: 1 })
    expect(g.milestones!.length).toBe(MAX_MILESTONES)
  })

  it('Erfolge je Saison zusammengefasst, Szenario mit Start und Ergebnis', () => {
    const g = makeCareer(1, 6)
    startScenario(g, 'hypothek', 'leicht')
    g.achievements = { 'erster-sieg': { season: g.season.label, matchday: 1 }, 'erster-einkauf': { season: g.season.label, matchday: 2 } }
    g.scenario!.status = 'geschafft'
    g.scenario!.seasons = 1
    g.scenario!.ended = g.season.label
    const c = clubChronicle(g, g.userTeamId)
    const e = c.find((x) => x.kind === 'erfolg')
    expect(e?.title).toBe('2 Erfolge')
    expect(c.filter((x) => x.kind === 'szenario').map((x) => x.title)).toEqual(['Szenario: Mit Hypothek', 'Szenario geschafft: Mit Hypothek'])
    expect(c.find((x) => x.title === 'Szenario geschafft: Mit Hypothek')!.weight).toBe(3)
  })

  it('läuft mit einer echten Saison', () => {
    const end = finishSeason(makeCareer(2, 7))
    const c = clubChronicle(end, end.userTeamId)
    expect(c.length).toBeGreaterThan(1)
    const h = end.history.at(-1)!
    if (h.move === 'auf') expect(c.some((e) => e.kind === 'aufstieg' || e.kind === 'titel')).toBe(true)
  })
})

describe('Auswahl und Datei', () => {
  const e = (id: string, season: number, weight: 1 | 2 | 3): ChronicleEntry => ({ id, season, label: `S${season}`, order: 0, kind: 'verein', title: id, weight })

  it('filtern und fürs Bild auswählen', () => {
    const list = [e('a', 1, 1), e('b', 1, 3), e('c', 2, 2), e('d', 3, 3), e('f', 4, 1), e('g', 5, 2)]
    expect(filterChronicle(list, 2).map((x) => x.id)).toEqual(['b', 'c', 'd', 'g'])
    expect(filterChronicle(list, 3).map((x) => x.id)).toEqual(['b', 'd'])
    // erst alle großen, dann die neuesten mittleren – chronologisch sortiert
    expect(shareSelection(list, 3).map((x) => x.id)).toEqual(['b', 'd', 'g'])
    expect(shareSelection(list, 10).map((x) => x.id)).toEqual(['a', 'b', 'c', 'd', 'f', 'g'])
  })

  it('Dateiname ohne Umlaute und Sonderzeichen', () => {
    expect(chronicleFileName('TSV 1860 München', '2026/27')).toBe('vereinschronik-tsv-1860-muenchen-2026-27.png')
    expect(chronicleFileName('***', '2025/26')).toBe('vereinschronik-verein-2025-26.png')
  })
})

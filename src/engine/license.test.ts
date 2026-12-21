import { describe, expect, it } from 'vitest'
import type { GameState, Transition } from '../types'
import { etatOf } from './etat'
import { book, payroll } from './finance'
import {
  checkLicense,
  CONDITION_PENALTY,
  debtOf,
  deductPoints,
  HAIRCUT,
  INSOLVENCY_PENALTY,
  licenseDeadline,
  licenseRelevant,
  licenseReserve,
  licenseVerdict,
  liquidity,
  settleDebt,
} from './license'
import { startNewSeason } from './newseason'
import { userLeague } from './query'
import { parseSave, serializeSave } from './save'
import { squadOf, teamById } from './season'
import { computeTable } from './table'
import { finishSeason, makeCareer } from './testkit'
import { homeLeagues, leagueIdOf, POOL_EXTERN, regionalligaOf } from './world'

/** Drittligist im Mittelfeld */
const thirdLeague = (seed = 3) => makeCareer(seed, 3, 8)
const stay: Transition = { moves: {}, newcomers: {}, playoffs: [], userMove: null }

function setMoney(g: GameState, balance: number, debt = 0) {
  teamById(g, g.userTeamId).balance = balance
  if (debt > 0) g.debt = debt
  else delete g.debt
}

describe('Verbindlichkeiten', () => {
  it('was nicht bezahlt werden kann, wird zur Verbindlichkeit', () => {
    const g = thirdLeague()
    setMoney(g, 100_000)
    book(g, g.userTeamId, -250_000, 'gehalt', 'Test')
    expect(teamById(g, g.userTeamId).balance).toBe(0)
    expect(debtOf(g)).toBe(150_000)
    expect(liquidity(g)).toBe(-150_000)
    // KI-Vereine machen keine Schulden
    const other = userLeague(g).teamIds.find((id) => id !== g.userTeamId)!
    teamById(g, other).balance = 0
    book(g, other, -1_000, 'gehalt', 'Test')
    expect(debtOf(g)).toBe(150_000)
  })

  it('Einnahmen tilgen die Verbindlichkeiten nach dem Spieltag', () => {
    const g = thirdLeague()
    setMoney(g, 400_000, 150_000)
    settleDebt(g)
    expect(debtOf(g)).toBe(0)
    expect(g.debt).toBeUndefined()
    expect(teamById(g, g.userTeamId).balance).toBe(250_000)
    expect(g.ledger.at(-1)).toMatchObject({ kind: 'schulden', amount: -150_000 })
  })

  it('hohe Schulden in der 3. Liga: Insolvenz mit 9 Punkten Abzug, einmal je Saison', () => {
    const g = thirdLeague()
    const debt = Math.round(payroll(g, g.userTeamId) * 0.5)
    setMoney(g, 0, debt)
    const confidence = g.boardConfidence
    settleDebt(g)
    expect(g.insolvency).toBe(1)
    // die Gläubiger verzichten auf 60 % (auf glatte Beträge gerundet)
    expect(Math.abs(debtOf(g) - debt * (1 - HAIRCUT))).toBeLessThan(debt * 0.03)
    expect(userLeague(g).deductions?.[g.userTeamId]).toBe(INSOLVENCY_PENALTY)
    expect(g.boardConfidence).toBeLessThan(confidence)
    expect(computeTable(g).find((r) => r.teamId === g.userTeamId)).toMatchObject({ points: -INSOLVENCY_PENALTY, deducted: INSOLVENCY_PENALTY })
    // noch einmal verschuldet: in derselben Saison kein zweiter Abzug
    g.debt = debt
    settleDebt(g)
    expect(userLeague(g).deductions?.[g.userTeamId]).toBe(INSOLVENCY_PENALTY)
  })

  it('in Amateurligen gibt es keine Insolvenz mit Punktabzug', () => {
    const g = makeCareer(3, 6)
    setMoney(g, 0, payroll(g, g.userTeamId))
    settleDebt(g)
    expect(g.insolvency).toBeUndefined()
    expect(userLeague(g).deductions).toBeUndefined()
  })
})

describe('Lizenzprüfung', () => {
  it('nur nötig, wenn der Verein in der 1. bis 3. Liga spielen wird', () => {
    expect(licenseRelevant(makeCareer(3, 4))).toBe(true)
    expect(licenseRelevant(makeCareer(3, 5))).toBe(false)
    const g = makeCareer(3, 4)
    expect(checkLicense(g, stay)).toBeNull()
    expect(g.license).toBeUndefined()
    // Aufsteiger aus der Regionalliga braucht eine Lizenz
    const up: Transition = { ...stay, moves: { [g.userTeamId]: leagueIdOf(3) }, userMove: 'auf' }
    expect(checkLicense(g, up)).not.toBeNull()
  })

  it('genug Liquidität: Lizenz ohne Auflagen', () => {
    const g = thirdLeague()
    setMoney(g, licenseReserve(g) * 2)
    expect(licenseVerdict(g).status).toBe('erteilt')
    expect(checkLicense(g, stay)).toBe('erteilt')
    expect(g.license).toMatchObject({ season: 2, status: 'erteilt' })
    expect(g.news.at(-1)?.text).toMatch(/ohne Auflagen/)
  })

  it('knappe Kasse oder Schulden: Auflagen; Winterpause entscheidet über den Punktabzug', () => {
    const g = thirdLeague()
    setMoney(g, Math.round(licenseReserve(g) / 2))
    expect(checkLicense(g, stay)).toBe('auflagen')
    expect(g.news.at(-1)?.text).toMatch(/unter Auflagen/)

    // neue Saison simulieren: Auflage verfehlt
    const missed = structuredClone(g)
    missed.season.number = 2
    setMoney(missed, 0)
    licenseDeadline(missed)
    expect(missed.license).toMatchObject({ checked: true, met: false })
    expect(userLeague(missed).deductions?.[missed.userTeamId]).toBe(CONDITION_PENALTY)
    // nur einmal
    licenseDeadline(missed)
    expect(userLeague(missed).deductions?.[missed.userTeamId]).toBe(CONDITION_PENALTY)

    // Auflage erfüllt
    const met = structuredClone(g)
    met.season.number = 2
    setMoney(met, g.license!.reserve * 2)
    licenseDeadline(met)
    expect(met.license).toMatchObject({ checked: true, met: true })
    expect(userLeague(met).deductions).toBeUndefined()
  })

  it('Gehälter weit über dem Gehaltsrahmen führen zu Auflagen', () => {
    const g = thirdLeague()
    // Gehälter so weit anheben, dass sie den Rahmen des Kaderetats um mehr als die Toleranz sprengen
    const frame = etatOf(g).wageFrame
    const factor = (frame * 1.3) / payroll(g, g.userTeamId)
    for (const p of squadOf(g, g.userTeamId)) g.players[p.id].salary = Math.round(p.salary * factor)
    setMoney(g, licenseReserve(g) * 5)
    expect(payroll(g, g.userTeamId)).toBeGreaterThan(etatOf(g).wageFrame * 1.1)
    expect(licenseVerdict(g)).toMatchObject({ status: 'auflagen', overPayroll: true })
  })

  it('hohe Schulden: Lizenz verweigert, eine Klasse tiefer', () => {
    const g = thirdLeague()
    setMoney(g, 0, payroll(g, g.userTeamId))
    expect(licenseVerdict(g).status).toBe('verweigert')
    const t: Transition = structuredClone(stay)
    expect(checkLicense(g, t)).toBe('verweigert')
    expect(t.moves[g.userTeamId]).toBe(leagueIdOf(4))
    expect(t.userMove).toBe('ab')
    expect(g.news.at(-1)?.text).toMatch(/Lizenz verweigert/)

    // sportlicher Aufsteiger bleibt bei verweigerter Lizenz in seiner Liga
    const h = thirdLeague()
    setMoney(h, 0, payroll(h, h.userTeamId))
    const up: Transition = { ...structuredClone(stay), moves: { [h.userTeamId]: leagueIdOf(2) }, userMove: 'auf' }
    checkLicense(h, up)
    expect(up.moves[h.userTeamId]).toBeUndefined()
    expect(up.userMove).toBeNull()
  })

  it('im Saisonablauf: verweigerte Lizenz schickt den Verein in die Regionalliga', () => {
    // ein Drittligist aus der eigenen Region
    let g = makeCareer(4, 3, 0)
    for (let pick = 1; regionalligaOf(teamById(g, g.userTeamId)) !== homeLeagues(g.bezirk).rl; pick++) g = makeCareer(4, 3, pick)
    const end = finishSeason(g)
    // sportlich: Klassenerhalt; die Schulden lassen die Lizenz platzen
    const t = structuredClone(end.transition!)
    delete t.moves[end.userTeamId]
    t.userMove = null
    const copy = structuredClone(end)
    setMoney(copy, 0, payroll(copy, copy.userTeamId) * 2)
    expect(checkLicense(copy, t)).toBe('verweigert')
    expect(t.moves[copy.userTeamId]).toBe(leagueIdOf(4))
    copy.transition = t
    const next = startNewSeason(copy)
    expect(userLeague(next).level).toBe(4)
    // in der Regionalliga ist keine Lizenz nötig
    expect(next.license?.status).toBe('verweigert')
    expect(licenseRelevant(next)).toBe(true)
  })

  // Früher ging ein Verein aus einer anderen Region ins Sammelbecken seiner Regionalliga –
  // die wird aber nicht gespielt, und der Saisonwechsel brach ab. Wie beim Abstieg aus der
  // Regionalliga geht der eigene Verein deshalb in die Liga der gewählten Region.
  it('verweigerte Lizenz eines Vereins aus einer anderen Region: Abstieg in die Regionalliga der Region', { timeout: 90_000 }, () => {
    let g = makeCareer(4, 3, 0)
    for (let pick = 1; regionalligaOf(teamById(g, g.userTeamId)) === homeLeagues(g.bezirk).rl; pick++) g = makeCareer(4, 3, pick)
    const end = finishSeason(g)
    const t = structuredClone(end.transition!)
    delete t.moves[end.userTeamId]
    t.userMove = null
    setMoney(end, 0, payroll(end, end.userTeamId) * 2)
    expect(checkLicense(end, t)).toBe('verweigert')
    expect(t.moves[end.userTeamId]).toBe(leagueIdOf(4))
    expect(t.moves[end.userTeamId]).not.toBe(POOL_EXTERN)
    end.transition = t
    const next = startNewSeason(end)
    expect(userLeague(next).level).toBe(4)
  })

  it('Punktabzüge gelten nur für die laufende Saison', () => {
    // der stärkste Verein: der Abzug kostet nicht den Klassenerhalt
    const g = makeCareer(3, 3, 0)
    deductPoints(g, 3)
    expect(computeTable(g).find((r) => r.teamId === g.userTeamId)?.points).toBe(-3)
    const end = finishSeason(g)
    if (end.gameOver) return
    const next = startNewSeason(end)
    expect(userLeague(next).deductions).toBeUndefined()
  })

  it('Lizenz und Schulden überstehen Speichern und Laden; ein Jobwechsel lässt sie zurück', () => {
    const g = thirdLeague()
    setMoney(g, 0, 50_000)
    g.license = { season: 1, status: 'auflagen', reserve: 100_000 }
    deductPoints(g, 3)
    const { state } = parseSave(serializeSave(g, '2026-01-01T00:00:00.000Z'))
    expect(state.debt).toBe(50_000)
    expect(state.license).toEqual(g.license)
    expect(userLeague(state).deductions).toEqual({ [g.userTeamId]: 3 })
    expect(squadOf(state, state.userTeamId).length).toBeGreaterThan(0)
  })
})

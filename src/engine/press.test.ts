import { describe, expect, it } from 'vitest'
import { moraleOf, teamMorale } from './morale'
import { answerPress, openQuestions, pressConference, pressView, PROMISED_MINUTES, refereeFine, resolvePromises } from './press'
import { squadOf, userLeague } from './query'
import { createRng } from './rng'
import { makeCareer, playRound } from './testkit'
import type { GameState, PressQuestion } from '../types'

function afterRounds(seed: number, n: number): GameState {
  let g = makeCareer(seed)
  for (let i = 0; i < n; i++) g = playRound(g)
  return g
}

function withQuestion(g: GameState, q: Omit<PressQuestion, 'id' | 'variant'>): GameState {
  const s = structuredClone(g)
  s.press = { season: s.season.number, matchday: userLeague(s).played, questions: [{ id: 'q1', variant: 0, ...q }] }
  return s
}

const opponentOf = (g: GameState) => userLeague(g).teamIds.find((id) => id !== g.userTeamId)!

describe('Pressekonferenz', () => {
  it('gibt es nach jedem Ligaspieltag, mit Frage zum Ergebnis', () => {
    const g = afterRounds(1, 2)
    expect(g.press).not.toBeNull()
    expect(g.press!.matchday).toBe(2)
    const first = g.press!.questions[0]
    expect(['sieg', 'remis', 'niederlage', 'serie', 'krise']).toContain(first.topic)
    const view = pressView(g, first)
    expect(view.question.length).toBeGreaterThan(10)
    expect(view.answers).toHaveLength(3)
    expect(view.question).not.toMatch(/\{/)
  })

  it('fragt nach Spielern, die wechseln wollen', () => {
    const g = afterRounds(2, 1)
    const p = squadOf(g, g.userTeamId)[0]
    p.morale = 15
    p.wantsOut = true
    const topics = new Set<string>()
    for (let seed = 0; seed < 30; seed++) for (const q of pressConference(structuredClone(g), createRng(seed))!.questions) topics.add(q.topic)
    expect(topics.has('wechsel')).toBe(true)
  })

  it('Antworten wirken auf Moral und Vorstand und lassen sich nur einmal geben', () => {
    const g = withQuestion(afterRounds(3, 1), { topic: 'niederlage', opponentId: opponentOf(afterRounds(3, 1)) })
    const before = teamMorale(g, g.userTeamId)
    const board = g.boardConfidence
    const res = answerPress(g, 'q1', 1)
    expect(teamMorale(res.state, g.userTeamId)).toBeLessThan(before)
    expect(res.state.boardConfidence).toBe(board + 3)
    expect(res.message).toMatch(/Vorstand \+3/)
    expect(openQuestions(res.state)).toHaveLength(0)
    expect(answerPress(res.state, 'q1', 0).state).toBe(res.state)
  })

  it('Schiedsrichterkritik kostet eine Geldstrafe', () => {
    const base = afterRounds(4, 1)
    const g = withQuestion(base, { topic: 'niederlage', opponentId: opponentOf(base) })
    const res = answerPress(g, 'q1', 2)
    const fine = res.state.ledger.find((e) => e.kind === 'strafe')
    expect(fine?.amount).toBe(-refereeFine(g))
    expect(refereeFine(g)).toBeGreaterThanOrEqual(500)
  })

  it('angekündigter Sieg: gehalten stärkt, gebrochen schwächt den Vorstand', () => {
    const base = afterRounds(5, 1)
    const g = withQuestion(base, { topic: 'vorschau', opponentId: opponentOf(base) })
    const promised = answerPress(g, 'q1', 0).state
    expect(promised.promises).toHaveLength(1)
    const due = promised.promises[0].due
    expect(due).toBe(userLeague(base).played + 1)
    const kept = structuredClone(promised)
    resolvePromises(kept, { matchday: due, outcome: 'S', opponentId: opponentOf(base), minutes: {} })
    const broken = structuredClone(promised)
    resolvePromises(broken, { matchday: due, outcome: 'U', opponentId: opponentOf(base), minutes: {} })
    expect(kept.promises).toHaveLength(0)
    expect(broken.promises).toHaveLength(0)
    expect(kept.boardConfidence).toBeGreaterThan(promised.boardConfidence)
    expect(broken.boardConfidence).toBeLessThan(promised.boardConfidence)
  })

  it('versprochene Chance: zwei Ligaspiele Zeit, sonst tiefe Enttäuschung', () => {
    const base = afterRounds(6, 1)
    const p = squadOf(base, base.userTeamId)[5]
    const g = withQuestion(base, { topic: 'unzufrieden', playerId: p.id })
    const promised = answerPress(g, 'q1', 0).state
    const pr = promised.promises[0]
    expect(pr.kind).toBe('einsatz')
    const next = userLeague(base).played + 1
    expect(pr.due).toBe(next + 1)
    // erstes Spiel ohne Einsatz: Versprechen bleibt offen
    const waiting = structuredClone(promised)
    resolvePromises(waiting, { matchday: next, outcome: 'S', opponentId: '', minutes: {} })
    expect(waiting.promises).toHaveLength(1)
    // eingehalten
    const kept = structuredClone(waiting)
    resolvePromises(kept, { matchday: next + 1, outcome: 'S', opponentId: '', minutes: { [p.id]: PROMISED_MINUTES } })
    expect(kept.promises).toHaveLength(0)
    expect(moraleOf(kept.players[p.id])).toBeGreaterThan(moraleOf(waiting.players[p.id]))
    // gebrochen
    const broken = structuredClone(waiting)
    resolvePromises(broken, { matchday: next + 1, outcome: 'S', opponentId: '', minutes: { [p.id]: 10 } })
    expect(broken.promises).toHaveLength(0)
    expect(moraleOf(broken.players[p.id])).toBeLessThan(moraleOf(waiting.players[p.id]) - 10)
  })

  it('verfällt mit dem nächsten Spieltag und wird im Spielverlauf geprüft', () => {
    let g = afterRounds(7, 1)
    const q = g.press!.questions[0]
    g = playRound(g)
    expect(g.press!.questions.some((x) => x.id === q.id)).toBe(false)
  })

  it('keine Pressekonferenz ohne Job oder nach Saisonende', () => {
    const g = afterRounds(8, 1)
    g.gameOver = true
    expect(pressConference(g, createRng(1))).toBeNull()
  })
})

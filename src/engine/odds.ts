// Siegchance: Die Spiel-Engine spielt eine Partie viele Male durch – mit den
// Aufstellungen, Taktiken und dem Zustand der Spieler, wie sie jetzt sind.
// Zufällig sind nur Tagesform und Spielverlauf. Jeder Durchlauf hat einen
// festen Seed (Partie-ID + Nummer); dieselbe Lage ergibt so immer dieselbe
// Prognose, und eine geänderte Taktik zeigt ihre Wirkung statt Zufallsrauschen.
// Den echten Seed des Spiels benutzt die Prognose nie – sie verrät kein Ergebnis.
import type { GameState, Side } from '../types'
import { createCupMatch, nextFixture } from './cup'
import { createEuroMatch } from './euro'
import { runToEnd, totalScore, TUNING, type MatchState } from './match'
import { createRng, hashSeed } from './rng'
import { createMatchState } from './season'

/** Durchläufe vor dem Anpfiff */
export const ODDS_RUNS = 400
/** Durchläufe während des Spiels (es bleibt weniger Spielzeit) */
export const LIVE_ODDS_RUNS = 300

/** Ausgang aus Sicht des eigenen Vereins */
export interface Odds {
  runs: number
  /** Anteile 0–1: Sieg, Unentschieden, Niederlage dieser Partie (im K.-o.-Spiel nach regulärer Spielzeit) */
  win: number
  draw: number
  loss: number
  /** K.-o.-Spiel (Pokal, Europapokal-Rückspiel) */
  knockout: boolean
  /** Weiterkommen (nur K.-o.) */
  advance: number
  /** Verlängerung oder Elfmeterschießen (nur K.-o.) */
  extra: number
  /** durchschnittliche Tore dieser Partie [eigene, gegnerische] */
  goals: [number, number]
}

/** Zwischenstand einer laufenden Berechnung */
export interface OddsTally {
  runs: number
  win: number
  draw: number
  loss: number
  advance: number
  extra: number
  goalsFor: number
  goalsAgainst: number
}

export const emptyTally = (): OddsTally => ({ runs: 0, win: 0, draw: 0, loss: 0, advance: 0, extra: 0, goalsFor: 0, goalsAgainst: 0 })

/** Was die Prognose braucht: Ausgangslage, eigene Seite und Grund-Seed */
export interface OddsInput {
  start: MatchState
  side: Side
  seed: number
}

const clampDayForm = (x: number) => Math.max(0.9, Math.min(1.1, x))

/** Ein Durchlauf (verändert nichts am Ausgangszustand) */
function runOnce(input: OddsInput, i: number, tally: OddsTally): void {
  const st = structuredClone(input.start)
  const rng = createRng(hashSeed(`${input.seed}:${i}`))
  // Vor dem Anpfiff ist auch die Tagesform offen
  if (st.minute === 0 && !st.shootout) {
    st.home.dayForm = clampDayForm(rng.normal(1, TUNING.dayFormSd))
    st.away.dayForm = clampDayForm(rng.normal(1, TUNING.dayFormSd))
  }
  // Der Rest des Spiels: Wechsel übernimmt der Co-Trainer
  st.home.autoSubs = true
  st.away.autoSubs = true
  st.rngState = rng.int(0, 0xffffffff)
  runToEnd(st)

  const own = input.side === 'home' ? 0 : 1
  const opp = 1 - own
  tally.runs++
  tally.goalsFor += st.score[own]
  tally.goalsAgainst += st.score[opp]
  if (st.knockout) {
    if (st.extraTime) tally.extra++
    const [h, a] = totalScore(st)
    const pens = st.shootout?.score
    const ownWins = pens ? pens[own] > pens[opp] : (own === 0 ? h > a : a > h)
    if (ownWins) tally.advance++
  }
  // Ausgang der Partie; im K.-o.-Spiel zählt die reguläre Spielzeit (Verlängerung = Remis)
  if (st.knockout && st.extraTime) tally.draw++
  else if (st.score[own] > st.score[opp]) tally.win++
  else if (st.score[own] === st.score[opp]) tally.draw++
  else tally.loss++
}

/** Durchläufe `from` bis `from + count - 1` zum Zwischenstand hinzufügen (für die Berechnung in Häppchen) */
export function addRuns(input: OddsInput, tally: OddsTally, from: number, count: number): OddsTally {
  for (let i = from; i < from + count; i++) runOnce(input, i, tally)
  return tally
}

/** Zwischenstand als Anteile */
export function oddsOf(tally: OddsTally, knockout: boolean): Odds {
  const n = Math.max(1, tally.runs)
  return {
    runs: tally.runs,
    win: tally.win / n,
    draw: tally.draw / n,
    loss: tally.loss / n,
    knockout,
    advance: tally.advance / n,
    extra: tally.extra / n,
    goals: [tally.goalsFor / n, tally.goalsAgainst / n],
  }
}

/** Prognose in einem Rutsch (Tests, Auswertungen) */
export function matchOdds(input: OddsInput, runs = ODDS_RUNS): Odds {
  return oddsOf(addRuns(input, emptyTally(), 0, runs), input.start.knockout)
}

/**
 * Ausgangslage des nächsten eigenen Spiels (Liga, Pokal oder Europapokal), so wie
 * es angepfiffen würde: eigene Aufstellung, Taktik, Training und Trainerstab,
 * Gegner mit seiner KI-Aufstellung. null ohne anstehendes Spiel.
 */
export function nextMatchOddsInput(state: GameState): OddsInput | null {
  if (state.gameOver || state.seasonEnded) return null
  const next = nextFixture(state)
  if (!next) return null
  if (next.kind === 'liga') {
    const m = next.match
    return { start: createMatchState(state, m, true), side: m.homeId === state.userTeamId ? 'home' : 'away', seed: hashSeed(`odds:${m.id}`) }
  }
  const { match } = next.kind === 'pokal' ? createCupMatch(state, next.tie, true) : createEuroMatch(state, next, true)
  return { start: match, side: next.tie.homeId === state.userTeamId ? 'home' : 'away', seed: hashSeed(`odds:${next.tie.id}`) }
}

/** Prozent ohne Rundungsfehler: Die drei Werte ergeben zusammen genau 100 */
export function percents(values: number[]): number[] {
  const raw = values.map((v) => v * 100)
  const floors = raw.map(Math.floor)
  let rest = 100 - floors.reduce((a, b) => a + b, 0)
  const order = raw.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac)
  for (const { i } of order) {
    if (rest <= 0) break
    floors[i]++
    rest--
  }
  return floors
}

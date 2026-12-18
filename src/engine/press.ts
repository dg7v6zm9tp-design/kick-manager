// Pressekonferenzen: Nach jedem Ligaspieltag ein bis zwei Fragen zum Ergebnis,
// zum nächsten Gegner oder zu Unruhe im Kader. Antworten wirken auf die Moral,
// das Vorstandsvertrauen und manchmal die Vereinskasse. Ankündigungen werden
// nach den nächsten Spielen überprüft.
import type { GameState, Player, PressConference, PressPromise, PressQuestion, PressTopic } from '../types'
import { book } from './finance'
import { changeMorale, moraleOf, SETTLED, teamMoraleChange } from './morale'
import { newsItem, playerName, squadOf, teamById, userLeague } from './query'
import type { Rng } from './rng'
import { formatMoney, roundMoney } from './value'

/** Wirkung einer Antwort */
interface Effect {
  team?: number
  player?: number
  board?: number
  /** Geldstrafe des Verbands */
  fine?: boolean
  promise?: PressPromise['kind']
  reaction: string
}

interface TopicDef {
  questions: string[]
  answers: { label: string; effect: Effect }[]
}

/** {opp} = Gegner, {name} = Spieler, {n} = Serienlänge */
const TOPICS: Record<PressTopic, TopicDef> = {
  sieg: {
    questions: ['Starker Auftritt gegen {opp}. Was hat heute den Unterschied gemacht?', 'Drei Punkte gegen {opp} – wie zufrieden sind Sie?'],
    answers: [
      { label: 'Die ganze Mannschaft hat überragend gearbeitet.', effect: { team: 3, reaction: 'Die Mannschaft freut sich über das Lob.' } },
      { label: '{name} war heute der Unterschied.', effect: { player: 8, reaction: '{name} ist stolz auf das Sonderlob.' } },
      {
        label: 'Wir dürfen jetzt nicht abheben.',
        effect: { team: -1, board: 2, reaction: 'Der Vorstand mag die Bodenständigkeit, einige Spieler hätten sich mehr Lob gewünscht.' },
      },
    ],
  },
  remis: {
    questions: ['Ein Punkt gegen {opp} – gewonnener oder verlorener Punkt?', 'Unentschieden gegen {opp}. Wie fällt Ihr Fazit aus?'],
    answers: [
      { label: 'Ein verdienter Punkt, darauf bauen wir auf.', effect: { team: 2, reaction: 'Die Spieler nehmen das Lob gerne mit.' } },
      { label: 'Zwei verlorene Punkte, das ärgert mich.', effect: { team: -2, board: 2, reaction: 'Der Vorstand teilt den Ehrgeiz, die Mannschaft ist geknickt.' } },
      { label: 'Unterm Strich ein gerechtes Ergebnis.', effect: { reaction: 'Die Antwort sorgt für wenig Aufsehen.' } },
    ],
  },
  niederlage: {
    questions: ['Die Niederlage gegen {opp} – was ist schiefgelaufen?', 'Null Punkte gegen {opp}. Woran hat es gelegen?'],
    answers: [
      { label: 'Ich stelle mich vor die Mannschaft.', effect: { team: 3, board: -2, reaction: 'Die Spieler rechnen dir das hoch an, der Vorstand hätte klarere Worte erwartet.' } },
      { label: 'Mit dieser Einstellung gewinnt man kein Spiel.', effect: { team: -4, board: 3, reaction: 'Die öffentliche Kritik sitzt. Der Vorstand begrüßt die klare Ansage.' } },
      { label: 'Der Schiedsrichter hat das Spiel entschieden.', effect: { team: 2, board: -1, fine: true, reaction: 'Die Mannschaft fühlt sich verstanden – der Verband nicht.' } },
    ],
  },
  serie: {
    questions: ['{n} Siege in Folge – wie weit kann es für Ihre Mannschaft gehen?', 'Die Serie hält schon {n} Spiele. Was ist noch drin?'],
    answers: [
      {
        label: 'Wir wollen ganz nach oben.',
        effect: { team: 3, board: 2, promise: 'ungeschlagen', reaction: 'Eine Kampfansage. Das nächste Spiel darf jetzt nicht verloren gehen.' },
      },
      { label: 'Wir schauen nur auf das nächste Spiel.', effect: { team: 1, reaction: 'Eine Antwort, die niemandem wehtut.' } },
      { label: 'Wir hatten auch etwas Glück.', effect: { team: -2, board: 1, reaction: 'Die Spieler hören das nicht gerne.' } },
    ],
  },
  krise: {
    questions: ['{n} Niederlagen am Stück – steckt Ihre Mannschaft in der Krise?', 'Schon {n} Pleiten in Serie. Wie kommen Sie da heraus?'],
    answers: [
      { label: 'Wir halten zusammen und kommen da raus.', effect: { team: 3, board: -1, reaction: 'Die Mannschaft rückt zusammen.' } },
      { label: 'Jeder muss sich seinen Platz neu verdienen.', effect: { team: -3, board: 2, reaction: 'Der Konkurrenzkampf ist eröffnet, die Stimmung angespannt.' } },
      { label: 'Ich übernehme die volle Verantwortung.', effect: { team: 1, board: 3, reaction: 'Der Vorstand schätzt die Haltung.' } },
    ],
  },
  vorschau: {
    questions: ['Als Nächstes wartet {opp}. Was erwarten Sie?', 'Wie gehen Sie das Spiel gegen {opp} an?'],
    answers: [
      { label: 'Wir holen die drei Punkte.', effect: { team: 2, promise: 'sieg', reaction: 'Eine klare Ansage – jetzt muss der Sieg her.' } },
      { label: 'Ein offenes Spiel, wir sind gut vorbereitet.', effect: { reaction: 'Eine sachliche Antwort.' } },
      { label: '{opp} ist klarer Favorit.', effect: { team: -1, promise: 'aussenseiter', reaction: 'Du nimmst den Druck raus. Punkte wären jetzt eine Überraschung.' } },
    ],
  },
  unzufrieden: {
    questions: ['{name} soll mit seiner Rolle unzufrieden sein. Wie reagieren Sie?', 'Man hört, {name} wolle mehr spielen. Bekommt er seine Chance?'],
    answers: [
      { label: 'Er bekommt seine Chance.', effect: { player: 10, promise: 'einsatz', reaction: '{name} nimmt dich beim Wort: Er erwartet in den nächsten zwei Ligaspielen mindestens 30 Minuten.' } },
      { label: 'Jeder muss sich im Training anbieten.', effect: { player: -4, team: 1, reaction: '{name} ist enttäuscht, der Rest der Mannschaft ist angespornt.' } },
      { label: 'Kein Kommentar zu internen Angelegenheiten.', effect: { player: -1, reaction: 'Die Spekulationen gehen weiter.' } },
    ],
  },
  wechsel: {
    questions: ['{name} möchte den Verein verlassen. Lassen Sie ihn ziehen?', 'Steht {name} vor dem Abschied?'],
    answers: [
      { label: 'Bei einem passenden Angebot ja.', effect: { player: 12, reaction: '{name} hofft auf ein Angebot. Lehnst du eines ab, ist er umso enttäuschter.' } },
      { label: 'Er hat Vertrag und bleibt.', effect: { player: -8, team: 1, board: 1, reaction: '{name} ist sauer, der Vorstand findet die Haltung richtig.' } },
      { label: 'Wir reden in Ruhe miteinander.', effect: { player: 4, reaction: '{name} fühlt sich ernst genommen.' } },
    ],
  },
  druck: {
    questions: ['Der Vorstand soll unruhig sein. Wackelt Ihr Stuhl?', 'Wie lange haben Sie noch Zeit, die Wende zu schaffen?'],
    answers: [
      { label: 'Ich spüre das volle Vertrauen.', effect: { team: 2, board: -2, reaction: 'Die Mannschaft glaubt dir, der Vorstand findet die Antwort keck.' } },
      { label: 'Wir arbeiten hart, die Ergebnisse kommen.', effect: { board: 2, reaction: 'Der Vorstand gibt dir etwas Rückendeckung.' } },
      { label: 'Kein Kommentar.', effect: { board: -1, reaction: 'Die Zeitungen spekulieren weiter.' } },
    ],
  },
}

/** Wirkung eingehaltener (true) und gebrochener (false) Ankündigungen */
const PROMISE: Record<PressPromise['kind'], Record<'kept' | 'broken', { team?: number; player?: number; board?: number; text: string }>> = {
  sieg: {
    kept: { team: 2, board: 3, text: 'Versprochen, gehalten: Der angekündigte Sieg gegen {opp} ist da.' },
    broken: { team: -3, board: -4, text: 'Der angekündigte Sieg gegen {opp} blieb aus. Der Vorstand ist verstimmt.' },
  },
  aussenseiter: {
    kept: { team: 3, board: 2, text: 'Der Außenseiter punktet: Gegen {opp} gab es mehr als erwartet.' },
    broken: { text: '' },
  },
  ungeschlagen: {
    kept: { team: 1, board: 1, text: 'Die Kampfansage hält: Auch gegen {opp} gab es keine Niederlage.' },
    broken: { team: -2, board: -4, text: 'Nach der großen Ankündigung verliert die Mannschaft gegen {opp}.' },
  },
  einsatz: {
    kept: { player: 6, text: '{name} hat die versprochene Chance bekommen.' },
    broken: { player: -15, team: -2, text: '{name} wartet vergeblich auf die versprochene Chance und ist tief enttäuscht.' },
  },
}

/** Mindestminuten für eine versprochene Chance */
export const PROMISED_MINUTES = 30
/** Ligaspiele, in denen die Chance kommen muss */
const CHANCE_WINDOW = 2

function fill(text: string, state: Pick<GameState, 'teams' | 'players'>, q: Pick<PressQuestion, 'playerId' | 'opponentId' | 'count'>): string {
  const p = q.playerId ? state.players[q.playerId] : undefined
  const opp = q.opponentId ? state.teams.find((t) => t.id === q.opponentId) : undefined
  return text
    .replaceAll('{name}', p ? playerName(p) : 'Er')
    .replaceAll('{opp}', opp?.name ?? 'der Gegner')
    .replaceAll('{n}', String(q.count ?? 3))
}

export interface PressView {
  question: string
  answers: string[]
}

/** Text einer Frage und ihrer Antworten */
export function pressView(state: Pick<GameState, 'teams' | 'players'>, q: PressQuestion): PressView {
  const def = TOPICS[q.topic]
  return {
    question: fill(def.questions[q.variant % def.questions.length], state, q),
    answers: def.answers.map((a) => fill(a.label, state, q)),
  }
}

/** Geldstrafe für Schiedsrichterkritik */
export function refereeFine(state: Pick<GameState, 'teams' | 'userTeamId'>): number {
  return Math.max(500, roundMoney(teamById(state, state.userTeamId).salaryBudget * 0.002))
}

/** Eigene Ligaergebnisse der Saison (S/U/N), ältestes zuerst */
function userResults(state: GameState): ('S' | 'U' | 'N')[] {
  const league = userLeague(state)
  const out: ('S' | 'U' | 'N')[] = []
  for (const md of league.matchdays.slice(0, league.played)) {
    const m = md.find((x) => x.homeId === state.userTeamId || x.awayId === state.userTeamId)
    if (!m?.result) continue
    const own = m.homeId === state.userTeamId ? m.result.homeGoals : m.result.awayGoals
    const opp = m.homeId === state.userTeamId ? m.result.awayGoals : m.result.homeGoals
    out.push(own > opp ? 'S' : own === opp ? 'U' : 'N')
  }
  return out
}

function streak(results: ('S' | 'U' | 'N')[], kind: 'S' | 'N'): number {
  let n = 0
  for (let i = results.length - 1; i >= 0 && results[i] === kind; i--) n++
  return n
}

/** Gegner des eigenen Vereins am Spieltag mit dieser Nummer (1-basiert) */
function opponentAt(state: GameState, matchday: number): string | undefined {
  const m = userLeague(state).matchdays[matchday - 1]?.find((x) => x.homeId === state.userTeamId || x.awayId === state.userTeamId)
  return m ? (m.homeId === state.userTeamId ? m.awayId : m.homeId) : undefined
}

/** Bester eigener Spieler des letzten Ligaspiels nach Note */
function bestOwn(state: GameState): Player | undefined {
  const league = userLeague(state)
  const m = league.matchdays[league.played - 1]?.find((x) => x.homeId === state.userTeamId || x.awayId === state.userTeamId)
  const grades = m?.result?.grades ?? {}
  let best: Player | undefined
  let bg = Infinity
  for (const [id, g] of Object.entries(grades)) {
    const p = state.players[id]
    if (p?.teamId === state.userTeamId && g < bg) {
      bg = g
      best = p
    }
  }
  return best
}

/**
 * Pressekonferenz nach dem gerade gespielten Ligaspieltag (null, wenn es keine gibt).
 * Nutzt den übergebenen Zufallsgenerator.
 */
export function pressConference(state: GameState, rng: Rng): PressConference | null {
  const league = userLeague(state)
  if (state.gameOver || state.seasonEnded || league.played === 0 || league.played >= league.matchdays.length) return null
  const results = userResults(state)
  const last = results[results.length - 1]
  if (!last) return null
  const lastOpp = opponentAt(state, league.played)
  const questions: PressQuestion[] = []
  const q = (topic: PressTopic, extra: Partial<PressQuestion> = {}): PressQuestion => ({
    id: `pk${state.nextId++}`,
    topic,
    variant: rng.int(0, TOPICS[topic].questions.length - 1),
    ...extra,
  })

  // 1. Frage: das letzte Ergebnis (oder die Serie)
  const wins = streak(results, 'S')
  const losses = streak(results, 'N')
  if (wins >= 3 && rng.chance(0.7)) questions.push(q('serie', { count: wins }))
  else if (losses >= 3) questions.push(q('krise', { count: losses }))
  else if (last === 'S') {
    const best = bestOwn(state)
    if (best) questions.push(q('sieg', { opponentId: lastOpp, playerId: best.id }))
  } else questions.push(q(last === 'U' ? 'remis' : 'niederlage', { opponentId: lastOpp }))

  // 2. Frage: Unruhe im Kader, Druck vom Vorstand oder der nächste Gegner
  const promised = new Set(state.promises.map((p) => p.playerId).filter(Boolean))
  const squad = squadOf(state, state.userTeamId).filter((p) => !promised.has(p.id))
  const leaving = squad.filter((p) => p.wantsOut)
  const unhappy = squad.filter((p) => !p.wantsOut && moraleOf(p) < SETTLED)
  const nextOpp = opponentAt(state, league.played + 1)
  const pendingMatch = state.promises.some((p) => p.kind !== 'einsatz')
  if (leaving.length > 0 && rng.chance(0.25)) questions.push(q('wechsel', { playerId: rng.pick(leaving).id }))
  else if (unhappy.length > 0 && rng.chance(0.3)) questions.push(q('unzufrieden', { playerId: rng.pick(unhappy).id }))
  else if (state.boardConfidence < 35 && rng.chance(0.5)) questions.push(q('druck'))
  else if (nextOpp && !pendingMatch && rng.chance(0.6)) questions.push(q('vorschau', { opponentId: nextOpp }))

  return { season: state.season.number, matchday: league.played, questions }
}

/** Erzeugt die Pressekonferenz im Spielstand (verändert state) */
export function schedulePress(state: GameState, rng: Rng): void {
  state.press = pressConference(state, rng)
}

export interface PressAnswerResult {
  state: GameState
  message: string
}

function effectText(e: { team?: number; player?: number; board?: number }, fine?: number): string {
  const sign = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`)
  const parts: string[] = []
  if (e.team) parts.push(`Moral Mannschaft ${sign(e.team)}`)
  if (e.player) parts.push(`Moral Spieler ${sign(e.player)}`)
  if (e.board) parts.push(`Vorstand ${sign(e.board)}`)
  if (fine) parts.push(`Strafe ${formatMoney(fine)}`)
  return parts.join(' · ')
}

/** Beantwortet eine Frage der laufenden Pressekonferenz */
export function answerPress(prev: GameState, questionId: string, answer: number): PressAnswerResult {
  const q0 = prev.press?.questions.find((x) => x.id === questionId)
  if (!q0) return { state: prev, message: 'Die Frage ist nicht mehr aktuell.' }
  if (q0.answered !== undefined) return { state: prev, message: 'Die Frage ist schon beantwortet.' }
  const def = TOPICS[q0.topic].answers[answer]
  if (!def) return { state: prev, message: 'Unbekannte Antwort.' }
  const state = structuredClone(prev)
  const q = state.press!.questions.find((x) => x.id === questionId)!
  const e = def.effect
  const player = q.playerId ? state.players[q.playerId] : undefined
  if (e.team) teamMoraleChange(state, e.team)
  if (e.player && player) changeMorale(state, player, e.player)
  if (e.board) state.boardConfidence = Math.max(0, Math.min(100, state.boardConfidence + e.board))
  let fine = 0
  if (e.fine) {
    fine = refereeFine(state)
    book(state, state.userTeamId, -fine, 'strafe', 'Geldstrafe wegen Schiedsrichterkritik')
  }
  if (e.promise) {
    const next = userLeague(state).played + 1
    state.promises.push({
      kind: e.promise,
      ...(e.promise === 'einsatz' ? { playerId: q.playerId, due: next + CHANCE_WINDOW - 1 } : { opponentId: q.opponentId ?? opponentAt(state, next), due: next }),
    })
  }
  const effects = effectText(e, fine)
  q.answered = answer
  q.reaction = fill(e.reaction, state, q) + (effects ? ` (${effects})` : '')
  return { state, message: q.reaction }
}

/** Offene Fragen der Pressekonferenz */
export function openQuestions(state: Pick<GameState, 'press'>): PressQuestion[] {
  return state.press?.questions.filter((q) => q.answered === undefined) ?? []
}

export interface PromiseMatch {
  /** Nummer des Ligaspieltags */
  matchday: number
  outcome: 'S' | 'U' | 'N'
  opponentId: string
  minutes: Record<string, number>
}

/** Prüft Ankündigungen nach einem eigenen Ligaspiel (verändert state) */
export function resolvePromises(state: GameState, match: PromiseMatch): void {
  const keep: PressPromise[] = []
  for (const pr of state.promises) {
    let verdict: boolean
    if (pr.kind === 'einsatz') {
      const p = pr.playerId ? state.players[pr.playerId] : undefined
      if (!p || p.teamId !== state.userTeamId) continue
      if ((match.minutes[p.id] ?? 0) >= PROMISED_MINUTES) verdict = true
      else if (match.matchday < pr.due) {
        keep.push(pr)
        continue
      }
      // Verletzt oder gesperrt: Das Versprechen verfällt ohne Folgen
      else if (p.injuredMatches > 0 || p.suspendedMatches > 0) continue
      else verdict = false
    } else {
      if (match.matchday < pr.due) {
        keep.push(pr)
        continue
      }
      verdict = pr.kind === 'sieg' ? match.outcome === 'S' : match.outcome !== 'N'
    }
    const fx = PROMISE[pr.kind][verdict ? 'kept' : 'broken']
    const player = pr.playerId ? state.players[pr.playerId] : undefined
    if (fx.team) teamMoraleChange(state, fx.team)
    if (fx.player && player) changeMorale(state, player, fx.player)
    if (fx.board) state.boardConfidence = Math.max(0, Math.min(100, state.boardConfidence + fx.board))
    if (fx.text) state.news.push(newsItem(state, fill(fx.text, state, { playerId: pr.playerId, opponentId: pr.opponentId }), verdict ? 'info' : 'vorstand'))
  }
  state.promises = keep
}

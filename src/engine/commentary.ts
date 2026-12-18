// Erzeugt abwechslungsreiche Tickertexte aus Match-Ereignissen.
import { ASSIST_SUFFIX, COMMENTARY, SET_PIECE_COMMENTARY, TRAIT_COMMENTARY, type SetPieceOutcome } from '../data/commentary'
import type { MatchEvent, MatchEventType } from '../types'
import { createRng, hashSeed } from './rng'

export interface TickerContext {
  home: string
  away: string
  stadium: string
  /** z. B. "Spieltag 5" oder "DFB-Pokal, 1. Runde" */
  round: string
  /** Anzeigename eines Spielers */
  name: (id: string | undefined) => string
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? '')
}

/** Spielstand für den Ticker: im Elfmeterschießen dessen Stand, am Ende mit Zusatz */
export function standText(e: MatchEvent): string {
  const score = `${e.score[0]}:${e.score[1]}`
  if (e.type === 'penScored' || e.type === 'penMissed') return e.pens ? `${e.pens[0]}:${e.pens[1]}` : score
  if (e.type === 'fulltime' && e.pens) return `${score} n. V., ${e.pens[0]}:${e.pens[1]} i. E.`
  if (e.type === 'fulltime' && e.minute > 90) return `${score} n. V.`
  return score
}

/**
 * Tickertexte für alle Ereignisse. Deterministisch (gleiche Eingabe, gleiche
 * Texte) und ohne Wiederholung, solange es unbenutzte Varianten gibt.
 */
export function buildTicker(events: MatchEvent[], ctx: TickerContext, seed: number | string): string[] {
  const rng = createRng(typeof seed === 'string' ? hashSeed(seed) : seed)
  const used = new Map<string, number[]>()

  const choose = (key: MatchEventType | 'assist' | `${string}:${string}`, options: string[]): string => {
    const history = used.get(key) ?? []
    const fresh = options.map((_, i) => i).filter((i) => !history.includes(i))
    const pool = fresh.length > 0 ? fresh : options.map((_, i) => i).filter((i) => i !== history[history.length - 1])
    const i = rng.pick(pool)
    const next = fresh.length > 0 ? [...history, i] : [i]
    used.set(key, next)
    return options[i]
  }

  return events.map((e) => {
    const team = e.side === 'home' ? ctx.home : e.side === 'away' ? ctx.away : ''
    const opponent = e.side === 'home' ? ctx.away : e.side === 'away' ? ctx.home : ''
    const values: Record<string, string> = {
      spieler: ctx.name(e.playerId),
      team,
      gegner: opponent,
      vorlage: ctx.name(e.assistId),
      torwart: e.type === 'save' && e.assistId ? ctx.name(e.assistId) : 'der Torwart',
      rein: ctx.name(e.inId),
      raus: ctx.name(e.playerId),
      stand: standText(e),
      heim: ctx.home,
      gast: ctx.away,
      stadion: ctx.stadium,
      runde: ctx.round,
    }
    const setPiece = e.setPiece ? SET_PIECE_COMMENTARY[e.setPiece][e.type as SetPieceOutcome] : undefined
    const trait = e.trait ? TRAIT_COMMENTARY[e.trait]?.[e.type] : undefined
    let text = trait
      ? fill(choose(`${e.trait}:${e.type}`, trait), values)
      : setPiece
        ? fill(choose(`${e.setPiece}:${e.type}`, setPiece), values)
        : fill(choose(e.type, COMMENTARY[e.type]), values)
    if (e.type === 'goal' && e.assistId) text += ' ' + fill(choose('assist', ASSIST_SUFFIX), values)
    return text
  })
}

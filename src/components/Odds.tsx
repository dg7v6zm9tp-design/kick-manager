// Siegchance: Berechnung in kleinen Häppchen (die Oberfläche bleibt flüssig) und Anzeige.
import { useEffect, useReducer, useRef } from 'react'
import { addRuns, emptyTally, nextMatchOddsInput, ODDS_RUNS, oddsOf, percents, type Odds, type OddsInput } from '../engine/odds'
import type { GameState } from '../types'

/** Rechenzeit je Häppchen in Millisekunden */
const SLICE_MS = 12

const inputCache = new WeakMap<GameState, OddsInput | null>()
const oddsCache = new WeakMap<OddsInput, Odds>()

/** Ausgangslage des nächsten Spiels, einmal je Spielstand gebaut */
function nextInput(game: GameState): OddsInput | null {
  if (!inputCache.has(game)) inputCache.set(game, nextMatchOddsInput(game))
  return inputCache.get(game) ?? null
}

/**
 * Prognose zu einer Ausgangslage. Solange gerechnet wird, liefert sie mit `keep`
 * das letzte Ergebnis weiter (live), sonst null.
 */
export function useOdds(input: OddsInput | null, runs: number, keep = false): { odds: Odds | null; pending: boolean; previous: Odds | null } {
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  const last = useRef<Odds | null>(null)
  const before = useRef<Odds | null>(null)
  const cached = input ? oddsCache.get(input) : undefined

  useEffect(() => {
    if (!input || oddsCache.has(input)) return
    let cancelled = false
    const tally = emptyTally()
    let done = 0
    let timer = 0
    const step = () => {
      if (cancelled) return
      const t0 = performance.now()
      while (done < runs && performance.now() - t0 < SLICE_MS) {
        addRuns(input, tally, done, 1)
        done++
      }
      if (done < runs) timer = window.setTimeout(step, 0)
      else {
        oddsCache.set(input, oddsOf(tally, input.start.knockout))
        rerender()
      }
    }
    timer = window.setTimeout(step, 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [input, runs])

  if (cached && cached !== last.current) {
    before.current = last.current
    last.current = cached
  }
  return { odds: cached ?? (keep ? last.current : null), pending: !!input && !cached, previous: before.current }
}

/** Prognose für das nächste eigene Spiel (geteilt zwischen Übersicht und Taktik) */
export function useNextMatchOdds(game: GameState, keep = false) {
  return useOdds(nextInput(game), ODDS_RUNS, keep)
}

const pct = (n: number) => `${n} %`
const SEG = { S: 'bg-win', U: 'bg-draw', N: 'bg-loss' } as const

function Letter({ k }: { k: 'S' | 'U' | 'N' }) {
  return <span className={`grid size-5 shrink-0 place-items-center rounded text-[11px] font-bold text-night ${SEG[k]}`}>{k}</span>
}

/** Balken mit Sieg, Remis, Niederlage bzw. Weiterkommen; Buchstabe und Text, nie nur Farbe */
export function OddsBar({ odds, pending, previous, light = false, showGoals = true }: { odds: Odds | null; pending: boolean; previous?: Odds | null; light?: boolean; showGoals?: boolean }) {
  const mut = light ? 'text-white/75' : 'text-mut'
  if (!odds) {
    return (
      <div className={`text-sm ${mut}`} role="status">
        Siegchance wird berechnet …
      </div>
    )
  }
  const [w, d, l] = percents([odds.win, odds.draw, odds.loss])
  const delta = previous ? percents([odds.win, odds.draw, odds.loss])[0] - percents([previous.win, previous.draw, previous.loss])[0] : 0
  const parts: ['S' | 'U' | 'N', string, number][] = odds.knockout
    ? [
        ['S', 'Sieg in 90 Min.', w],
        ['U', 'Verlängerung', d],
        ['N', 'Niederlage', l],
      ]
    : [
        ['S', 'Sieg', w],
        ['U', 'Remis', d],
        ['N', 'Niederlage', l],
      ]
  const [adv, out] = percents([odds.advance, 1 - odds.advance])
  return (
    <div className={`grid gap-1.5 transition-opacity ${pending ? 'opacity-75' : ''}`} aria-busy={pending}>
      {odds.knockout && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-semibold">
            Weiterkommen <span className="num">{pct(adv)}</span>
          </span>
          <span className={`text-sm ${mut}`}>
            Ausscheiden <span className="num">{pct(out)}</span>
          </span>
        </div>
      )}
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {parts.map(([k, , v]) => (v > 0 ? <div key={k} className={SEG[k]} style={{ width: `${v}%` }} /> : null))}
      </div>
      <div className="grid grid-cols-3 gap-1 text-sm">
        {parts.map(([k, label, v], i) => (
          <div key={k} className={`flex min-w-0 items-center gap-1.5 ${i === 1 ? 'justify-center' : i === 2 ? 'justify-end' : ''}`}>
            <Letter k={k} />
            <span className="min-w-0">
              <span className={`block truncate text-xs leading-tight ${mut}`}>{label}</span>
              <span className="font-semibold num">{pct(v)}</span>
            </span>
          </div>
        ))}
      </div>
      {(showGoals || delta !== 0) && (
        <div className={`flex flex-wrap justify-between gap-x-3 text-xs ${mut}`}>
          {showGoals && (
            <span className="num">
              Ø Tore in der Prognose {odds.goals[0].toFixed(1).replace('.', ',')} : {odds.goals[1].toFixed(1).replace('.', ',')}
            </span>
          )}
          {delta !== 0 && (
            <span className="font-semibold num">
              {delta > 0 ? '▲' : '▼'} Sieg {delta > 0 ? '+' : '−'}
              {Math.abs(delta)} {Math.abs(delta) === 1 ? 'Prozentpunkt' : 'Prozentpunkte'} gegenüber vorher
            </span>
          )}
        </div>
      )}
    </div>
  )
}

/** Erklärung zur Berechnung */
export function OddsInfo({ light = false }: { light?: boolean }) {
  return (
    <details className={`text-xs ${light ? 'text-white/80' : 'text-mut'}`}>
      <summary className="min-h-9 cursor-pointer py-2 font-semibold">Wie wird die Siegchance berechnet?</summary>
      <p className="pb-1">
        Die Spiel-Engine spielt die Partie {ODDS_RUNS}-mal durch – mit deiner aktuellen Aufstellung und Taktik gegen die voraussichtliche Aufstellung
        des Gegners. Es zählt dasselbe wie im echten Spiel: Stärke der Spieler und ob sie auf ihrer Position spielen, Form, Frische, Moral,
        Eigenschaften, Kapitän, Formation, Spielstil, Pressing und Anweisungen, Heimvorteil, Training und Trainerstab. Zufällig sind nur Tagesform
        und Spielverlauf. Im Live-Spiel rechnet sie ab dem aktuellen Spielstand neu (Tore, Karten, Wechsel, Müdigkeit) – dann zählt auch die Tagesform, die
        sich im Spiel zeigt.
      </p>
    </details>
  )
}

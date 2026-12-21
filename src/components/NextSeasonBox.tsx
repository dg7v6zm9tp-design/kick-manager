import type { GameState } from '../types'
import { financePlan, nextEtat } from '../engine/etat'
import { formatMoney } from '../engine/value'
import { describeRaises, nextSeasonView } from '../engine/wages'

const moveText = { auf: 'nach dem Aufstieg', ab: 'nach dem Abstieg' } as const

/**
 * Nach dem letzten Spieltag: Gehälter, Gehaltsrahmen und Finanzplan der neuen Saison.
 * Dagegen werden Verlängerungen jetzt gerechnet.
 */
export function NextSeasonBox({ game }: { game: GameState }) {
  const view = nextSeasonView(game)
  const frame = nextEtat(game)
  if (!view || !frame) return null
  const plan = financePlan(game)
  const free = frame.wageFrame - view.payroll
  const why = view.move === 'ab' ? 'nach dem Abstieg gesunken' : describeRaises(view.parts, formatMoney)
  return (
    <div className="grid gap-1 rounded-xl bg-panel2 p-3 text-sm">
      <div className="font-semibold">Neue Saison{view.move ? ` (${moveText[view.move]})` : ''}</div>
      <div className="flex justify-between gap-3">
        <span>Gehälter, die weiterlaufen</span>
        <span className="shrink-0 whitespace-nowrap font-semibold num">{formatMoney(view.payroll)}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span>Gehaltsrahmen voraussichtlich</span>
        <span className="shrink-0 whitespace-nowrap font-semibold num">{formatMoney(frame.wageFrame)}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span>{free >= 0 ? 'Im Rahmen frei' : 'Über dem Rahmen'}</span>
        <span className={`shrink-0 whitespace-nowrap font-semibold num ${free >= 0 ? 'text-win' : 'text-loss'}`}>
          {free >= 0 ? '✓' : '⚠'} {formatMoney(Math.abs(free))}
        </span>
      </div>
      <div className="flex justify-between gap-3">
        <span>Finanzplan Ende nächster Saison</span>
        <span className={`shrink-0 whitespace-nowrap font-semibold num ${plan.end >= 0 ? 'text-win' : 'text-loss'}`}>
          {plan.end >= 0 ? '✓' : '⚠'} {plan.end < 0 && '−'}
          {formatMoney(Math.abs(plan.end))}
        </span>
      </div>
      <p className="text-xs text-mut">
        Wirtschaftskraft {formatMoney(view.economy)}
        {why ? ` (${why})` : ''}. Wer ausläuft oder nur ausgeliehen ist, zählt nicht mehr, verliehene Spieler kommen zurück. Hart begrenzt ist nur der
        Finanzplan; über dem Gehaltsrahmen wird der Vorstand unruhig.
      </p>
    </div>
  )
}

import { DIFFICULTY_LABEL, DIFFICULTY_STARS, scenarioStatus } from '../engine/scenarios'
import type { GameState } from '../types'
import { Card } from './ui'

const STATUS = {
  laeuft: { icon: '⏳', label: 'läuft', cls: 'bg-panel2 text-ink' },
  geschafft: { icon: '✓', label: 'geschafft', cls: 'bg-win/20 text-ink' },
  gescheitert: { icon: '✗', label: 'gescheitert', cls: 'bg-loss/20 text-ink' },
} as const

export function Stars({ n, max = 3, className = '' }: { n: number; max?: number; className?: string }) {
  return (
    <span className={`whitespace-nowrap ${className}`} aria-label={`${n} von ${max} Sternen`} role="img">
      <span aria-hidden className="text-club">
        {'★'.repeat(n)}
      </span>
      <span aria-hidden className="text-mut/50">
        {'☆'.repeat(Math.max(0, max - n))}
      </span>
    </span>
  )
}

/** Übersicht: Stand des Szenarios dieser Karriere */
export function ScenarioCard({ game }: { game: GameState }) {
  const s = scenarioStatus(game)
  if (!s) return null
  const { def, run, progress, left } = s
  const st = STATUS[run.status]
  return (
    <Card className="grid gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wide text-mut">Szenario · {DIFFICULTY_LABEL[run.difficulty]}</div>
          <h3 className="font-display text-xl font-bold leading-tight">{def.title}</h3>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${st.cls}`}>
          <span aria-hidden>{st.icon} </span>
          {st.label}
        </span>
      </div>
      <p className="text-sm">{def.goal(run.difficulty)}</p>
      {run.status === 'laeuft' ? (
        <dl className="grid grid-cols-2 gap-2 rounded-xl bg-panel2 p-3 text-sm">
          <div className="col-span-2">
            <dt className="text-xs text-mut">Stand</dt>
            <dd className="font-semibold">{progress}</dd>
          </div>
          <div>
            <dt className="text-xs text-mut">Zeit</dt>
            <dd className="font-semibold num">
              {left} {left === 1 ? 'Saison' : 'Saisons'} übrig
            </dd>
          </div>
          <div>
            <dt className="text-xs text-mut">Belohnung</dt>
            <dd>
              <Stars n={DIFFICULTY_STARS[run.difficulty]} />
            </dd>
          </div>
        </dl>
      ) : run.status === 'geschafft' ? (
        <p className="text-sm text-mut">
          Geschafft in {run.seasons} {run.seasons === 1 ? 'Saison' : 'Saisons'} ({run.ended}) – <Stars n={DIFFICULTY_STARS[run.difficulty]} />. Die Karriere geht frei weiter.
        </p>
      ) : (
        <p className="text-sm text-mut">
          {run.reason} ({run.ended}). Die Karriere geht frei weiter – ein neuer Versuch startet über „Szenarien“ im Startbildschirm.
        </p>
      )}
    </Card>
  )
}

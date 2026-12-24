import { useState } from 'react'
import { Stars } from '../components/ScenarioCard'
import { Button, Card, Segmented } from '../components/ui'
import { attemptsFor, bestDifficulty, bestRun, overallProgress, starsFor } from '../engine/scenarioprogress'
import { DIFFICULTIES, DIFFICULTY_LABEL, DIFFICULTY_STARS, DIFFICULTY_TEXT, SCENARIOS, type ScenarioDef } from '../engine/scenarios'
import { useGame } from '../store/game'
import type { Difficulty } from '../types'

/** Szenarien: Auswahl, Schwierigkeitsgrad und Gesamtfortschritt über alle Spielstände */
export function ScenariosScreen() {
  const go = useGame((s) => s.go)
  const newSetup = useGame((s) => s.newSetup)
  const progress = useGame((s) => s.scenarioProgress)
  const setupOpts = useGame((s) => s.setupOpts)
  const [difficulty, setDifficulty] = useState<Difficulty>(setupOpts.difficulty)
  const total = overallProgress(progress)
  const pct = Math.round(total.share * 100)
  const label = DIFFICULTY_LABEL[difficulty]

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-6" style={{ marginTop: 'env(safe-area-inset-top)' }}>
      <button className="min-h-11 text-sm font-semibold text-mut hover:text-ink" onClick={() => go('start')}>
        <span aria-hidden>← </span>Startbildschirm
      </button>
      <h1 className="font-display text-4xl font-bold leading-tight">Szenarien</h1>
      <p className="mt-1 text-mut">Herausforderungen mit festem Startverein, Ziel und Frist. Jeder Erfolg bringt Sterne – auf Schwer drei.</p>

      <Card className="mt-4 grid gap-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-mut">Gesamtfortschritt</div>
            <div className="font-display text-2xl font-bold">{total.title}</div>
          </div>
          <div className="text-right">
            <div className="font-display text-3xl font-bold leading-none num">
              {total.stars}
              <span className="text-base text-mut">/{total.max}</span>
            </div>
            <div className="text-xs text-mut">Sterne</div>
          </div>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-panel2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Gesamtfortschritt">
          <div className="h-full rounded-full bg-club" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-sm text-mut num">
          {pct} % · {total.solved} von {SCENARIOS.length} Szenarien geschafft · {total.perfect} auf Schwer
          {total.next ? ` · nächster Rang „${total.next.title}“ ab ${total.next.stars} Sternen` : ''}
        </p>
        <p className="text-xs text-mut">Gilt für alle Spielstände auf diesem Gerät – auch wenn du einen Spielstand löschst.</p>
      </Card>

      <div className="mt-4 grid gap-1">
        <Segmented label="Schwierigkeitsgrad" value={label} options={DIFFICULTIES.map((d) => DIFFICULTY_LABEL[d])} onChange={(l) => setDifficulty(DIFFICULTIES.find((d) => DIFFICULTY_LABEL[d] === l)!)} />
        <p className="text-xs text-mut">
          {DIFFICULTY_TEXT[difficulty]}. Ein Erfolg bringt <Stars n={DIFFICULTY_STARS[difficulty]} />.
        </p>
      </div>

      <ul className="mt-4 grid gap-3">
        {SCENARIOS.map((s) => (
          <ScenarioItem key={s.id} def={s} difficulty={difficulty} onStart={() => newSetup(undefined, undefined, { scenario: s.id, difficulty })} />
        ))}
      </ul>
    </div>
  )
}

function ScenarioItem({ def, difficulty, onStart }: { def: ScenarioDef; difficulty: Difficulty; onStart: () => void }) {
  const progress = useGame((s) => s.scenarioProgress)
  const stars = starsFor(progress, def.id)
  const best = bestDifficulty(progress, def.id)
  const tries = attemptsFor(progress, def.id)
  const fastest = bestRun(progress, def.id, difficulty)
  const n = def.seasons[difficulty]
  return (
    <li>
      <Card className="grid gap-2">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-xl font-bold leading-tight">{def.title}</h2>
          <Stars n={stars} className="text-lg" />
        </div>
        <p className="text-sm text-mut">{def.story}</p>
        <dl className="grid gap-1 rounded-xl bg-panel2 p-3 text-sm">
          <div>
            <dt className="inline text-mut">Start: </dt>
            <dd className="inline">{def.start}</dd>
          </div>
          <div>
            <dt className="inline text-mut">Ziel: </dt>
            <dd className="inline font-semibold">{def.goal(difficulty)}</dd>
          </div>
          <div>
            <dt className="inline text-mut">Zeit: </dt>
            <dd className="inline num">
              {n} {n === 1 ? 'Saison' : 'Saisons'}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-mut num">
          {tries.total === 0
            ? 'Noch nicht versucht'
            : `${tries.total} ${tries.total === 1 ? 'Versuch' : 'Versuche'} · ${tries.won} geschafft · ${tries.lost} gescheitert${tries.running ? ` · ${tries.running} offen` : ''}`}
          {best ? ` · bestes Ergebnis: ${DIFFICULTY_LABEL[best]}` : ''}
          {fastest ? ` · Bestzeit ${DIFFICULTY_LABEL[difficulty]}: ${fastest.seasons} ${fastest.seasons === 1 ? 'Saison' : 'Saisons'} mit ${fastest.club}` : ''}
        </p>
        <Button onClick={onStart}>Starten ({DIFFICULTY_LABEL[difficulty]})</Button>
      </Card>
    </li>
  )
}

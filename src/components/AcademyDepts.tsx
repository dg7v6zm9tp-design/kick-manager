import { useState } from 'react'
import { ACADEMY_LEVELS, academyLevel, academyRep, deptBlocker, deptBuildCost, deptUpkeep, DEPTS, hasBuiltDept, hasDept, repEffects, repLabel } from '../engine/academy'
import { repFloor } from '../engine/academyrep'
import { teamById } from '../engine/query'
import { formatMoney } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState } from '../types'
import { Feedback } from './TransferActions'
import { Button, Card, Title } from './ui'

/** Abteilungen der Akademie: bauen, Wirkung, Kosten */
export function DeptCard({ game }: { game: GameState }) {
  const setDept = useGame((s) => s.setDept)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const team = teamById(game, game.userTeamId)
  const level = academyLevel(game)
  const built = DEPTS.filter((d) => hasBuiltDept(game, d.id)).length
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Abteilungen</Title>
        <p className="text-sm text-mut">
          {built} von {DEPTS.length} gebaut. Jede Abteilung kostet einmalig und jährlich Unterhalt; manche brauchen eine größere Akademie.
        </p>
      </div>
      <ul className="grid gap-2">
        {DEPTS.map((d) => {
          const has = hasBuiltDept(game, d.id)
          const active = hasDept(game, d.id)
          const blocker = has ? null : deptBlocker(game, d.id)
          const locked = level < d.minLevel
          return (
            <li key={d.id} className="grid gap-1 rounded-xl bg-panel2 p-3">
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0">
                  <span className="font-semibold">{d.name}</span>
                  <span className={`ml-2 text-xs font-semibold ${active ? 'text-win' : has ? 'text-draw' : 'text-mut'}`}>
                    {active ? '✓ in Betrieb' : has ? '! ruht – Akademie zu klein' : locked ? `ab ${ACADEMY_LEVELS[d.minLevel].name}` : 'nicht gebaut'}
                  </span>
                </span>
              </div>
              <p className="text-sm text-mut">{d.effect}</p>
              <p className="text-xs text-mut num">
                {has ? '' : `Bau ${formatMoney(deptBuildCost(team, d.id))} · `}Unterhalt {formatMoney(deptUpkeep(team, d.id))}/Saison
              </p>
              {!game.gameOver &&
                (has ? (
                  <Button variant="ghost" className="justify-self-start" onClick={() => setFb(setDept(d.id, false))}>
                    Schließen
                  </Button>
                ) : (
                  <Button className="justify-self-start" disabled={!!blocker} title={blocker ?? undefined} onClick={() => setFb(setDept(d.id, true))}>
                    Bauen
                  </Button>
                ))}
              {!has && blocker && !locked && <p className="text-xs text-mut">{blocker}</p>}
            </li>
          )
        })}
      </ul>
      <Feedback fb={fb} />
    </Card>
  )
}

/** Ruf der Akademie mit Wirkung und letzter Änderung */
export function RepCard({ game }: { game: GameState }) {
  const rep = academyRep(game)
  const fx = repEffects(rep)
  const change = game.repChange?.season === game.season.number ? game.repChange : null
  return (
    <Card className="grid gap-2">
      <Title>Ruf der Akademie</Title>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-3xl font-bold num">{rep}</span>
        <span className="text-sm text-mut">von 100 · {repLabel(rep)}</span>
      </div>
      <div role="meter" aria-label="Ruf der Akademie" aria-valuemin={0} aria-valuemax={100} aria-valuenow={rep} className="h-2 overflow-hidden rounded-full bg-panel2">
        <div className="h-full rounded-full bg-club" style={{ width: `${rep}%` }} />
      </div>
      {change && (
        <p className="text-sm num">
          Zum Saisonstart{' '}
          <b className={change.delta > 0 ? 'text-win' : change.delta < 0 ? 'text-loss' : ''}>
            {change.delta > 0 ? '▲ +' : change.delta < 0 ? '▼ ' : '± '}
            {change.delta}
          </b>
          {change.reasons.length > 0 ? ` – ${change.reasons.join(', ')}` : ''}
        </p>
      )}
      <p className="text-sm text-mut">
        Steigt mit Eigengewächsen, die bei den Profis spielen, Nationalspielern, teuren Verkäufen und Jugendtiteln. Ohne Erfolge sinkt er bis auf{' '}
        {repFloor(game)} (Ausbaustufe und Abteilungen).
      </p>
      <p className="text-sm">
        Wirkung beim Sichtungstag: {fx.candidates > 0 ? `${fx.candidates} Kandidaten mehr, ` : ''}
        {fx.quality >= 0 ? 'bessere' : 'schwächere'} Talente, andere Vereine schnappen {fx.snatch < 1 ? `${Math.round((1 - fx.snatch) * 100)} % seltener` : `${Math.round((fx.snatch - 1) * 100)} % öfter`} zu.
      </p>
    </Card>
  )
}

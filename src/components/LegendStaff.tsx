import { useState } from 'react'
import { alumniOf, hireLegendBlocker, legendLevel, legendOnStaff, legendRoles, legendSalary, type Alumnus } from '../engine/legends'
import { spanLabel } from '../engine/museum'
import { teamById } from '../engine/query'
import { LEGEND_DISCOUNT, STAFF, STAFF_LEVELS } from '../engine/staff'
import { formatMoney } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState } from '../types'
import { PersonFace } from './Face'
import { Feedback } from './TransferActions'

const SHOWN = 5

/** Ehemalige, die in den Trainerstab zurückkehren können */
export function LegendStaff({ game }: { game: GameState }) {
  const [all, setAll] = useState(false)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const alumni = alumniOf(game)
  const list = all ? alumni : alumni.slice(0, SHOWN)
  return (
    <div className="grid gap-2">
      <div>
        <h3 className="font-display text-xl font-bold">Vereinslegenden</h3>
        <p className="text-xs text-mut">
          Ehemalige mit mindestens 40 Spielen für den Verein kommen zurück: {Math.round(LEGEND_DISCOUNT * 100)} % günstiger als der Markt, die Fans freuen sich.
          Wie gut sie arbeiten, hängt von ihrer Zeit als Spieler ab.
        </p>
      </div>
      <Feedback fb={fb} />
      {alumni.length === 0 ? (
        <p className="text-sm text-mut">Noch keine Ehemaligen. Wer lange für den Verein spielt und die Karriere beendet, taucht hier auf.</p>
      ) : (
        <ul className="grid gap-2">
          {list.map((a) => (
            <AlumnusRow key={a.id} game={game} a={a} onResult={setFb} />
          ))}
        </ul>
      )}
      {alumni.length > SHOWN && (
        <button className="min-h-10 text-sm font-semibold text-mut underline-offset-4 hover:underline" onClick={() => setAll(!all)}>
          {all ? 'Weniger zeigen' : `Alle ${alumni.length} zeigen`}
        </button>
      )}
    </div>
  )
}

function AlumnusRow({ game, a, onResult }: { game: GameState; a: Alumnus; onResult: (fb: TransferFeedback) => void }) {
  const hire = useGame((s) => s.hireLegend)
  const team = teamById(game, game.userTeamId)
  const level = legendLevel(a)
  const busy = legendOnStaff(game, a.id)
  return (
    <li className="grid gap-2 rounded-xl bg-panel2 p-3">
      <div className="flex items-center gap-3">
        <PersonFace person={a} colors={team.colors} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="truncate font-semibold">
              {a.firstName} {a.lastName}
            </span>
            <span className="text-xs text-mut">{STAFF_LEVELS[level]}</span>
          </div>
          <div className="text-xs text-mut num">
            {a.position} · {a.apps} Spiele, {a.goals} Tore · {a.historic ? 'vor deiner Zeit' : spanLabel(a.from, a.to)} · {a.age} Jahre
          </div>
          {busy && <div className="text-xs font-semibold text-win">✓ arbeitet als {STAFF[busy].label}</div>}
        </div>
      </div>
      {!busy && (
        <div className="grid grid-cols-2 gap-1.5">
          {legendRoles(a).map((role) => {
            const blocker = hireLegendBlocker(game, a, role)
            const current = game.staff[role]
            return (
              <button
                key={role}
                disabled={!!blocker}
                title={blocker ?? (current ? `${current.name} müsste dafür gehen` : undefined)}
                onClick={() => onResult(hire(a.id, role))}
                className="grid min-h-11 content-center rounded-lg bg-panel px-2 text-center text-xs font-semibold hover:bg-line disabled:opacity-40"
              >
                <span>Als {STAFF[role].label}</span>
                <span className="text-[11px] font-normal text-mut num">
                  {formatMoney(legendSalary(game, a, role))}
                  {current ? ` · ersetzt Stufe ${current.level}` : ''}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </li>
  )
}

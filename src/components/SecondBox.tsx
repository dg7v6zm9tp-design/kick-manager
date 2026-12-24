import { useState } from 'react'
import { secondOf, secondStatsOf, toFirstBlocker, toSecondBlocker } from '../engine/second'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, Player } from '../types'
import { Feedback } from './TransferActions'
import { Button } from './ui'

/** Spielerkarte: zwischen Profikader und U23 wechseln */
export function SecondBox({ game, player }: { game: GameState; player: Player }) {
  const toSecond = useGame((s) => s.toSecond)
  const toFirst = useGame((s) => s.toFirst)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  if (!secondOf(game) || player.teamId !== game.userTeamId) return fb ? <Feedback fb={fb} /> : null
  const inSecond = player.u23 === game.userTeamId
  const st = secondStatsOf(game, player.id)
  const blocker = inSecond ? toFirstBlocker(game, player) : toSecondBlocker(game, player)
  return (
    <div className="grid gap-2 rounded-2xl bg-panel2 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <span className="font-semibold">{inSecond ? 'Spielt in der U23' : 'Profikader'}</span>
        {(inSecond || st.apps > 0) && (
          <span className="text-mut num">
            U23: {st.apps} Spiele · {st.goals} Tore · {st.assists} Vorl.
          </span>
        )}
      </div>
      <Button variant="ghost" disabled={!!blocker} title={blocker ?? undefined} onClick={() => setFb(inSecond ? toFirst(player.id) : toSecond(player.id))}>
        {inSecond ? 'In den Profikader holen' : 'In die U23 schicken'}
      </Button>
      {blocker && !fb && <p className="text-xs text-mut">{blocker}</p>}
      <Feedback fb={fb} />
    </div>
  )
}

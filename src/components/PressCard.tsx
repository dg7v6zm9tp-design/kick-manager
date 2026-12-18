import { useState } from 'react'
import { openQuestions, pressView } from '../engine/press'
import { playerName } from '../engine/query'
import { useGame } from '../store/game'
import type { GameState, PressPromise } from '../types'
import { Button, Card, Title } from './ui'

/** Offene Ankündigung als kurzer Text */
export function promiseText(game: GameState, pr: PressPromise): string {
  const opp = pr.opponentId ? game.teams.find((t) => t.id === pr.opponentId)?.shortName : undefined
  const p = pr.playerId ? game.players[pr.playerId] : undefined
  switch (pr.kind) {
    case 'sieg':
      return `Sieg gegen ${opp ?? 'den nächsten Gegner'} angekündigt`
    case 'aussenseiter':
      return `Gegen ${opp ?? 'den nächsten Gegner'} als Außenseiter eingestuft`
    case 'ungeschlagen':
      return `Gegen ${opp ?? 'den nächsten Gegner'} soll die Serie halten`
    case 'einsatz':
      return `${p ? playerName(p) : 'Ein Spieler'} erwartet bis zum ${pr.due}. Spieltag mindestens 30 Minuten`
  }
}

/** Pressekonferenz vor dem nächsten Ligaspiel: Fragen mit je drei Antworten */
export function PressCard() {
  const game = useGame((s) => s.game)!
  const answer = useGame((s) => s.answerPress)
  const [open, setOpen] = useState(true)
  const press = game.press
  if (!press || game.gameOver || press.questions.length === 0) return null
  const pending = openQuestions(game).length
  return (
    <Card className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <Title>Pressekonferenz</Title>
        <button className="min-h-11 shrink-0 px-2 text-sm font-semibold text-club" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Einklappen' : pending > 0 ? `${pending} offen` : 'Anzeigen'}
        </button>
      </div>
      {open && (
        <>
          {press.questions.map((q) => {
            const view = pressView(game, q)
            return (
              <div key={q.id} className="grid gap-2 rounded-xl bg-panel2 p-3">
                <p className="font-semibold">„{view.question}“</p>
                {q.answered === undefined ? (
                  <div className="grid gap-1.5">
                    {view.answers.map((a, i) => (
                      <Button key={i} variant="ghost" className="justify-start bg-panel text-left text-sm font-medium" onClick={() => answer(q.id, i)}>
                        {a}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-1 text-sm">
                    <p className="text-mut">Deine Antwort: {view.answers[q.answered]}</p>
                    <p>{q.reaction}</p>
                  </div>
                )}
              </div>
            )
          })}
          <p className="text-xs text-mut">Antworten wirken auf die Moral und den Vorstand. Unbeantwortete Fragen verfallen mit dem nächsten Spiel.</p>
        </>
      )}
      {game.promises.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {game.promises.map((pr, i) => (
            <li key={i} className="rounded-lg bg-club/10 px-3 py-1.5">
              {promiseText(game, pr)}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

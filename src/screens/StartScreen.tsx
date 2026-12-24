import { useState } from 'react'
import { SaveSlots } from '../components/SaveSlots'
import { ImportSave } from '../components/SaveTransfer'
import { Stadium } from '../components/Stadium'
import { Button } from '../components/ui'
import { useGame } from '../store/game'
import { listSlots } from '../store/storage'
import { overallProgress } from '../engine/scenarioprogress'

export function StartScreen() {
  const newSetup = useGame((s) => s.newSetup)
  const game = useGame((s) => s.game)
  const go = useGame((s) => s.go)
  const [panel, setPanel] = useState<'laden' | 'import' | null>(null)
  const hasSaves = listSlots().some((s) => s.meta)
  const team = game?.teams.find((t) => t.id === game.userTeamId)
  const total = overallProgress(useGame((s) => s.scenarioProgress))

  return (
    <div className="flex min-h-full flex-col">
      <div className="relative h-[46vh] min-h-64 overflow-hidden">
        <Stadium />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-night to-transparent" />
      </div>
      <div className="mx-auto w-full max-w-md flex-1 px-5 pb-10">
        <h1 className="font-display text-5xl font-bold leading-none tracking-tight">Kick Manager</h1>
        <p className="mt-3 text-mut">
          Übernimm einen Verein, stell die Elf auf, handle am Transfermarkt und erlebe jedes Spiel im Live-Ticker.
        </p>
        <div className="mt-6 grid gap-3">
          {game && team && (
            <Button
              onClick={() => go(game.seasonEnded || game.gameOver ? 'saisonende' : 'uebersicht')}
              className="min-h-14 text-lg"
            >
              <span className="grid leading-tight">
                <span>Weiterspielen</span>
                <span className="text-xs font-normal opacity-85">
                  {team.name} · Saison {game.season.label}
                  {game.gameOver ? ' · ohne Verein' : game.seasonEnded ? ' · Saisonende' : ` · Spieltag ${game.season.played + 1}`}
                </span>
              </span>
            </Button>
          )}
          <Button variant={game ? 'ghost' : 'primary'} onClick={() => newSetup()} className="min-h-12 text-lg">
            Neues Spiel
          </Button>
          <Button variant="ghost" onClick={() => go('szenarien')} className="min-h-12">
            <span className="grid leading-tight">
              <span>Szenarien</span>
              <span className="text-xs font-normal text-mut num">
                {total.title} · {total.stars} von {total.max} Sternen
              </span>
            </span>
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="ghost" disabled={!hasSaves} aria-expanded={panel === 'laden'} onClick={() => setPanel(panel === 'laden' ? null : 'laden')}>
              Spielstand laden
            </Button>
            <Button variant="ghost" aria-expanded={panel === 'import'} onClick={() => setPanel(panel === 'import' ? null : 'import')}>
              Importieren
            </Button>
          </div>
          {panel === 'laden' && <SaveSlots mode="load" />}
          {panel === 'import' && <ImportSave />}
        </div>
      </div>
    </div>
  )
}

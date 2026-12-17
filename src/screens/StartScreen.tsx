import { Stadium } from '../components/Stadium'
import { Button } from '../components/ui'
import { useGame } from '../store/game'

export function StartScreen() {
  const newSetup = useGame((s) => s.newSetup)
  return (
    <div className="flex min-h-full flex-col">
      <div className="relative h-[52vh] min-h-72 overflow-hidden">
        <Stadium />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-night to-transparent" />
      </div>
      <div className="mx-auto w-full max-w-md flex-1 px-5 pb-10">
        <h1 className="font-display text-5xl font-bold leading-none tracking-tight">Kick Manager</h1>
        <p className="mt-3 text-mut">
          Übernimm einen Verein, stell die Elf auf, handle am Transfermarkt und erlebe jedes Spiel im Live-Ticker.
        </p>
        <div className="mt-6 grid gap-3">
          <Button onClick={() => newSetup()} className="min-h-12 text-lg">
            Neues Spiel
          </Button>
        </div>
      </div>
    </div>
  )
}

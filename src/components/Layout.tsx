import type { ReactNode } from 'react'
import { userLeague } from '../engine/query'
import { useGame, type Screen } from '../store/game'
import { Crest } from './Crest'
import { IconBoard, IconGrounds, IconHome, IconMenu, IconShirt, IconSwap, IconTable } from './Icons'

const NAV: { id: Screen; label: string; Icon: (p: { className?: string }) => ReactNode }[] = [
  { id: 'uebersicht', label: 'Übersicht', Icon: IconHome },
  { id: 'kader', label: 'Kader', Icon: IconShirt },
  { id: 'taktik', label: 'Taktik', Icon: IconBoard },
  { id: 'liga', label: 'Liga', Icon: IconTable },
  { id: 'markt', label: 'Markt', Icon: IconSwap },
  { id: 'gelaende', label: 'Verein', Icon: IconGrounds },
]

export function Layout({ children }: { children: ReactNode }) {
  const game = useGame((s) => s.game)
  const screen = useGame((s) => s.screen)
  const go = useGame((s) => s.go)
  if (!game) return <>{children}</>
  const team = game.teams.find((t) => t.id === game.userTeamId)!
  const league = userLeague(game)
  const rounds = league.matchdays.length
  const md = Math.min(game.season.played + 1, rounds)
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-night/95 backdrop-blur" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2">
          <Crest team={team} size={34} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-xl font-bold leading-tight">{team.name}</div>
            <div className="text-xs text-mut num">
              {league.short} · {game.season.label} · {game.seasonEnded ? 'Saisonende' : `Spieltag ${md}/${rounds}`}
            </div>
          </div>
          <button
            onClick={() => go('menue')}
            className="grid size-11 place-items-center rounded-xl text-mut hover:bg-panel hover:text-ink"
            aria-label="Menü"
          >
            <IconMenu />
          </button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-4">{children}</main>
      <nav
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-night/95 backdrop-blur"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Hauptnavigation"
      >
        <div className="mx-auto grid max-w-5xl grid-cols-6">
          {NAV.map(({ id, label, Icon }) => {
            const active =
              screen === id ||
              (id === 'markt' && screen === 'finanzen') ||
              (id === 'gelaende' && (screen === 'verein' || screen === 'museum' || screen === 'chronik')) ||
              (id === 'kader' && (screen === 'jugend' || screen === 'u23')) ||
              (id === 'liga' && screen === 'statistik')
            return (
              <button
                key={id}
                onClick={() => go(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? 'text-club' : 'text-mut hover:text-ink'}`}
              >
                <Icon className="size-6" />
                {label}
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

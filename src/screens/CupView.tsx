import { useEffect, useRef, useState } from 'react'
import { Crest } from '../components/Crest'
import { MatchLine } from '../components/MatchLine'
import { Card, Empty } from '../components/ui'
import { cupOf, involves } from '../engine/cup'
import { teamById } from '../engine/season'
import type { Cup, GameState } from '../types'

const SHORT: Record<string, string> = { Achtelfinale: 'AF', Viertelfinale: 'VF', Halbfinale: 'HF', Finale: 'Finale' }

/** Pokalansicht: Wettbewerb wählen, Runden durchblättern */
export function CupView({ game }: { game: GameState }) {
  const own = cupOf(game, game.userTeamId)
  const [kind, setKind] = useState(own?.kind ?? game.cups[0]?.kind)
  const cup = game.cups.find((c) => c.kind === kind) ?? game.cups[0]
  if (!cup) {
    return (
      <Card>
        <Empty>In dieser Saison gibt es keine Pokalspiele.</Empty>
      </Card>
    )
  }
  return (
    <div className="grid gap-3">
      <label className="grid gap-1">
        <span className="sr-only">Wettbewerb</span>
        <select
          value={cup.kind}
          onChange={(e) => setKind(e.target.value as Cup['kind'])}
          className="min-h-11 rounded-xl border border-line bg-panel px-3 text-base font-semibold"
        >
          {game.cups.map((c) => (
            <option key={c.kind} value={c.kind}>
              {c.name}
              {c === own ? ' (dein Pokal)' : ''}
            </option>
          ))}
        </select>
      </label>
      <CupRounds key={cup.kind} game={game} cup={cup} isOwn={cup === own} />
    </div>
  )
}

function CupRounds({ game, cup, isOwn }: { game: GameState; cup: Cup; isOwn: boolean }) {
  const last = cup.rounds.length - 1
  const [ri, setRi] = useState(Math.min(cup.current, last))
  const round = cup.rounds[ri]
  const user = game.userTeamId
  const out = isOwn && cup.rounds.some((r) => r.ties.some((t) => involves(t, user) && t.result && t.result.winnerId !== user))
  const ties = round.ties.slice().sort((a, b) => Number(involves(b, user)) - Number(involves(a, user)))
  const winner = cup.winnerId ? teamById(game, cup.winnerId) : null
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    el?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [ri])
  return (
    <div className="grid gap-3">
      {winner ? (
        <Card className="flex items-center gap-3">
          <Crest team={winner} size={44} />
          <div>
            <div className="text-xs text-mut">Pokalsieger {game.season.label}</div>
            <div className="font-display text-2xl font-bold leading-tight">{winner.name}</div>
          </div>
        </Card>
      ) : (
        isOwn && (
          <p className="text-sm text-mut">
            {out ? 'Dein Verein ist ausgeschieden.' : 'Dein Verein ist noch im Wettbewerb.'} Prämien gibt es für jede erreichte Runde.
          </p>
        )
      )}
      <div ref={strip} className="flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Runde">
        {cup.rounds.map((r, i) => (
          <button
            key={r.name}
            role="tab"
            aria-selected={ri === i}
            onClick={() => setRi(i)}
            className={`min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold num ${ri === i ? 'bg-club text-club-ink' : i < cup.current ? 'bg-panel text-ink' : i === cup.current ? 'bg-panel2 text-ink ring-1 ring-club' : 'bg-panel text-mut'}`}
          >
            {SHORT[r.name] ?? r.name}
          </button>
        ))}
      </div>
      <Card>
        <div className="mb-2 text-sm text-mut">
          {round.name} · {round.at === 0 ? 'vor dem 1. Spieltag' : `vor dem ${round.at + 1}. Spieltag`}
          {round.ties[0]?.neutral ? ' · Olympiastadion Berlin' : ''}
        </div>
        {ties.length === 0 ? (
          <Empty>Noch nicht ausgelost.</Empty>
        ) : (
          <div className="grid gap-1">
            {ties.map((t) => (
              <MatchLine key={t.id} game={game} match={t} />
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}

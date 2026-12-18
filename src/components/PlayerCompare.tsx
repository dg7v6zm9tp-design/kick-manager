import { useState } from 'react'
import { compareCandidates, comparePlayers, compareScore, type Better, type CompareScope } from '../engine/compare'
import { positionGroup } from '../engine/lineup'
import { playerName } from '../engine/query'
import { traitsOf } from '../engine/traits'
import type { GameState, Player, PositionGroup } from '../types'
import { Crest } from './Crest'
import { PlayerAvatar, PlayerFace } from './Face'
import { PosBadge, TraitChip } from './PlayerBits'
import { Tabs } from './ui'

const GROUPS: (PositionGroup | 'alle')[] = ['alle', 'Tor', 'Abwehr', 'Mittelfeld', 'Sturm']

function teamLabel(game: GameState, p: Player): string {
  if (p.teamId === null) return 'vereinslos'
  const t = game.teams.find((x) => x.id === p.teamId)
  return t ? t.shortName : '–'
}

/** Auswahl des zweiten Spielers */
export function ComparePicker({ game, player, onPick }: { game: GameState; player: Player; onPick: (id: string) => void }) {
  const [scope, setScope] = useState<CompareScope>('kader')
  const [group, setGroup] = useState<PositionGroup | 'alle'>(positionGroup(player.position))
  const [query, setQuery] = useState('')
  const list = compareCandidates(game, player, { scope, group: group === 'alle' ? null : group, query })
  return (
    <div className="grid gap-3">
      <Tabs
        value={scope}
        inset
        options={[
          { id: 'kader', label: 'Eigener Kader' },
          { id: 'liga', label: 'Ganze Liga' },
        ]}
        onChange={setScope}
      />
      <div className="flex flex-wrap gap-1" role="group" aria-label="Mannschaftsteil">
        {GROUPS.map((g) => (
          <button
            key={g}
            onClick={() => setGroup(g)}
            aria-pressed={group === g}
            className={`min-h-9 rounded-lg px-2.5 text-xs font-semibold ${group === g ? 'bg-club text-club-ink' : 'bg-panel2 text-mut hover:text-ink'}`}
          >
            {g === 'alle' ? 'Alle' : g}
          </button>
        ))}
      </div>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Name suchen"
        aria-label="Spieler nach Namen suchen"
        className="min-h-11 rounded-xl bg-panel2 px-3 text-sm outline-none ring-1 ring-line placeholder:text-mut focus:ring-club"
      />
      {list.length === 0 ? (
        <p className="py-4 text-center text-sm text-mut">Kein passender Spieler.</p>
      ) : (
        <ul className="grid gap-1">
          {list.map((p) => (
            <li key={p.id}>
              <button onClick={() => onPick(p.id)} className="grid w-full grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-panel2">
                <PlayerAvatar player={p} size={36} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{playerName(p)}</span>
                  <span className="block truncate text-xs text-mut">
                    {teamLabel(game, p)} · {p.age} J.
                  </span>
                </span>
                <span className="text-right font-display text-xl font-bold num">{p.strength}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Value({ text, win }: { text: string; win: boolean }) {
  return (
    <span className={`num ${win ? 'font-bold text-ink' : 'text-mut'}`}>
      {win && (
        <span className="mr-1 text-[10px] text-club" aria-hidden>
          ▲
        </span>
      )}
      {text}
      {win && <span className="sr-only"> (besser)</span>}
    </span>
  )
}

function Head({ game, p }: { game: GameState; p: Player }) {
  const team = p.teamId ? game.teams.find((t) => t.id === p.teamId) : undefined
  return (
    <div className="grid min-w-0 justify-items-center gap-1 text-center">
      <PlayerFace player={p} size={64} className="ring-2 ring-line" />
      <div className="w-full truncate font-display text-lg font-bold leading-tight">{playerName(p)}</div>
      <div className="flex max-w-full items-center gap-1.5 text-xs text-mut">
        <PosBadge pos={p.position} small />
        {team && <Crest team={team} size={16} />}
        <span className="truncate">{teamLabel(game, p)}</span>
      </div>
    </div>
  )
}

/** Zwei Spieler nebeneinander */
export function CompareView({ game, a, b }: { game: GameState; a: Player; b: Player }) {
  const sections = comparePlayers(game, a, b)
  const score = compareScore(sections)
  const ta = traitsOf(a)
  const tb = traitsOf(b)
  const win = (x: Better, side: 'a' | 'b') => x === side
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Head game={game} p={a} />
        <Head game={game} p={b} />
      </div>
      <p className="rounded-xl bg-panel2 px-3 py-2 text-center text-sm">
        {score.a === score.b ? (
          <>Gleichstand: beide liegen in {score.a} Werten vorn.</>
        ) : (
          <>
            <b>{playerName(score.a > score.b ? a : b)}</b> liegt in {Math.max(score.a, score.b)} von {score.a + score.b} Werten vorn.
          </>
        )}
      </p>
      {sections.map((s) => (
        <div key={s.title}>
          <div className="mb-1 text-xs font-semibold text-mut">{s.title}</div>
          <dl className="grid">
            {s.rows.map((r) => (
              <div key={r.label} className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-2 border-t border-line py-1.5 text-sm">
                <dd className="text-left">
                  <Value text={r.a} win={win(r.better, 'a')} />
                </dd>
                <dt className="text-center text-xs text-mut">{r.label}</dt>
                <dd className="text-right">
                  <Value text={r.b} win={win(r.better, 'b')} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      <div>
        <div className="mb-1 text-xs font-semibold text-mut">Eigenschaften</div>
        <div className="grid grid-cols-2 gap-3 border-t border-line pt-2">
          {[ta, tb].map((t, i) => (
            <div key={i} className={`flex flex-wrap gap-1 ${i === 1 ? 'justify-end' : ''}`}>
              {t.length === 0 ? <span className="text-sm text-mut">keine</span> : t.map((id) => <TraitChip key={id} id={id} />)}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { seasonLabel } from '../engine/game'
import { inOwnLeague } from '../engine/market'
import { winterBreak } from '../engine/query'
import { formatMoney } from '../engine/value'
import type { CoachMove, GameState, TransferRecord, TransferRumor } from '../types'
import { Crest } from './Crest'
import { PosBadge } from './PlayerBits'
import { Card, Empty, Title } from './ui'

const RUMOR_STATUS: Record<TransferRumor['status'], { label: string; cls: string }> = {
  offen: { label: 'offen', cls: 'bg-line text-mut' },
  wahr: { label: 'bestätigt', cls: 'bg-win/20 text-win' },
  geplatzt: { label: 'geplatzt', cls: 'bg-loss/20 text-loss' },
}

function windowLabel(game: GameState, matchday: number): string {
  if (matchday === 0) return 'Sommerpause'
  if (matchday === winterBreak(game)) return 'Winterpause'
  return `${matchday}. Spieltag`
}

/** Gerüchte und Wechsel der laufenden und letzten Saison */
export function TransferTicker({ game }: { game: GameState }) {
  const [all, setAll] = useState(false)
  const team = (id: string | null) => (id ? game.teams.find((t) => t.id === id) : undefined)
  const rumors = game.rumors.filter((r) => r.season >= game.season.number - 1).slice(-12).reverse()
  const log = game.transferLog.filter((t) => all || (inOwnLeague(game, t) && !t.flavor)).slice().reverse()
  // nach Saison und Zeitpunkt gruppieren (neueste zuerst)
  const groups: { key: string; label: string; items: TransferRecord[] }[] = []
  for (const t of log) {
    const key = `${t.season}:${t.matchday}`
    let g = groups.find((x) => x.key === key)
    if (!g) {
      g = { key, label: `${seasonLabel(t.season)} · ${windowLabel(game, t.matchday)}`, items: [] }
      groups.push(g)
    }
    g.items.push(t)
  }

  return (
    <div className="grid gap-4">
      <Card className="grid gap-2">
        <Title>Gerüchteküche</Title>
        {rumors.length === 0 ? (
          <Empty>Noch keine Gerüchte. Sie kommen zwei Spieltage vor der Winterpause und vor dem Saisonende.</Empty>
        ) : (
          <ul className="grid gap-1">
            {rumors.map((r) => {
              const from = team(r.fromId)
              const to = team(r.toId)
              const own = r.fromId === game.userTeamId
              return (
                <li key={r.id} className={`grid gap-0.5 rounded-xl px-3 py-2 text-sm ${own ? 'bg-club/10' : 'bg-panel2'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-semibold">{r.player}</span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${RUMOR_STATUS[r.status].cls}`}>{RUMOR_STATUS[r.status].label}</span>
                  </div>
                  <span className="text-xs text-mut">
                    {r.position} · {from?.shortName ?? '?'} → {to?.name ?? '?'}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Title>Wechsel</Title>
          <div className="flex gap-1" role="group" aria-label="Ligen">
            {[
              { v: false, label: 'Eigene Liga' },
              { v: true, label: 'Alle' },
            ].map((o) => (
              <button
                key={o.label}
                aria-pressed={all === o.v}
                onClick={() => setAll(o.v)}
                className={`min-h-11 rounded-full px-3 text-sm font-semibold ${all === o.v ? 'bg-club text-club-ink' : 'bg-panel2 text-mut hover:text-ink'}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        {groups.length === 0 && <Empty>Noch keine Wechsel. Die Vereine kaufen in der Sommer- und Winterpause ein.</Empty>}
        {groups.map((g) => (
          <section key={g.key} className="grid gap-1">
            <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-mut">{g.label}</h3>
            <ul className="grid gap-1">
              {g.items.map((t) => {
                const from = team(t.fromId)
                const to = team(t.toId)
                const own = t.fromId === game.userTeamId || t.toId === game.userTeamId
                return (
                  <li key={t.id} className={`grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-2 rounded-xl px-2 py-2 ${own ? 'bg-club/10' : 'bg-panel2'}`}>
                    <PosBadge pos={t.position} />
                    <span className="grid min-w-0 gap-0.5">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-semibold">{t.player}</span>
                        <span className="shrink-0 text-sm font-semibold num">{t.loan ? `Leihe${t.fee > 0 ? ` · ${formatMoney(t.fee)}` : ''}` : t.fee > 0 ? formatMoney(t.fee) : 'ablösefrei'}</span>
                      </span>
                      <span className="flex items-center justify-between gap-2 text-xs text-mut">
                        <span className="flex min-w-0 items-center gap-1">
                          {from ? <Crest team={from} size={16} /> : null}
                          <span className="truncate">{from?.shortName ?? t.fromName ?? 'vereinslos'}</span>
                          <span aria-hidden>→</span>
                          {to ? <Crest team={to} size={16} /> : null}
                          <span className="truncate">{to?.shortName ?? '?'}</span>
                        </span>
                        <span className="shrink-0 num">
                          {t.age} J.{t.flavor ? '' : ` · St. ${t.strength}`}
                        </span>
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </Card>
      <CoachCarousel game={game} />
    </div>
  )
}

const MOVE_TEXT: Record<CoachMove['kind'], string> = { entlassen: 'muss gehen', ruhestand: 'Ruhestand', neu: 'übernimmt' }

/** Trainerwechsel der laufenden und letzten Saison */
function CoachCarousel({ game }: { game: GameState }) {
  const [all, setAll] = useState(false)
  const own = game.teams.find((t) => t.id === game.userTeamId)
  const team = (id: string | null | undefined) => (id ? game.teams.find((t) => t.id === id) : undefined)
  const moves = (game.coachMoves ?? [])
    .filter((m) => all || (own && (team(m.teamId)?.leagueId === own.leagueId || team(m.fromId)?.leagueId === own.leagueId)))
    .slice()
    .reverse()
  const shown = moves.slice(0, 30)
  const groups: { key: string; label: string; items: CoachMove[] }[] = []
  for (const m of shown) {
    const key = `${m.season}:${m.matchday}`
    let g = groups.find((x) => x.key === key)
    if (!g) {
      g = { key, label: `${seasonLabel(m.season)} · ${windowLabel(game, m.matchday)}`, items: [] }
      groups.push(g)
    }
    g.items.push(m)
  }
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Title>Trainerkarussell</Title>
        <div className="flex gap-1" role="group" aria-label="Ligen">
          {[
            { v: false, label: 'Eigene Liga' },
            { v: true, label: 'Alle' },
          ].map((o) => (
            <button
              key={o.label}
              aria-pressed={all === o.v}
              onClick={() => setAll(o.v)}
              className={`min-h-11 rounded-full px-3 text-sm font-semibold ${all === o.v ? 'bg-club text-club-ink' : 'bg-panel2 text-mut hover:text-ink'}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 && <Empty>Noch keine Trainerwechsel. Erfolglose Trainer müssen ab dem 8. Spieltag oder im Sommer gehen.</Empty>}
      {groups.map((g) => (
        <section key={g.key} className="grid gap-1">
          <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-mut">{g.label}</h3>
          <ul className="grid gap-1">
            {g.items.map((m) => {
              const club = team(m.teamId)
              const from = team(m.fromId)
              return (
                <li key={m.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-2 rounded-xl bg-panel2 px-2 py-2 text-sm">
                  {club ? <Crest team={club} size={20} /> : <span />}
                  <span className="grid min-w-0 gap-0.5">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-semibold">{m.coach}</span>
                      <span className={`shrink-0 text-xs font-semibold ${m.kind === 'entlassen' ? 'text-loss' : 'text-mut'}`}>{MOVE_TEXT[m.kind]}</span>
                    </span>
                    <span className="truncate text-xs text-mut">
                      {club?.name ?? '?'}
                      {m.kind === 'neu' ? ` · ${from ? `kommt von ${from.shortName}` : 'war vereinslos'}` : ''}
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {moves.length > shown.length && <p className="text-xs text-mut">Dazu {moves.length - shown.length} ältere Wechsel.</p>}
    </Card>
  )
}

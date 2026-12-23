// Übersicht der Spielerentwicklung: je Spieler Startwert (Ring) und aktueller Wert (Punkt)
// auf einer gemeinsamen Achse, dazu Kennzahlen und eine Tabellenansicht.
// mode "saison": Saisonstart bis heute bzw. Saisonende; "sommer": Ende der Vorsaison bis Saisonstart.
import { useState } from 'react'
import { devDelta, developmentSummary, seasonDevelopment, summerDevelopment, type DevRow } from '../engine/development'
import { formatMoney } from '../engine/value'
import type { GameState } from '../types'
import { moneyTick, niceTicks, shortSeason } from './chart'
import { PosBadge } from './PlayerBits'
import { PlayerSheet } from './PlayerSheet'
import { Card, Title } from './ui'

type Metric = 'staerke' | 'marktwert'
type Group = 'kader' | 'u19'

const valueOf = (r: DevRow, m: Metric, which: 'from' | 'to') => (m === 'staerke' ? r[which].strength : r[which].value)

const fmtShort = (m: Metric, v: number) => (m === 'staerke' ? String(v) : moneyTick(v))
const fmtLong = (m: Metric, v: number) => (m === 'staerke' ? String(v) : formatMoney(v))

/** Achse: Geld ohne Einheit, nur der letzte Wert mit „Tsd.“ bzw. „Mio.“ */
function axisLabel(m: Metric, v: number, hi: number, last: boolean): string {
  if (m === 'staerke') return String(v)
  const [div, unit] = hi >= 1_000_000 ? [1_000_000, 'Mio.'] : hi >= 1_000 ? [1_000, 'Tsd.'] : [1, '€']
  const n = (v / div).toLocaleString('de-DE', { maximumFractionDigits: 1 })
  return last ? `${n} ${unit}` : n
}

/** Veränderung mit Pfeil und Farbe (nie nur Farbe) */
function Delta({ value, metric }: { value: number; metric: Metric }) {
  if (value === 0) return <span className="text-xs text-mut num">±0</span>
  const text = metric === 'staerke' ? String(Math.abs(value)) : moneyTick(Math.abs(value))
  return (
    <span className={`whitespace-nowrap text-xs font-semibold num ${value > 0 ? 'text-win' : 'text-loss'}`}>
      {value > 0 ? '▲' : '▼'}
      {value > 0 ? '+' : '−'}
      {text}
    </span>
  )
}

export function DevelopmentCard({ game, mode, compact = false, className = '' }: { game: GameState; mode: 'saison' | 'sommer'; compact?: boolean; className?: string }) {
  const [group, setGroup] = useState<Group>('kader')
  const [metric, setMetric] = useState<Metric>('staerke')
  const [table, setTable] = useState(false)
  const [all, setAll] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const build = mode === 'saison' ? seasonDevelopment : summerDevelopment
  const youthRows = build(game, 'u19')
  const base = group === 'u19' && youthRows.length > 0 ? youthRows : build(game, 'kader')
  // nach dem gewählten Wert sortieren, bei Gleichstand nach dem anderen
  const other: Metric = metric === 'staerke' ? 'marktwert' : 'staerke'
  const rows = [...base].sort((a, b) => devDelta(b, metric) - devDelta(a, metric) || devDelta(b, other) - devDelta(a, other) || b.to.strength - a.to.strength)
  const sum = developmentSummary(rows)
  const prevLabel = game.history.find((h) => h.season === game.season.number - 1)?.label
  const fromLabel = mode === 'sommer' ? `Ende ${prevLabel ? shortSeason(prevLabel) : 'Vorsaison'}` : 'Saisonstart'
  const toLabel = mode === 'sommer' ? 'Saisonstart' : game.seasonEnded ? 'Saisonende' : `Spieltag ${game.season.played}`
  const limit = compact ? 5 : 10
  const shown = all || rows.length <= limit + 2 ? rows : rows.slice(0, limit)
  const open = openId ? game.players[openId] : undefined

  return (
    <Card className={`grid content-start gap-3 ${className}`}>
      <div>
        <Title>{mode === 'sommer' ? 'Entwicklung im Sommer' : 'Spielerentwicklung'}</Title>
        <p className="mt-1 text-sm text-mut">
          {mode === 'sommer'
            ? 'Vom Ende der letzten Saison bis zum Saisonstart: Junge Spieler wachsen Richtung Potenzial, ältere bauen ab.'
            : `${fromLabel} bis ${toLabel}: Training, Trainingsgelände und Torwarttrainer. Die große Entwicklung nach Alter und Potenzial kommt in der Sommerpause.`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {youthRows.length > 0 && (
          <div className="flex gap-1 rounded-lg bg-panel2 p-0.5" role="tablist" aria-label="Mannschaft">
            {(['kader', 'u19'] as const).map((g) => (
              <button
                key={g}
                role="tab"
                aria-selected={group === g}
                onClick={() => {
                  setGroup(g)
                  setAll(false)
                }}
                className={`min-h-9 rounded-md px-3 text-xs font-semibold ${group === g ? 'bg-club text-club-ink' : 'text-mut hover:text-ink'}`}
              >
                {g === 'kader' ? 'Profis' : 'Jugend'}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-1 rounded-lg bg-panel2 p-0.5" role="tablist" aria-label="Wert">
          {(['staerke', 'marktwert'] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={metric === m}
              onClick={() => setMetric(m)}
              className={`min-h-9 rounded-md px-3 text-xs font-semibold ${metric === m ? 'bg-club text-club-ink' : 'text-mut hover:text-ink'}`}
            >
              {m === 'staerke' ? 'Stärke' : 'Marktwert'}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-mut">
          {mode === 'sommer' ? 'Noch keine Spieler mit Werten aus der Vorsaison.' : 'Die Entwicklung wird ab dem nächsten Ligaspieltag aufgezeichnet.'}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-panel2 p-3 text-sm">
            <div>
              <div className="text-xs text-mut">Ø Stärke</div>
              <div className="font-semibold num">
                {sum.avgFrom.toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} →{' '}
                {sum.avgTo.toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}
              </div>
            </div>
            <div>
              <div className="text-xs text-mut">Marktwert gesamt</div>
              <div className="font-semibold num">{moneyTick(sum.valueTo)}</div>
              <Delta value={sum.valueTo - sum.valueFrom} metric="marktwert" />
            </div>
            <div>
              <div className="text-xs text-mut">Stärke</div>
              <div className="text-xs num">
                <span className="font-semibold text-win">▲ {sum.up}</span> stärker
              </div>
              <div className="text-xs num">
                <span className="font-semibold text-loss">▼ {sum.down}</span> schwächer
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            {table ? (
              <span className="text-xs text-mut">{metric === 'staerke' ? 'Stärke' : 'Marktwert'} je Spieler</span>
            ) : (
              <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-xs text-mut">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-2.5 rounded-full border-2 border-mut bg-panel" aria-hidden />
                  {fromLabel}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-2.5 rounded-full bg-club" aria-hidden />
                  {toLabel}
                </span>
              </div>
            )}
            <button
              onClick={() => setTable(!table)}
              aria-pressed={table}
              className="min-h-9 shrink-0 rounded-lg bg-panel2 px-3 text-xs font-semibold text-mut ring-1 ring-line hover:text-ink"
            >
              {table ? 'Diagramm' : 'Tabelle'}
            </button>
          </div>
          {table ? (
            <DevTable rows={rows} metric={metric} fromLabel={mode === 'sommer' ? 'Vorher' : 'Start'} toLabel={mode === 'sommer' ? 'Start' : game.seasonEnded ? 'Ende' : 'Jetzt'} onOpen={setOpenId} />
          ) : (
            <Dumbbell rows={shown} scaleRows={rows} metric={metric} fromLabel={fromLabel} toLabel={toLabel} onOpen={setOpenId} />
          )}
          {!table && shown.length < rows.length && (
            <button onClick={() => setAll(true)} className="min-h-10 rounded-xl bg-panel2 text-sm font-semibold text-mut hover:text-ink">
              Alle {rows.length} Spieler anzeigen
            </button>
          )}
          <p className="text-xs text-mut">Antippen zeigt den Verlauf des Spielers über die Saison.</p>
        </>
      )}
      {open && <PlayerSheet player={open} onClose={() => setOpenId(null)} />}
    </Card>
  )
}

const ROW = 'grid grid-cols-[6rem_minmax(0,1fr)_4rem] items-center gap-x-1.5'

/** Hantel-Diagramm: Ring = Startwert, Punkt = aktueller Wert, eine gemeinsame Achse */
function Dumbbell({
  rows,
  scaleRows,
  metric,
  fromLabel,
  toLabel,
  onOpen,
}: {
  rows: DevRow[]
  scaleRows: DevRow[]
  metric: Metric
  fromLabel: string
  toLabel: string
  onOpen: (id: string) => void
}) {
  const vals = scaleRows.flatMap((r) => [valueOf(r, metric, 'from'), valueOf(r, metric, 'to')])
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const ticks = metric === 'staerke' ? niceTicks(Math.max(0, min - 2), Math.min(100, max + 2), 3) : niceTicks(min > 0.4 * max ? min * 0.9 : 0, max * 1.05, 3)
  const lo = ticks[0]
  const hi = ticks[ticks.length - 1]
  const pct = (v: number) => ((v - lo) / (hi - lo || 1)) * 100
  const grid = (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {ticks.map((t) => (
        <span key={t} className="absolute inset-y-0 w-px bg-line" style={{ left: `${pct(t)}%` }} />
      ))}
    </div>
  )
  return (
    <div>
      <div className={`${ROW} h-5`} aria-hidden>
        <span />
        <div className="relative h-full">
          {ticks.map((t, i) =>
            // Geld braucht Platz: bei vier und mehr Werten nur Anfang und Ende beschriften
            metric === 'marktwert' && ticks.length > 3 && i > 0 && i < ticks.length - 1 ? null : (
            <span
              key={t}
              className={`absolute top-0 whitespace-nowrap text-[11px] text-mut num ${i === 0 ? '' : i === ticks.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`}
              style={{ left: `${pct(t)}%` }}
            >
              {axisLabel(metric, t, hi, i === ticks.length - 1)}
            </span>
            ),
          )}
        </div>
        <span />
      </div>
      <ul>
        {rows.map((r) => {
          const a = valueOf(r, metric, 'from')
          const b = valueOf(r, metric, 'to')
          const d = devDelta(r, metric)
          const p = r.player
          const label = `${p.firstName} ${p.lastName}, ${p.position}: ${metric === 'staerke' ? 'Stärke' : 'Marktwert'} ${fmtLong(metric, a)} (${fromLabel}) auf ${fmtLong(metric, b)} (${toLabel})`
          return (
            <li key={p.id}>
              <button onClick={() => onOpen(p.id)} aria-label={label} className={`${ROW} min-h-11 w-full rounded-lg text-left hover:bg-panel2`}>
                <span className="min-w-0 pl-1">
                  <span className="block truncate text-sm font-semibold">
                    {p.firstName[0]}. {p.lastName}
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-mut num">
                    <PosBadge pos={p.position} small />
                    {metric === 'staerke' ? `${a} → ${b}` : `${p.age} J.`}
                    {r.startMd > 0 && <span title={`ab Spieltag ${r.startMd}`}>· ab {r.startMd}.</span>}
                  </span>
                </span>
                <span className="relative block h-11">
                  {grid}
                  <span
                    className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-club/55"
                    style={{ left: `${Math.min(pct(a), pct(b))}%`, width: `${Math.abs(pct(b) - pct(a))}%` }}
                  />
                  <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-mut bg-panel" style={{ left: `${pct(a)}%` }} />
                  <span
                    className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-club ring-2 ring-panel"
                    style={{ left: `${pct(b)}%` }}
                  />
                </span>
                <span className="pr-1 text-right">
                  <Delta value={d} metric={metric} />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function DevTable({
  rows,
  metric,
  fromLabel,
  toLabel,
  onOpen,
}: {
  rows: DevRow[]
  metric: Metric
  fromLabel: string
  toLabel: string
  onOpen: (id: string) => void
}) {
  return (
    <div className="max-h-96 overflow-y-auto">
      <table className="w-full table-fixed border-collapse text-sm num">
        <colgroup>
          <col />
          <col className={metric === 'staerke' ? 'w-16' : 'w-20'} />
          <col className={metric === 'staerke' ? 'w-16' : 'w-20'} />
          <col className="w-16" />
        </colgroup>
        <thead className="sticky top-0 bg-panel">
          <tr className="text-left text-xs text-mut">
            <th className="py-1 font-medium">Spieler</th>
            <th className="py-1 text-right font-medium">{fromLabel}</th>
            <th className="py-1 text-right font-medium">{toLabel}</th>
            <th className="py-1 text-right font-medium">±</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.player.id} className="border-t border-line">
              <td className="truncate py-1.5">
                <button onClick={() => onOpen(r.player.id)} className="max-w-full truncate text-left hover:underline">
                  {r.player.firstName[0]}. {r.player.lastName}
                </button>
              </td>
              <td className="py-1.5 text-right">{fmtShort(metric, valueOf(r, metric, 'from'))}</td>
              <td className="py-1.5 text-right font-semibold">{fmtShort(metric, valueOf(r, metric, 'to'))}</td>
              <td className="py-1.5 text-right">
                <Delta value={devDelta(r, metric)} metric={metric} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

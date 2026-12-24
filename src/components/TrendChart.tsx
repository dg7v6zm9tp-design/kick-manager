import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { PLAYER_TREND_LABEL, playerTrend, playerTrendKinds } from '../engine/development'
import { formatGrade } from '../engine/grades'
import { TREND_LABEL, trendOf, type PlayerTrendKind, type Trend, type TrendKind } from '../engine/trends'
import { formatMoney } from '../engine/value'
import type { GameState, Player } from '../types'
import { moneyTick, niceTicks } from './chart'

const KINDS: TrendKind[] = ['platz', 'konto', 'zuschauer', 'stimmung']
const HEIGHT = 170
const PAD_Y = { top: 14, bottom: 24 }

function useWidth<T extends HTMLElement>(): [RefObject<T>, number] {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(320)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setWidth(Math.max(240, Math.round(el.getBoundingClientRect().width)))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

type Kind = Trend['kind']

/** Wert lang (Tooltip, Tabelle) */
function formatValue(kind: Kind, v: number): string {
  if (kind === 'platz') return `Platz ${v}`
  if (kind === 'konto' || kind === 'marktwert') return formatMoney(v)
  if (kind === 'kurs') return `${v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
  if (kind === 'zuschauer') return v.toLocaleString('de-DE')
  if (kind === 'staerke') return `Stärke ${v}`
  if (kind === 'form') return `Form ${v} / 10`
  if (kind === 'note') return `Note ${formatGrade(v)}`
  return `${Math.round(v)} / 100`
}

/** Wert kurz (Achse, Endbeschriftung) */
function tickValue(kind: Kind, v: number): string {
  if (kind === 'platz') return `${v}.`
  if (kind === 'konto' || kind === 'marktwert') return v < 0 ? `−${moneyTick(-v)}` : moneyTick(v)
  if (kind === 'kurs') return v.toLocaleString('de-DE', { maximumFractionDigits: v < 10 ? 2 : 0 })
  if (kind === 'zuschauer') return v >= 10_000 ? `${Math.round(v / 1000)} Tsd.` : v.toLocaleString('de-DE')
  if (kind === 'note') return formatGrade(v)
  return String(Math.round(v))
}

/** Achsenwerte: Plätze als ganze Zahlen mit Platz 1, sonst runde Werte */
function axisTicks(t: Trend): number[] {
  if (t.kind === 'platz') {
    const size = t.domain[1]
    const step = Math.max(1, Math.ceil((size - 1) / 4))
    const ticks: number[] = []
    for (let v = 1; v <= size; v += step) ticks.push(v)
    if (ticks[ticks.length - 1] !== size) {
      if (size - ticks[ticks.length - 1] >= 3) ticks.push(size)
      else ticks[ticks.length - 1] = size
    }
    return ticks
  }
  if (t.kind === 'stimmung' || t.kind === 'moral') return niceTicks(0, 100)
  if (t.kind === 'form') return [1, 4, 7, 10]
  if (t.kind === 'note') return [1, 2, 3, 4, 5, 6]
  const values = t.points.map((p) => p.value)
  const ref = t.reference ? [t.reference.value] : []
  const min = Math.min(...values, ...ref)
  const max = Math.max(...values, ...ref)
  // Stärke: ganze Punkte um die Werte, mindestens 6 Punkte Spanne
  if (t.kind === 'staerke') {
    const mid = (min + max) / 2
    const half = Math.max(3, (max - min) / 2 + 1)
    return niceTicks(Math.max(0, Math.floor(mid - half)), Math.min(100, Math.ceil(mid + half)))
  }
  // Konto und Marktwert: Ausschnitt um die Werte, damit Bewegungen sichtbar werden; Null nur, wenn sie nahe liegt
  if ((t.kind === 'konto' || t.kind === 'marktwert' || t.kind === 'kurs') && min > 0.25 * max) {
    const pad = Math.max((max - min) * 0.15, max * 0.03, t.kind === 'kurs' ? 0.01 : 1000)
    return niceTicks(min - pad, max + pad)
  }
  return niceTicks(Math.min(0, min), Math.max(max * 1.05, 1))
}

/** Saisonverlauf mit Umschalter für Platz, Konto, Zuschauer und Stimmung */
export function SeasonTrends({ game, kinds = KINDS, initial = kinds[0] }: { game: GameState; kinds?: TrendKind[]; initial?: TrendKind }) {
  const [kind, setKind] = useState<TrendKind>(initial)
  const [table, setTable] = useState(false)
  const trend = trendOf(game, kind)
  return (
    <div className="grid gap-3">
      {kinds.length > 1 && (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-panel2 p-1 sm:grid-cols-4" role="tablist" aria-label="Verlauf wählen">
          {kinds.map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={`min-h-10 rounded-lg px-2 text-sm font-semibold ${kind === k ? 'bg-club text-club-ink' : 'text-mut hover:text-ink'}`}
            >
              {TREND_LABEL[k]}
            </button>
          ))}
        </div>
      )}
      <TrendHead trend={trend} table={table} onTable={setTable} />
      {trend.points.length === 0 ? (
        <p className="text-sm text-mut">{emptyText(trend)}</p>
      ) : table ? (
        <TrendTable trend={trend} />
      ) : (
        <TrendChart trend={trend} />
      )}
      {trend.kind === 'stimmung' && trend.points.length === 1 && trend.points[0].matchday > 0 && (
        <p className="text-xs text-mut">Dieser Spielstand ist älter: Die Stimmung wird ab jetzt nach jedem Ligaspieltag mitgeschrieben.</p>
      )}
    </div>
  )
}

/** Verlauf eines Spielers in der laufenden Saison: Stärke, Marktwert, Form, Moral, Note */
export function PlayerTrends({ game, player }: { game: GameState; player: Player }) {
  const kinds = playerTrendKinds(game, player)
  const [kind, setKind] = useState<PlayerTrendKind>('staerke')
  const [table, setTable] = useState(false)
  const active = kinds.includes(kind) ? kind : kinds[0]
  const trend = playerTrend(game, player, active)
  return (
    <div className="grid gap-3">
      <div className="grid gap-1 rounded-xl bg-panel2 p-1" style={{ gridTemplateColumns: `repeat(${kinds.length}, minmax(0, 1fr))` }} role="tablist" aria-label="Wert wählen">
        {kinds.map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={active === k}
            onClick={() => setKind(k)}
            className={`min-h-9 truncate rounded-lg px-1 text-xs font-semibold ${active === k ? 'bg-club text-club-ink' : 'text-mut hover:text-ink'}`}
          >
            {k === 'marktwert' ? 'Wert' : PLAYER_TREND_LABEL[k]}
          </button>
        ))}
      </div>
      <TrendHead trend={trend} table={table} onTable={setTable} />
      {trend.points.length === 0 ? (
        <p className="text-sm text-mut">
          {active === 'note' ? 'Noten gibt es ab 30 Minuten Einsatz in der Liga.' : 'Der Verlauf beginnt mit dem nächsten Ligaspieltag.'}
        </p>
      ) : table ? (
        <TrendTable trend={trend} />
      ) : (
        <TrendChart trend={trend} />
      )}
      {trend.points.length > 0 && trend.points[0].matchday > (active === 'note' ? 1 : 0) && active !== 'note' && (
        <p className="text-xs text-mut">Aufgezeichnet ab Spieltag {trend.points[0].matchday} (Neuzugang oder älterer Spielstand).</p>
      )}
    </div>
  )
}

function emptyText(t: Trend): string {
  if (t.kind === 'zuschauer') return 'Nach dem ersten Heimspiel der Liga steht hier, wie viele Zuschauer kamen.'
  if (t.kind === 'stimmung') return 'Die Stimmung wird ab dem nächsten Ligaspieltag mitgeschrieben.'
  return 'Der Verlauf beginnt mit dem ersten Ligaspieltag.'
}

function TrendHead({ trend, table, onTable }: { trend: Trend; table: boolean; onTable: (v: boolean) => void }) {
  const last = trend.points[trend.points.length - 1]
  return (
    <div className="flex items-end justify-between gap-2">
      <div className="min-w-0">
        <div className="text-xs text-mut">{last ? (last.matchday === 0 ? 'Saisonstart' : `nach Spieltag ${last.matchday}`) : trend.label}</div>
        {last && <div className="font-display text-2xl font-bold leading-tight num">{formatValue(trend.kind, last.value)}</div>}
      </div>
      {trend.points.length > 0 && (
        <button
          onClick={() => onTable(!table)}
          aria-pressed={table}
          className="min-h-9 shrink-0 rounded-lg bg-panel2 px-3 text-xs font-semibold text-mut ring-1 ring-line hover:text-ink"
        >
          {table ? 'Diagramm' : 'Tabelle'}
        </button>
      )}
    </div>
  )
}

/** Linie über die Spieltage der Saison mit Bezugslinie, Fadenkreuz und Tastatursteuerung */
export function TrendChart({ trend }: { trend: Trend }) {
  const [boxRef, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const pts = trend.points
  const last = pts.length - 1
  const ticks = axisTicks(trend)
  // Ränder nach Länge der Beschriftungen (Achse links, Endwert rechts)
  const PAD = {
    ...PAD_Y,
    left: Math.round(Math.max(28, Math.max(...ticks.map((t) => tickValue(trend.kind, t).length)) * 6.4 + 10)),
    right: Math.round(Math.max(28, tickValue(trend.kind, pts[last]?.value ?? 0).length * 7.2 + 14)),
  }
  const y0 = ticks[0]
  const y1 = ticks[ticks.length - 1]
  const xMin = trend.kind === 'platz' || trend.kind === 'zuschauer' || trend.kind === 'note' ? 1 : 0
  const xMax = Math.max(trend.rounds, xMin + 1)
  const plotW = width - PAD.left - PAD.right
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (md: number) => PAD.left + ((md - xMin) / (xMax - xMin)) * plotW
  const y = (v: number) => {
    const share = (v - y0) / (y1 - y0 || 1)
    return trend.invert ? PAD.top + share * plotH : PAD.top + plotH - share * plotH
  }
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.matchday).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ')
  const base = trend.invert ? y(y1) : y(Math.max(y0, 0))
  const area = pts.length > 1 ? `${line} L${x(pts[last].matchday).toFixed(1)} ${base.toFixed(1)} L${x(pts[0].matchday).toFixed(1)} ${base.toFixed(1)}Z` : ''
  // Spieltage auf der x-Achse: Start, glatte Schritte, Ende
  const step = xMax <= 20 ? 5 : 10
  const xTicks = [xMin, ...Array.from({ length: Math.floor(xMax / step) }, (_, i) => (i + 1) * step).filter((v) => v > xMin + step * 0.4 && xMax - v >= step * 0.6), xMax]

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const md = xMin + ((e.clientX - rect.left - PAD.left) / plotW) * (xMax - xMin)
    let best = 0
    pts.forEach((p, i) => {
      if (Math.abs(p.matchday - md) < Math.abs(pts[best].matchday - md)) best = i
    })
    setHover(best)
  }
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? last) - 1))
    else if (e.key === 'ArrowRight') setHover((h) => Math.min(last, (h ?? last) + 1))
    else if (e.key === 'Home') setHover(0)
    else if (e.key === 'End') setHover(last)
    else return
    e.preventDefault()
  }
  const active = hover
  const summary =
    pts.length === 0
      ? trend.label
      : `${trend.label}: ${formatValue(trend.kind, pts[0].value)} ${pts[0].matchday === 0 ? 'zum Saisonstart' : `am Spieltag ${pts[0].matchday}`}, zuletzt ${formatValue(trend.kind, pts[last].value)} nach Spieltag ${pts[last].matchday}`
  const TIP_W = 176
  const tipLeft = active === null ? 0 : x(pts[active].matchday) < width / 2 ? Math.min(x(pts[active].matchday) + 12, width - TIP_W) : Math.max(x(pts[active].matchday) - 12 - TIP_W, 0)
  const ref = trend.reference && trend.reference.value >= Math.min(y0, y1) && trend.reference.value <= Math.max(y0, y1) ? trend.reference : undefined
  // Beschriftung der Bezugslinie über der Linie, bei Platz 1 darunter
  const refLabelY = ref ? (y(ref.value) - PAD.top < 14 ? y(ref.value) + 13 : y(ref.value) - 5) : 0

  return (
    <div ref={boxRef} className="relative">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={summary}
        tabIndex={0}
        className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-club"
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setHover(null)}
        onFocus={() => setHover(last)}
        onBlur={() => setHover(null)}
        onKeyDown={onKey}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--color-mut)" className="num">
              {tickValue(trend.kind, t)}
            </text>
          </g>
        ))}
        {xTicks.map((md, i) => (
          <text key={md} x={x(md)} y={HEIGHT - 6} textAnchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'} fontSize={11} fill="var(--color-mut)" className="num">
            {md === 0 ? 'Start' : md}
          </text>
        ))}
        {ref && (
          <g>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(ref.value)} y2={y(ref.value)} stroke="var(--color-mut)" strokeWidth={1.5} strokeDasharray="6 4" />
            <text x={PAD.left + 4} y={refLabelY} fontSize={11} fill="var(--color-mut)">
              {ref.label}
            </text>
          </g>
        )}
        {area && !trend.invert && y0 <= 0 && <path d={area} fill="var(--club, #e7c63f)" opacity={0.1} />}
        {pts.length > 1 && <path d={line} fill="none" stroke="var(--club, #e7c63f)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
        {active !== null && (
          <line x1={x(pts[active].matchday)} x2={x(pts[active].matchday)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--color-mut)" strokeWidth={1} />
        )}
        {active !== null && active !== last && (
          <circle cx={x(pts[active].matchday)} cy={y(pts[active].value)} r={4} fill="var(--club, #e7c63f)" stroke="var(--color-panel)" strokeWidth={2} />
        )}
        <circle cx={x(pts[last].matchday)} cy={y(pts[last].value)} r={4} fill="var(--club, #e7c63f)" stroke="var(--color-panel)" strokeWidth={2} />
        <text x={x(pts[last].matchday) + 8} y={y(pts[last].value)} dy="0.32em" fontSize={12} fontWeight={700} fill="var(--color-ink)" className="num">
          {tickValue(trend.kind, pts[last].value)}
        </text>
      </svg>
      {active !== null && (
        <div className="pointer-events-none absolute rounded-lg bg-night/95 px-2.5 py-1.5 text-xs shadow-lg ring-1 ring-line" style={{ left: tipLeft, top: PAD.top, width: TIP_W }} role="status">
          <div className="text-mut num">{pts[active].matchday === 0 ? 'Saisonstart' : `Spieltag ${pts[active].matchday}`}</div>
          <div className="text-sm font-bold num">{formatValue(trend.kind, pts[active].value)}</div>
          {pts[active].note && <div className="truncate text-mut">{pts[active].note}</div>}
        </div>
      )}
    </div>
  )
}

/** Tabellenansicht: neueste Spieltage oben */
export function TrendTable({ trend }: { trend: Trend }) {
  const rows = [...trend.points].reverse()
  return (
    <div className="max-h-72 overflow-y-auto">
      <table className="w-full table-fixed border-collapse text-sm num">
        <colgroup>
          <col className="w-16" />
          <col className="w-28" />
          <col />
        </colgroup>
        <thead className="sticky top-0 bg-panel">
          <tr className="text-left text-xs text-mut">
            <th className="py-1 font-medium">Spieltag</th>
            <th className="py-1 text-right font-medium">{trend.label}</th>
            <th className="py-1 pl-3 font-medium">Anlass</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p, i) => {
            const prev = rows[i + 1]
            const diff = prev ? p.value - prev.value : 0
            const good = trend.invert ? diff < 0 : diff > 0
            return (
              <tr key={p.matchday} className="border-t border-line">
                <td className="py-1.5">{p.matchday === 0 ? 'Start' : p.matchday}</td>
                <td className="whitespace-nowrap py-1.5 text-right">
                  {formatValue(trend.kind, p.value)}
                  {(trend.kind === 'platz' || trend.kind === 'staerke') && diff !== 0 && (
                    <span className={`ml-1 text-xs ${good ? 'text-win' : 'text-loss'}`}>{good ? `▲${Math.abs(diff)}` : `▼${Math.abs(diff)}`}</span>
                  )}
                </td>
                <td className="truncate py-1.5 pl-3 text-mut">{p.note ?? ''}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

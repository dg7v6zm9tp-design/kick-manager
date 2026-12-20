import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import type { GrowthRow } from '../engine/stats'
import { formatMoney } from '../engine/value'
import { moneyTick, niceTicks, shortSeason } from './chart'

type View = 'staerke' | 'wert' | 'tabelle'

const VIEWS: { id: View; label: string }[] = [
  { id: 'staerke', label: 'Stärke' },
  { id: 'wert', label: 'Marktwert' },
  { id: 'tabelle', label: 'Tabelle' },
]

const HEIGHT = 150
const PAD = { top: 14, right: 44, bottom: 24, left: 44 }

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

/** Entwicklung eines Spielers über die Saisons: Stärke oder Marktwert als Linie, dazu eine Tabelle */
export function GrowthChart({ rows, potential, label = 'Entwicklung' }: { rows: GrowthRow[]; potential?: number; label?: string }) {
  const [view, setView] = useState<View>('staerke')
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-xs text-mut">{label}</div>
        {rows.length >= 2 && (
          <div className="flex gap-1 rounded-lg bg-panel2 p-0.5" role="tablist" aria-label="Ansicht der Entwicklung">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                role="tab"
                aria-selected={view === v.id}
                onClick={() => setView(v.id)}
                className={`min-h-9 rounded-md px-2.5 text-xs font-semibold ${view === v.id ? 'bg-club text-club-ink' : 'text-mut hover:text-ink'}`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {rows.length < 2 ? (
        <p className="text-sm text-mut">Die Kurve beginnt mit dem ersten Saisonende: Dann wird festgehalten, wie sich Stärke und Marktwert verändern.</p>
      ) : view === 'tabelle' ? (
        <GrowthTable rows={rows} />
      ) : (
        <LineChart rows={rows} metric={view} potential={view === 'staerke' ? potential : undefined} />
      )}
    </div>
  )
}

function LineChart({ rows, metric, potential }: { rows: GrowthRow[]; metric: 'staerke' | 'wert'; potential?: number }) {
  const [boxRef, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const values = rows.map((r) => (metric === 'staerke' ? r.strength : r.value))
  const fmt = metric === 'staerke' ? (v: number) => String(v) : moneyTick
  const lo = metric === 'staerke' ? Math.min(...values, potential ?? Infinity) - 3 : 0
  const hi = Math.max(...values, potential ?? -Infinity) * (metric === 'wert' ? 1.05 : 1) + (metric === 'staerke' ? 3 : 0)
  const ticks = niceTicks(Math.max(0, lo), Math.min(metric === 'staerke' ? 100 : Infinity, hi))
  const y0 = ticks[0]
  const y1 = ticks[ticks.length - 1]
  const plotW = width - PAD.left - PAD.right
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (i: number) => PAD.left + (rows.length === 1 ? plotW / 2 : (i / (rows.length - 1)) * plotW)
  const y = (v: number) => PAD.top + plotH - ((v - y0) / (y1 - y0)) * plotH
  const line = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
  const area = `${line} L${x(rows.length - 1).toFixed(1)} ${y(y0).toFixed(1)} L${x(0).toFixed(1)} ${y(y0).toFixed(1)}Z`
  // Saisonbeschriftung: höchstens etwa alle 48 px eine
  const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor(plotW / 48))))
  const showX = (i: number) => i === rows.length - 1 || (i % every === 0 && rows.length - 1 - i >= every * 0.6)
  const last = rows.length - 1
  const active = hover ?? null

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    const i = Math.round(((px - PAD.left) / plotW) * (rows.length - 1))
    setHover(Math.max(0, Math.min(last, i)))
  }
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? last) - 1))
    else if (e.key === 'ArrowRight') setHover((h) => Math.min(last, (h ?? last) + 1))
    else return
    e.preventDefault()
  }
  const label = metric === 'staerke' ? 'Stärke' : 'Marktwert'
  const summary = `${label} von ${metric === 'staerke' ? values[0] : formatMoney(values[0])} (${rows[0].season}) auf ${metric === 'staerke' ? values[last] : formatMoney(values[last])} (aktuell)`
  // Tooltip neben dem Fadenkreuz, auf der Seite mit mehr Platz
  const TIP_W = 172
  const tipLeft = active === null ? 0 : x(active) < width / 2 ? Math.min(x(active) + 12, width - TIP_W) : Math.max(x(active) - 12 - TIP_W, 0)

  return (
    <div ref={boxRef} className="relative">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`Entwicklung: ${summary}`}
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
              {fmt(t)}
            </text>
          </g>
        ))}
        {potential !== undefined && (
          <g>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(potential)} y2={y(potential)} stroke="var(--color-mut)" strokeWidth={1.5} strokeDasharray="6 4" />
            <text x={PAD.left + 4} y={y(potential) - 5} fontSize={11} fill="var(--color-mut)">
              Potenzial {potential}
            </text>
          </g>
        )}
        <path d={area} fill="var(--club, #e7c63f)" opacity={0.1} />
        <path d={line} fill="none" stroke="var(--club, #e7c63f)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {rows.map((r, i) =>
          showX(i) ? (
            <text key={i} x={x(i)} y={HEIGHT - 6} textAnchor={i === last ? 'end' : i === 0 ? 'start' : 'middle'} fontSize={11} fill="var(--color-mut)" className="num">
              {r.current ? 'jetzt' : shortSeason(r.season)}
            </text>
          ) : null,
        )}
        {active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--color-mut)" strokeWidth={1} />}
        {active !== null && active !== last && (
          <circle cx={x(active)} cy={y(values[active])} r={4} fill="var(--club, #e7c63f)" stroke="var(--color-panel)" strokeWidth={2} />
        )}
        <circle cx={x(last)} cy={y(values[last])} r={4} fill="var(--club, #e7c63f)" stroke="var(--color-panel)" strokeWidth={2} />
        <text x={x(last) + 8} y={y(values[last])} dy="0.32em" fontSize={12} fontWeight={700} fill="var(--color-ink)" className="num">
          {fmt(values[last])}
        </text>
      </svg>
      {active !== null && (
        <div className="pointer-events-none absolute rounded-lg bg-night/95 px-2.5 py-1.5 text-xs shadow-lg ring-1 ring-line" style={{ left: tipLeft, top: PAD.top, width: TIP_W }} role="status">
          <div className="whitespace-nowrap text-mut num">
            {rows[active].current ? `${rows[active].season} (jetzt)` : `Ende ${rows[active].season}`} · {rows[active].age} J.
          </div>
          <div className="num">
            <b className={metric === 'staerke' ? 'text-sm' : ''}>{rows[active].strength}</b> <span className="text-mut">Stärke</span>
          </div>
          <div className="num">
            <b className={metric === 'wert' ? 'text-sm' : ''}>{formatMoney(rows[active].value)}</b>
          </div>
        </div>
      )}
    </div>
  )
}

function GrowthTable({ rows }: { rows: GrowthRow[] }) {
  return (
    <table className="w-full border-collapse text-sm num">
      <thead>
        <tr className="text-left text-xs text-mut">
          <th className="py-1 font-medium">Saison</th>
          <th className="py-1 text-right font-medium">Alter</th>
          <th className="py-1 text-right font-medium">Stärke</th>
          <th className="py-1 text-right font-medium">Marktwert</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const prev = rows[i - 1]
          const delta = prev ? r.strength - prev.strength : 0
          return (
            <tr key={i} className="border-t border-line">
              <td className="py-1.5">{r.current ? `${r.season} (jetzt)` : `Ende ${r.season}`}</td>
              <td className="py-1.5 text-right">{r.age}</td>
              <td className="py-1.5 text-right">
                {r.strength}
                {delta !== 0 && <span className={`ml-1 text-xs ${delta > 0 ? 'text-win' : 'text-loss'}`}>{delta > 0 ? `+${delta}` : `−${-delta}`}</span>}
              </td>
              <td className="py-1.5 text-right">{formatMoney(r.value)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

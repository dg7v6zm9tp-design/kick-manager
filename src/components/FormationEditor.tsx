// Editor für eigene Formationen: Feldspieler frei verschieben (Ziehen oder Pfeiltasten),
// die Rolle ergibt sich aus der Lage. Speichern, aufstellen, gespeicherte bearbeiten oder löschen.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { FORMATION_LIST } from '../data/formations'
import {
  customIssues,
  decodeFormation,
  encodeFormation,
  FIELD,
  formationMod,
  formationSlots,
  isCustom,
  KEEPER,
  MAX_CUSTOM,
  MAX_NAME,
  savedFormations,
  shapeOf,
  slotRole,
} from '../engine/formations'
import { useGame } from '../store/game'
import type { Formation, Position } from '../types'
import { Sheet } from './PlayerBits'
import { Pitch } from './Pitch'
import { Button } from './ui'

type Point = { x: number; y: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function outfield(f: Formation): Point[] {
  return formationSlots(f)
    .filter((s) => s.pos !== 'TW')
    .map(({ x, y }) => ({ x, y }))
}

const ROLE_ORDER: Position[] = ['IV', 'AV', 'ZM', 'OM', 'FL', 'ST']

/** Höhen, an denen die Rolle wechselt (Abwehr, zentrales, offensives Mittelfeld, Sturm) */
const BAND_LINES = [62, 50, 30]

export function FormationEditor({ current, onClose }: { current: Formation; onClose: () => void }) {
  const game = useGame((s) => s.game)!
  const { saveFormation, deleteFormation, setFormation } = useGame()
  const saved = savedFormations(game)
  const [points, setPoints] = useState<Point[]>(() => outfield(current))
  const [name, setName] = useState(() => (isCustom(current) ? (saved.find((f) => f.code === current)?.name ?? '') : ''))
  const [drag, setDrag] = useState<number | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const pitch = useRef<HTMLDivElement>(null)

  const code = encodeFormation(points)
  const slots = decodeFormation(code) ?? [KEEPER]
  const shape = shapeOf(slots)
  const issues = customIssues(slots)
  const mod = formationMod(code)
  const shift = Math.round((mod.att - 1) * 100)
  const counts = ROLE_ORDER.map((r) => [r, slots.filter((s) => s.pos === r).length] as const).filter(([, n]) => n > 0)
  const tooClose = new Set<number>()
  points.forEach((a, i) =>
    points.forEach((b, k) => {
      if (k > i && Math.hypot((a.x - b.x) * 0.68, a.y - b.y) < 7) {
        tooClose.add(i)
        tooClose.add(k)
      }
    }),
  )

  function move(i: number, p: Point) {
    setPoints((list) => list.map((q, k) => (k === i ? { x: Math.round(clamp(p.x, FIELD.minX, FIELD.maxX)), y: Math.round(clamp(p.y, FIELD.minY, FIELD.maxY)) } : q)))
    setMsg(null)
  }

  function fromPointer(e: PointerEvent): Point | null {
    const r = pitch.current?.getBoundingClientRect()
    if (!r || r.width === 0) return null
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }
  }

  function onKey(i: number, e: KeyboardEvent) {
    const step = e.shiftKey ? 6 : 2
    const d: Record<string, Point> = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } }
    const v = d[e.key]
    if (!v) return
    e.preventDefault()
    move(i, { x: points[i].x + v.x, y: points[i].y + v.y })
  }

  function load(f: Formation, label = '') {
    setPoints(outfield(f))
    setName(label)
    setMsg(null)
  }

  function save(apply: boolean) {
    const res = saveFormation(name, code, apply)
    setMsg({ ok: res.outcome === 'angenommen', text: res.message })
    if (res.outcome === 'angenommen' && apply) onClose()
  }

  function playOnly() {
    setFormation(code)
    onClose()
  }

  return (
    <Sheet title={<h2 className="font-display text-2xl font-bold leading-tight">Eigene Formation</h2>} onClose={onClose}>
      <div className="grid gap-3">
        <p className="text-sm text-mut">
          Ziehe die Spieler an ihren Platz oder wähle einen aus und verschiebe ihn mit den Pfeiltasten. Die Rolle ergibt sich aus der Lage: außen
          Außenverteidiger bzw. Flügel, innen von hinten Innenverteidiger, zentrales und offensives Mittelfeld, Sturm. Die gestrichelten Linien zeigen, wo die Rolle wechselt.
        </p>

        <div>
          <div className="mb-1 text-xs text-mut">Ausgangsform</div>
          <div className="flex flex-wrap gap-1">
            {FORMATION_LIST.map((f) => (
              <button key={f} onClick={() => load(f, name)} className="min-h-10 rounded-lg bg-panel2 px-3 text-sm font-semibold text-mut num hover:text-ink">
                {f}
              </button>
            ))}
          </div>
        </div>

        <div ref={pitch} className="relative mx-auto w-full max-w-[19rem]">
          <Pitch>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
              <g stroke="#ffffff" strokeOpacity=".35" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" fill="none">
                {BAND_LINES.map((y) => (
                  <line key={y} x1={0} x2={100} y1={y} y2={y} vectorEffect="non-scaling-stroke" />
                ))}
                <line x1={22} x2={22} y1={FIELD.minY} y2={FIELD.maxY} vectorEffect="non-scaling-stroke" />
                <line x1={78} x2={78} y1={FIELD.minY} y2={FIELD.maxY} vectorEffect="non-scaling-stroke" />
              </g>
            </svg>
            <span
              className="absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-[11px] font-bold text-night"
              style={{ left: `${KEEPER.x}%`, top: `${KEEPER.y}%` }}
              aria-hidden
            >
              TW
            </span>
            {points.map((p, i) => {
              const role = slotRole(p.x, p.y)
              const close = tooClose.has(i)
              return (
                <button
                  key={i}
                  type="button"
                  className={`absolute grid size-10 -translate-x-1/2 -translate-y-1/2 cursor-grab place-items-center rounded-full ${drag === i ? 'z-10 cursor-grabbing' : ''}`}
                  style={{ left: `${p.x}%`, top: `${p.y}%`, touchAction: 'none' }}
                  aria-label={`Spieler ${i + 1}: ${role}, ${p.x} von links, ${p.y} von vorn${close ? ', zu eng an einem anderen' : ''}. Pfeiltasten verschieben.`}
                  onKeyDown={(e) => onKey(i, e)}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId)
                    setDrag(i)
                  }}
                  onPointerMove={(e) => {
                    if (drag !== i) return
                    const q = fromPointer(e)
                    if (q) move(i, q)
                  }}
                  onPointerUp={() => setDrag(null)}
                  onPointerCancel={() => setDrag(null)}
                >
                  <span
                    className={`grid size-8 place-items-center rounded-full bg-club text-[11px] font-bold text-club-ink shadow-lg ${close ? 'ring-2 ring-loss' : drag === i ? 'ring-2 ring-white' : ''}`}
                  >
                    {role}
                  </span>
                </button>
              )
            })}
          </Pitch>
        </div>

        <div className="grid gap-1 text-sm" aria-live="polite">
          <div>
            <span className="text-mut">Form </span>
            <span className="font-semibold num">{shape}</span>
            <span className="text-mut"> · </span>
            {counts.map(([r, n]) => `${n} ${r}`).join(', ')}
          </div>
          <div className="text-mut">
            {shift > 0
              ? `Steht hoch: Angriff +${shift} %, Abwehr −${shift} %.`
              : shift < 0
                ? `Steht tief: Abwehr +${-shift} %, Angriff −${-shift} %.`
                : 'Mittlere Höhe wie im 4-4-2: kein Zu- oder Abschlag.'}
          </div>
          {issues.length > 0 && (
            <ul className="grid gap-0.5 text-loss">
              {issues.map((t) => (
                <li key={t}>
                  <span aria-hidden>! </span>
                  {t}
                </li>
              ))}
            </ul>
          )}
        </div>

        <label className="grid gap-1">
          <span className="text-xs text-mut">Name</span>
          <input
            value={name}
            maxLength={MAX_NAME}
            placeholder={`Eigene ${shape}`}
            onChange={(e) => {
              setName(e.target.value)
              setMsg(null)
            }}
            className="min-h-11 rounded-xl border border-line bg-panel2 px-3 text-base"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <Button disabled={issues.length > 0} onClick={() => save(true)}>
            Speichern und aufstellen
          </Button>
          <Button variant="ghost" disabled={issues.length > 0} onClick={playOnly}>
            Nur aufstellen
          </Button>
          <Button variant="ghost" className="col-span-2" disabled={issues.length > 0} onClick={() => save(false)}>
            Nur speichern
          </Button>
        </div>
        {msg && (
          <p className={`text-sm ${msg.ok ? 'text-win' : 'text-loss'}`} role="status">
            {msg.text}
          </p>
        )}

        <div>
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">Gespeicherte Formationen</h3>
            <span className="text-xs text-mut num">
              {saved.length}/{MAX_CUSTOM}
            </span>
          </div>
          {saved.length === 0 ? (
            <p className="text-sm text-mut">Noch keine. Gespeicherte Formationen stehen in der Taktik und im Live-Spiel zur Wahl.</p>
          ) : (
            <ul className="grid gap-1">
              {saved.map((f) => (
                <li key={f.code} className="flex items-center gap-2 rounded-xl bg-panel2 px-3 py-1.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{f.name}</span>
                    <span className="block text-xs text-mut num">
                      {shapeOf(formationSlots(f.code))}
                      {f.code === current && ' · wird gespielt'}
                    </span>
                  </span>
                  <button onClick={() => load(f.code, f.name)} className="min-h-10 rounded-lg px-2 text-sm font-semibold text-mut hover:text-ink">
                    Bearbeiten
                  </button>
                  <button onClick={() => deleteFormation(f.code)} className="min-h-10 rounded-lg px-2 text-sm font-semibold text-loss hover:brightness-110">
                    Löschen
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Sheet>
  )
}


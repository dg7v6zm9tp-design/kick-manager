import { useState } from 'react'
import { ABROAD_COUNTRIES, abroadCountry } from '../data/abroad'
import { POSITION_ORDER } from '../data/formations'
import {
  ADAPT_LABEL,
  abroadOf,
  estimateWidth,
  expiresText,
  FOCUS_LABEL,
  FOCUS_TEXT,
  maxMissions,
  missionBlocker,
  signAbroadBlocker,
  tripCost,
  tripDays,
} from '../engine/abroad'
import { playerName } from '../engine/query'
import { staffLevel } from '../engine/staff'
import { formatMoney } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { AbroadFind, AbroadFocus, GameState, Position } from '../types'
import { PersonFace } from './Face'
import { Feedback } from './TransferActions'
import { Button, Card, Empty, Segmented } from './ui'

const FOCI: AbroadFocus[] = ['talente', 'schnaeppchen', 'verstaerkung']
const NEUTRAL = { primary: '#64748b', secondary: '#e2e8f0' }

function priceWord(price: number): string {
  return price <= 0.65 ? 'sehr günstig' : price <= 0.85 ? 'günstig' : price <= 1.05 ? 'normal' : 'teuer'
}

function dots(n: number, max = 6): string {
  return '●'.repeat(n) + '○'.repeat(Math.max(0, max - n))
}

/** Transfermarkt: Scouts ins Ausland schicken, Berichte lesen, Spieler verpflichten */
export function AbroadScouting({ game }: { game: GameState }) {
  const send = useGame((s) => s.sendScout)
  const recall = useGame((s) => s.recallScout)
  const [country, setCountry] = useState('NED')
  const [focusLabel, setFocusLabel] = useState<string>(FOCUS_LABEL.talente)
  const [position, setPosition] = useState<Position | ''>('')
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const focus = FOCI.find((f) => FOCUS_LABEL[f] === focusLabel) ?? 'talente'
  const a = abroadOf(game)
  const c = abroadCountry(country)!
  const blocker = missionBlocker(game, country)
  const level = game.gameOver ? 0 : staffLevel(game, 'scout')
  const regions = ['Nachbarn', 'Europa', 'Übersee'] as const
  return (
    <div className="grid gap-4">
      <Card className="grid gap-3">
        <div>
          <h3 className="font-display text-xl font-bold">Scouts ins Ausland</h3>
          <p className="text-sm text-mut num">
            {a.missions.length} von {maxMissions(game)} Scouts unterwegs · Chefscout {level > 0 ? `Stufe ${level}` : 'nicht besetzt'} (mehr Scouts, kürzere Reisen, genauere
            Berichte)
          </p>
        </div>
        <label className="grid gap-1 text-sm">
          <span className="text-xs text-mut">Land</span>
          <select value={country} onChange={(e) => setCountry(e.target.value)} className="min-h-11 rounded-xl border border-line bg-panel2 px-3 text-base">
            {regions.map((r) => (
              <optgroup key={r} label={r}>
                {ABROAD_COUNTRIES.filter((x) => x.region === r).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {tripDays(game, x)} Sp. · {formatMoney(tripCost(game, x))}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <dl className="grid grid-cols-2 gap-2 rounded-xl bg-panel2 p-3 text-sm">
          <div className="col-span-2 text-mut">{c.note}</div>
          <div>
            <dt className="text-xs text-mut">Talente</dt>
            <dd aria-label={`${c.talent} von 6`}>
              <span aria-hidden className="tracking-wider text-club">
                {dots(c.talent)}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-mut">Ablösen</dt>
            <dd className="font-semibold">{priceWord(c.price)}</dd>
          </div>
          <div>
            <dt className="text-xs text-mut">Eingewöhnung</dt>
            <dd className="font-semibold">{ADAPT_LABEL[c.adapt]}</dd>
          </div>
          <div>
            <dt className="text-xs text-mut">Schätzung</dt>
            <dd className="font-semibold num">± {estimateWidth(game, c)} Punkte</dd>
          </div>
        </dl>
        <Segmented label="Suchauftrag" value={focusLabel} options={FOCI.map((f) => FOCUS_LABEL[f])} onChange={setFocusLabel} />
        <p className="-mt-1 text-xs text-mut">{FOCUS_TEXT[focus]}</p>
        <label className="grid gap-1 text-sm">
          <span className="text-xs text-mut">Position</span>
          <select value={position} onChange={(e) => setPosition(e.target.value as Position | '')} className="min-h-11 rounded-xl border border-line bg-panel2 px-3 text-base">
            <option value="">alle Positionen</option>
            {POSITION_ORDER.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <Button disabled={!!blocker} title={blocker ?? undefined} onClick={() => setFb(send(country, focus, position || undefined))}>
          Scout nach {c.name} schicken · {formatMoney(tripCost(game, c))}
        </Button>
        {blocker && !fb && <p className="text-xs text-mut">{blocker}</p>}
        <Feedback fb={fb} />
      </Card>

      {a.missions.length > 0 && (
        <Card className="grid gap-2">
          <h3 className="font-display text-xl font-bold">Unterwegs</h3>
          <ul className="grid gap-1">
            {a.missions.map((m) => {
              const mc = abroadCountry(m.country)
              const left = m.readyAt - game.season.played
              return (
                <li key={m.id} className="flex items-center justify-between gap-2 rounded-xl bg-panel2 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block font-semibold">
                      <span aria-hidden>✈ </span>
                      {mc?.name} · {FOCUS_LABEL[m.focus]}
                      {m.position ? ` · ${m.position}` : ''}
                    </span>
                    <span className="block text-xs text-mut">
                      {game.seasonEnded || m.season < game.season.number ? 'Bericht in der Sommerpause' : left <= 0 ? 'Bericht nach dem nächsten Spieltag' : `Bericht in ${left} ${left === 1 ? 'Spieltag' : 'Spieltagen'}`}
                    </span>
                  </span>
                  <button className="min-h-10 shrink-0 rounded-lg px-2 text-xs font-semibold text-mut hover:text-ink" onClick={() => setFb(recall(m.id))}>
                    Zurückrufen
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <Card className="grid gap-2">
        <h3 className="font-display text-xl font-bold">Scoutberichte</h3>
        {a.finds.length === 0 ? (
          <Empty>Noch keine Berichte. Schick einen Scout los – die Spieler kannst du im nächsten Transferfenster holen.</Empty>
        ) : (
          <ul className="grid gap-2">
            {[...a.finds].reverse().map((f) => (
              <FindRow key={f.id} game={game} f={f} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function FindRow({ game, f }: { game: GameState; f: AbroadFind }) {
  const sign = useGame((s) => s.signAbroad)
  const drop = useGame((s) => s.dropFind)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const c = abroadCountry(f.country)!
  const p = f.player
  const blocker = signAbroadBlocker(game, f)
  const range = ([lo, hi]: [number, number]) => (lo === hi ? `${lo}` : `${lo}–${hi}`)
  return (
    <li className="grid gap-2 rounded-xl bg-panel2 p-3">
      <div className="flex items-center gap-3">
        <PersonFace person={p} colors={NEUTRAL} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="truncate font-semibold">{playerName(p)}</span>
            <span className="text-xs text-mut">{FOCUS_LABEL[f.focus]}</span>
          </div>
          <div className="text-xs text-mut num">
            {p.position} · {p.age} J. · {c.name} · {f.club}
          </div>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm num">
        <div className="flex justify-between gap-2">
          <dt className="text-mut">Stärke</dt>
          <dd className="font-semibold">{range(f.strength)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-mut">Potenzial</dt>
          <dd className="font-semibold">{range(f.potential)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-mut">Ablöse</dt>
          <dd className="font-semibold">{formatMoney(f.fee)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-mut">Gehalt</dt>
          <dd>{formatMoney(f.salary)}</dd>
        </div>
      </dl>
      <p className="text-xs text-mut">
        Eingewöhnung {ADAPT_LABEL[c.adapt]} · {expiresText(game, f)}
      </p>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Button disabled={!!blocker} title={blocker ?? undefined} onClick={() => setFb(sign(f.id))}>
          Verpflichten
        </Button>
        <Button variant="ghost" onClick={() => setFb(drop(f.id))}>
          Ablegen
        </Button>
      </div>
      {blocker && !fb && <p className="text-xs text-mut">{blocker}</p>}
      <Feedback fb={fb} />
    </li>
  )
}

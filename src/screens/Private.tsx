import { useState } from 'react'
import { TrendChart, TrendTable } from '../components/TrendChart'
import { Feedback } from '../components/TransferActions'
import { Button, Card, Empty, Stat, Tabs, Title } from '../components/ui'
import { LUXURY, PROPERTIES, STOCKS, type StockDef } from '../data/private'
import { contractEndLabel, contractOf } from '../engine/coachcontract'
import {
  affordableShares,
  luxuryDef,
  orderFee,
  priceOf,
  PRIVATE_LABEL,
  privateOf,
  propertyCost,
  propertyDef,
  PROPERTY_FEES,
  PROPERTY_SALE_FEES,
  runningPerSeason,
  wealthOf,
  type PrivateKind,
} from '../engine/privatelife'
import { userLeague } from '../engine/query'
import type { Trend } from '../engine/trends'
import { formatMoney } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, OwnedAsset, PrivateLife } from '../types'

type Tab = 'uebersicht' | 'immobilien' | 'boerse' | 'luxus'

const TABS: { id: Tab; label: string }[] = [
  { id: 'uebersicht', label: 'Übersicht' },
  { id: 'immobilien', label: 'Immobilien' },
  { id: 'boerse', label: 'Börse' },
  { id: 'luxus', label: 'Luxus' },
]

const pct = (x: number, digits = 1) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toLocaleString('de-DE', { maximumFractionDigits: digits, minimumFractionDigits: digits })} %`
const euro = (v: number) => `${v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`

/** Veränderung mit Pfeil und Text, nicht nur Farbe */
function Change({ value, className = '' }: { value: number; className?: string }) {
  if (Math.abs(value) < 0.0005) return <span className={`text-mut ${className}`}>± 0 %</span>
  const up = value > 0
  return (
    <span className={`whitespace-nowrap ${up ? 'text-win' : 'text-loss'} ${className}`}>
      <span aria-hidden>{up ? '▲' : '▼'}</span> {pct(value)}
      <span className="sr-only">{up ? ' gestiegen' : ' gefallen'}</span>
    </span>
  )
}

/** Privatleben des Trainers */
export function PrivateScreen() {
  const game = useGame((s) => s.game)!
  const [tab, setTab] = useState<Tab>('uebersicht')
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const wealth = wealthOf(game)
  return (
    <div className="grid gap-4">
      <Card className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-bold leading-tight">Privatleben</h1>
            <div className="text-sm text-mut">{game.managerName}</div>
          </div>
          <Stat label="Vermögen" value={formatMoney(wealth.total)} sub={`davon ${formatMoney(wealth.cash)} auf dem Konto`} />
        </div>
        <Tabs value={tab} options={TABS} onChange={(t) => { setTab(t); setFb(null) }} fit inset />
      </Card>
      <Feedback fb={fb} />
      {tab === 'uebersicht' && <Overview game={game} />}
      {tab === 'immobilien' && <Properties game={game} onResult={setFb} />}
      {tab === 'boerse' && <Market game={game} onResult={setFb} />}
      {tab === 'luxus' && <Luxury game={game} onResult={setFb} />}
    </div>
  )
}

// ---------------------------------------------------------------- Übersicht

function wealthTrend(game: GameState, pl: PrivateLife): Trend {
  return {
    kind: 'konto',
    label: 'Vermögen',
    points: pl.wealthHistory.map((value, i) => ({ matchday: (pl.historyFrom ?? 0) + i, value })),
    domain: [0, Math.max(...pl.wealthHistory, 1)],
    rounds: userLeague(game).matchdays.length,
  }
}

function ChartWithTable({ trend }: { trend: Trend }) {
  const [table, setTable] = useState(false)
  return (
    <div className="grid gap-2">
      <div className="flex justify-end">
        <button
          onClick={() => setTable(!table)}
          aria-pressed={table}
          className="min-h-9 rounded-lg bg-panel2 px-3 text-xs font-semibold text-mut ring-1 ring-line hover:text-ink"
        >
          {table ? 'Diagramm' : 'Tabelle'}
        </button>
      </div>
      {table ? <TrendTable trend={trend} /> : <TrendChart trend={trend} />}
    </div>
  )
}

function Overview({ game }: { game: GameState }) {
  const pl = privateOf(game)
  const w = wealthOf(game)
  const run = runningPerSeason(pl)
  const go = useGame((s) => s.go)
  const contract = game.gameOver ? null : contractOf(game)
  const sums = pl.seasonSums ?? {}
  const kinds = (Object.keys(PRIVATE_LABEL) as PrivateKind[]).filter((k) => sums[k])
  const parts: [string, number][] = [
    ['Konto', w.cash],
    ['Immobilien', w.properties],
    ['Aktien', w.stocks],
    ['Luxus', w.luxury],
  ]
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="grid content-start gap-3">
        <Title>Vermögen</Title>
        <ul className="grid gap-1.5 text-sm">
          {parts.map(([label, v]) => (
            <li key={label} className="flex items-center gap-2">
              <span className="w-24 shrink-0">{label}</span>
              <span className="h-2 min-w-0 flex-1 rounded-full bg-line" aria-hidden>
                <span className="block h-full rounded-full bg-club" style={{ width: `${w.total > 0 ? Math.max(0, (v / w.total) * 100) : 0}%` }} />
              </span>
              <span className="w-24 shrink-0 text-right font-semibold num">{formatMoney(v)}</span>
            </li>
          ))}
        </ul>
        <ChartWithTable trend={wealthTrend(game, pl)} />
      </Card>

      <Card className="grid content-start gap-3">
        <Title>Einkommen</Title>
        {contract ? (
          <p className="text-sm">
            Gehalt <b className="num">{formatMoney(contract.salary)}</b> je Saison bis {contractEndLabel(game)}, ausgezahlt nach jedem Spieltag.{' '}
            <button className="font-semibold text-club underline underline-offset-2" onClick={() => go('trainer')}>
              Vertrag ansehen
            </button>
          </p>
        ) : (
          <p className="text-sm text-mut">Ohne Verein fließt kein Gehalt. Mieten, Dividenden und Unterhalt laufen weiter.</p>
        )}
        <ul className="grid gap-1 rounded-xl bg-panel2 p-3 text-sm">
          <li className="flex justify-between gap-2">
            <span>Mieteinnahmen je Saison</span>
            <b className="num">{formatMoney(run.rent)}</b>
          </li>
          <li className="flex justify-between gap-2">
            <span>Unterhalt je Saison</span>
            <b className="num">{run.upkeep ? formatMoney(-run.upkeep) : formatMoney(0)}</b>
          </li>
        </ul>
        <div>
          <div className="mb-1 text-xs text-mut">Diese Saison</div>
          {kinds.length === 0 ? (
            <p className="text-sm text-mut">Noch keine Buchungen.</p>
          ) : (
            <ul className="grid gap-1 text-sm">
              {kinds.map((k) => (
                <li key={k} className="flex justify-between gap-2 border-b border-line pb-1">
                  <span>{PRIVATE_LABEL[k]}</span>
                  <span className={`font-semibold num ${sums[k]! < 0 ? 'text-loss' : ''}`}>{formatMoney(sums[k]!)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card className="grid content-start gap-2 md:col-span-2">
        <Title>Letzte Buchungen</Title>
        {pl.log.length === 0 ? (
          <Empty>Gehalt, Mieten und Unterhalt laufen jeden Spieltag mit. Hier stehen Käufe, Verkäufe, Prämien und Dividenden.</Empty>
        ) : (
          <ul className="grid gap-1 text-sm">
            {[...pl.log].reverse().slice(0, 12).map((e, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 border-b border-line pb-1">
                <span className="min-w-0">
                  <span className="text-xs text-mut num">{e.matchday === 0 ? 'Saisonstart' : `Spieltag ${e.matchday}`} · </span>
                  {e.text}
                </span>
                <span className={`shrink-0 font-semibold num ${e.amount < 0 ? 'text-loss' : 'text-win'}`}>{formatMoney(e.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------- Immobilien

function Owned({ asset, name, sub, sellLabel, onSell }: { asset: OwnedAsset; name: string; sub: string; sellLabel: string; onSell: () => void }) {
  return (
    <li className="grid gap-2 rounded-xl bg-panel2 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold">{name}</div>
          <div className="text-xs text-mut">{sub}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-semibold num">{formatMoney(asset.value)}</div>
          <Change value={asset.value / asset.price - 1} className="text-xs" />
        </div>
      </div>
      <Button variant="ghost" className="min-h-10 text-sm" onClick={onSell}>
        {sellLabel}
      </Button>
    </li>
  )
}

function Properties({ game, onResult }: { game: GameState; onResult: (fb: TransferFeedback) => void }) {
  const pl = privateOf(game)
  const buy = useGame((s) => s.buyProperty)
  const sell = useGame((s) => s.sellProperty)
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="grid content-start gap-3">
        <Title>Deine Immobilien</Title>
        {pl.properties.length === 0 ? (
          <Empty>Noch keine Immobilie. Vermietete Objekte bringen jeden Spieltag Miete, alle kosten Unterhalt.</Empty>
        ) : (
          <ul className="grid gap-2">
            {pl.properties.map((a) => {
              const d = propertyDef(a.id)
              return (
                <Owned
                  key={a.uid}
                  asset={a}
                  name={d.name}
                  sub={`${d.rent ? `Miete ${formatMoney(d.rent)}` : 'selbst bewohnt'} · Unterhalt ${formatMoney(d.upkeep)} je Saison · gekauft für ${formatMoney(a.price)}`}
                  sellLabel={`Verkaufen für ${formatMoney(Math.round(a.value * (1 - PROPERTY_SALE_FEES)))}`}
                  onSell={() => onResult(sell(a.uid))}
                />
              )
            })}
          </ul>
        )}
        <p className="text-xs text-mut">
          Beim Kauf kommen {Math.round(PROPERTY_FEES * 100)} % Nebenkosten dazu, beim Verkauf gehen {Math.round(PROPERTY_SALE_FEES * 100)} % an den Makler. Die Werte ändern sich mit jeder neuen
          Saison.
        </p>
      </Card>
      <Card className="grid content-start gap-3">
        <Title>Angebote</Title>
        <ul className="grid gap-2">
          {PROPERTIES.map((d) => {
            const cost = propertyCost(d)
            const missing = cost - pl.cash
            const net = d.rent - d.upkeep
            return (
              <li key={d.id} className="grid gap-2 rounded-xl bg-panel2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">{d.name}</div>
                    <div className="text-xs text-mut">{d.text}</div>
                  </div>
                  <div className="shrink-0 text-right font-semibold num">{formatMoney(d.price)}</div>
                </div>
                <div className="text-xs text-mut">
                  {d.rent ? `Miete ${formatMoney(d.rent)}` : 'Keine Miete'} · Unterhalt {formatMoney(d.upkeep)} · {net >= 0 ? 'Rendite' : 'Kosten'}{' '}
                  {d.rent ? pct(net / d.price) : formatMoney(-net)} je Saison
                </div>
                <Button variant="ghost" className="min-h-10 text-sm" disabled={missing > 0} onClick={() => onResult(buy(d.id))}>
                  {missing > 0 ? `Es fehlen ${formatMoney(Math.ceil(missing))}` : `Kaufen für ${formatMoney(cost)}`}
                </Button>
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------- Börse

function stockTrend(game: GameState, pl: PrivateLife, s: StockDef): Trend {
  const hist = pl.priceHistory[s.id] ?? [priceOf(pl, s.id)]
  return {
    kind: 'kurs',
    label: s.name,
    points: hist.map((value, i) => ({ matchday: (pl.historyFrom ?? 0) + i, value })),
    domain: [0, Math.max(...hist)],
    rounds: userLeague(game).matchdays.length,
  }
}

function Market({ game, onResult }: { game: GameState; onResult: (fb: TransferFeedback) => void }) {
  const pl = privateOf(game)
  const [open, setOpen] = useState<string | null>(null)
  const held = Object.entries(pl.shares)
  const value = held.reduce((s, [id, h]) => s + h.count * priceOf(pl, id), 0)
  const cost = held.reduce((s, [, h]) => s + h.cost, 0)
  return (
    <div className="grid gap-4">
      <Card className="grid gap-2">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Stat label="Depotwert" value={formatMoney(Math.round(value))} sub={held.length ? `${held.length} ${held.length === 1 ? 'Wertpapier' : 'Wertpapiere'}` : 'noch leer'} />
          {held.length > 0 && (
            <div className="text-right text-sm">
              <div className="text-xs text-mut">seit dem Kauf</div>
              <Change value={cost > 0 ? value / cost - 1 : 0} className="font-semibold" />
            </div>
          )}
        </div>
        <p className="text-xs text-mut">
          Alle Firmen sind erfunden. Die Kurse bewegen sich nach jedem Spieltag, Dividenden gibt es zum Saisonende. Ordergebühr {formatMoney(5)} oder 0,25 %.
        </p>
      </Card>
      <ul className="grid gap-2 md:grid-cols-2">
        {STOCKS.map((s) => (
          <StockRow key={s.id} game={game} pl={pl} stock={s} open={open === s.id} onToggle={() => setOpen(open === s.id ? null : s.id)} onResult={onResult} />
        ))}
      </ul>
    </div>
  )
}

function StockRow({
  game,
  pl,
  stock: s,
  open,
  onToggle,
  onResult,
}: {
  game: GameState
  pl: PrivateLife
  stock: StockDef
  open: boolean
  onToggle: () => void
  onResult: (fb: TransferFeedback) => void
}) {
  const trade = useGame((st) => st.tradeShares)
  const [count, setCount] = useState(10)
  const price = priceOf(pl, s.id)
  const start = pl.priceHistory[s.id]?.[0] ?? price
  const h = pl.shares[s.id]
  const max = affordableShares(game, s.id)
  const amount = count * price
  return (
    <li className={`rounded-2xl bg-panel p-3 ${open ? 'md:col-span-2' : ''}`}>
      <button className="flex w-full items-center justify-between gap-2 text-left" onClick={onToggle} aria-expanded={open}>
        <span className="min-w-0">
          <span className="block truncate font-semibold">{s.name}</span>
          <span className="block text-xs text-mut">
            {s.sector}
            {s.dividend ? ` · Dividende ${pct(s.dividend)}` : ' · keine Dividende'}
            {h ? ` · ${h.count.toLocaleString('de-DE')} Stück` : ''}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-semibold num">{euro(price)}</span>
          <Change value={price / start - 1} className="text-xs" />
        </span>
      </button>
      {open && (
        <div className="mt-3 grid gap-3">
          <ChartWithTable trend={stockTrend(game, pl, s)} />
          {h && (
            <div className="rounded-xl bg-panel2 p-3 text-sm">
              Im Depot: <b className="num">{h.count.toLocaleString('de-DE')}</b> Stück, Wert <b className="num">{formatMoney(Math.round(h.count * price))}</b>, eingekauft für{' '}
              {formatMoney(Math.round(h.cost))} (<Change value={h.cost > 0 ? (h.count * price) / h.cost - 1 : 0} />)
            </div>
          )}
          <div className="grid gap-2">
            <label className="text-xs text-mut" htmlFor={`anzahl-${s.id}`}>
              Stückzahl
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id={`anzahl-${s.id}`}
                type="number"
                inputMode="numeric"
                min={1}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                className="min-h-11 w-28 rounded-xl bg-panel2 px-3 font-semibold num ring-1 ring-line"
              />
              {[1, 10, 100].map((n) => (
                <Button key={n} variant="ghost" className="min-h-11 px-3 text-sm" onClick={() => setCount(n)}>
                  {n}
                </Button>
              ))}
              <Button variant="ghost" className="min-h-11 px-3 text-sm" disabled={max < 1} onClick={() => setCount(Math.max(1, max))}>
                Max {max.toLocaleString('de-DE')}
              </Button>
            </div>
            <div className="text-xs text-mut num">
              {count.toLocaleString('de-DE')} × {euro(price)} = {formatMoney(Math.round(amount))} · Gebühr {formatMoney(Math.round(orderFee(amount)))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button disabled={count > max} onClick={() => onResult(trade(s.id, count))}>
                Kaufen
              </Button>
              <Button variant="ghost" disabled={!h} onClick={() => onResult(trade(s.id, -Math.min(count, h?.count ?? 0)))}>
                {h && count > h.count ? `Alle ${h.count} verkaufen` : 'Verkaufen'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </li>
  )
}

// ---------------------------------------------------------------- Luxus

function Luxury({ game, onResult }: { game: GameState; onResult: (fb: TransferFeedback) => void }) {
  const pl = privateOf(game)
  const buy = useGame((s) => s.buyLuxury)
  const sell = useGame((s) => s.sellLuxury)
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="grid content-start gap-3">
        <Title>Dein Besitz</Title>
        {pl.luxury.length === 0 ? (
          <Empty>Noch nichts gegönnt. Fahrzeuge verlieren an Wert, Sammlerstücke können ihn halten.</Empty>
        ) : (
          <ul className="grid gap-2">
            {pl.luxury.map((a) => {
              const d = luxuryDef(a.id)
              return (
                <Owned
                  key={a.uid}
                  asset={a}
                  name={d.name}
                  sub={`${d.category} · Unterhalt ${formatMoney(d.upkeep)} je Saison · gekauft für ${formatMoney(a.price)}`}
                  sellLabel={`Verkaufen für ${formatMoney(a.value)}`}
                  onSell={() => onResult(sell(a.uid))}
                />
              )
            })}
          </ul>
        )}
      </Card>
      <Card className="grid content-start gap-3">
        <Title>Gönn dir was</Title>
        <ul className="grid gap-2">
          {LUXURY.map((d) => {
            const missing = d.price - pl.cash
            return (
              <li key={d.id} className="grid gap-2 rounded-xl bg-panel2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">{d.name}</div>
                    <div className="text-xs text-mut">
                      {d.category} · Unterhalt {formatMoney(d.upkeep)} je Saison · Wiederverkauf sofort {Math.round(d.resale * 100)} %,{' '}
                      {d.drift >= 0 ? 'gewinnt eher an Wert' : 'verliert jedes Jahr an Wert'}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-semibold num">{formatMoney(d.price)}</div>
                </div>
                <Button variant="ghost" className="min-h-10 text-sm" disabled={missing > 0} onClick={() => onResult(buy(d.id))}>
                  {missing > 0 ? `Es fehlen ${formatMoney(Math.ceil(missing))}` : 'Kaufen'}
                </Button>
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}

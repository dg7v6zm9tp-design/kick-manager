import { useMemo, useState } from 'react'
import { Crest } from '../components/Crest'
import { PlayerAvatar } from '../components/Face'
import { NationTag } from '../components/IntlBits'
import { StatusTag } from '../components/PlayerBits'
import { PlayerSheet } from '../components/PlayerSheet'
import { BuyActions } from '../components/TransferActions'
import { TransferTicker } from '../components/TransferTicker'
import { AbroadScouting } from '../components/AbroadScouting'
import { PreContractCard } from '../components/PreContractCard'
import { Button, Card, Empty, Stat, Tabs } from '../components/ui'
import { POSITION_ORDER } from '../data/formations'
import { etatOf, planRoom } from '../engine/etat'
import { playerName, squadOf, teamById } from '../engine/season'
import { askingPrice, MAX_SQUAD, signingFee, transferWindow } from '../engine/transfers'
import { formatMoney } from '../engine/value'
import { isYouthPlayer } from '../engine/youth'
import { potentialText, potentialView } from '../engine/scouting'
import { useGame } from '../store/game'
import type { Position } from '../types'

const PRICE_LIMITS = [0, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000]
const MIN_STRENGTH = [0, 55, 60, 65, 70, 75]

export function Market() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const answerOffer = useGame((s) => s.answerOffer)
  const [tab, setTab] = useState<'suche' | 'angebote' | 'ausland' | 'ticker'>('suche')
  const [pos, setPos] = useState<Position | 'Alle'>('Alle')
  const [maxPrice, setMaxPrice] = useState(0)
  const [minStrength, setMinStrength] = useState(0)
  const [freeOnly, setFreeOnly] = useState(false)
  const [expiringOnly, setExpiringOnly] = useState(false)
  const [limit, setLimit] = useState(30)
  const [openId, setOpenId] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const user = teamById(game, game.userTeamId)
  const window = transferWindow(game)
  const squadSize = squadOf(game, user.id).length
  const etat = etatOf(game)
  const salaryRoom = etat.wageLimit - etat.payroll
  const planMax = planRoom(game)
  const openOffers = game.offers.filter((o) => o.status === 'offen')

  const rows = useMemo(() => {
    return Object.values(game.players)
      .filter((p) => p.teamId !== game.userTeamId && p.loan?.fromId !== game.userTeamId && !isYouthPlayer(game, p))
      .filter((p) => !freeOnly || p.teamId === null)
      .filter((p) => !expiringOnly || (p.teamId !== null && p.contractYears === 0 && !p.loan))
      .filter((p) => pos === 'Alle' || p.position === pos)
      .filter((p) => p.strength >= minStrength)
      .map((p) => ({ p, price: p.teamId === null ? signingFee(p) : askingPrice(game, p) }))
      .filter((r) => !maxPrice || (r.price !== null && r.price <= maxPrice))
      .sort((a, b) => b.p.strength - a.p.strength || (a.price ?? 0) - (b.price ?? 0))
  }, [game, pos, maxPrice, minStrength, freeOnly, expiringOnly])

  const open = openId ? game.players[openId] : null

  return (
    <div className="grid gap-4">
      <section className={`rounded-2xl p-4 ${window.open ? 'bg-grass-dark text-white' : 'bg-panel'}`}>
        <div className="font-display text-2xl font-bold">{window.open ? 'Transferfenster offen' : 'Transferfenster geschlossen'}</div>
        <p className={`text-sm ${window.open ? 'text-white/85' : 'text-mut'}`}>{window.label}</p>
      </section>

      <Card className="grid grid-cols-3 gap-3">
        <Stat label="Kontostand" value={<span className="whitespace-nowrap text-xl">{formatMoney(user.balance)}</span>} />
        <Stat
          label="Gehaltsrahmen frei"
          value={<span className="whitespace-nowrap text-xl">{formatMoney(Math.max(0, salaryRoom))}</span>}
          sub={<span className="whitespace-nowrap">Finanzplan: {formatMoney(planMax)}</span>}
        />
        <Stat label="Kader" value={<span className="whitespace-nowrap text-xl">{`${squadSize}/${MAX_SQUAD}`}</span>} />
        <Button variant="ghost" className="col-span-3" onClick={() => go('finanzen')}>
          Finanzen ansehen
        </Button>
      </Card>

      <PreContractCard game={game} onOpen={setOpenId} />

      <Tabs
        fit
        value={tab}
        onChange={setTab}
        options={[
          { id: 'suche', label: 'Suche' },
          { id: 'angebote', label: `Angebote${openOffers.length ? ` (${openOffers.length})` : ''}` },
          { id: 'ausland', label: `Ausland${game.abroad?.finds.length ? ` (${game.abroad.finds.length})` : ''}` },
          { id: 'ticker', label: 'Ticker' },
        ]}
      />

      {tab === 'suche' && (
        <>
          <div className="flex gap-1 overflow-x-auto pb-1" role="group" aria-label="Position">
            {(['Alle', ...POSITION_ORDER] as const).map((p) => (
              <button
                key={p}
                aria-pressed={pos === p}
                onClick={() => setPos(p)}
                className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${pos === p ? 'bg-club text-club-ink' : 'bg-panel text-mut hover:text-ink'}`}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <select id="max-price" value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className="min-h-11 rounded-xl border border-line bg-panel px-3 text-base">
              {PRICE_LIMITS.map((v) => (
                <option key={v} value={v}>
                  {v === 0 ? 'Jeder Preis' : `bis ${formatMoney(v)}`}
                </option>
              ))}
            </select>
            <select id="min-strength" value={minStrength} onChange={(e) => setMinStrength(Number(e.target.value))} className="min-h-11 rounded-xl border border-line bg-panel px-3 text-base">
              {MIN_STRENGTH.map((v) => (
                <option key={v} value={v}>
                  {v === 0 ? 'Jede Stärke' : `Stärke ab ${v}`}
                </option>
              ))}
            </select>
            <label className="flex min-h-11 items-center gap-2 rounded-xl bg-panel px-3 text-sm">
              <input id="free-only" type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} className="size-5 shrink-0 accent-[var(--club)]" />
              Nur vereinslose
            </label>
            <label className="flex min-h-11 items-center gap-2 rounded-xl bg-panel px-3 text-sm">
              <input id="expiring-only" type="checkbox" checked={expiringOnly} onChange={(e) => setExpiringOnly(e.target.checked)} className="size-5 shrink-0 accent-[var(--club)]" />
              Vertrag endet
            </label>
          </div>
          <Card className="p-2">
            {rows.length === 0 && <Empty>Keine Spieler für diese Filter.</Empty>}
            <ul className="grid gap-1">
              {rows.slice(0, limit).map(({ p, price }) => {
                const team = p.teamId ? teamById(game, p.teamId) : null
                return (
                  <li key={p.id}>
                    <button onClick={() => setOpenId(p.id)} className="grid w-full grid-cols-[2.75rem_minmax(0,1fr)_4rem] items-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-panel2">
                      <PlayerAvatar player={p} />
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-semibold">{playerName(p)}</span>
                          <NationTag player={p} />
                          <StatusTag p={p} />
                        </span>
                        <span className="flex items-center gap-1.5 text-xs text-mut num">
                          {team ? <Crest team={team} size={14} /> : null}
                          <span className="truncate">{team ? team.shortName : 'vereinslos'}</span>
                          <span className="shrink-0">
                            · {p.age} J. · {price === null ? 'unverkäuflich' : p.teamId === null ? `Handgeld ${formatMoney(price)}` : formatMoney(price)}
                          </span>
                        </span>
                      </span>
                      <span className="text-right num">
                        <span className="block font-display text-2xl font-bold leading-none">{p.strength}</span>
                        <span className="block text-[11px] text-mut">Pot. {potentialText(potentialView(game, p))}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {rows.length > limit && (
              <Button variant="ghost" className="mt-2 w-full" onClick={() => setLimit(limit + 30)}>
                Mehr anzeigen ({rows.length - limit} weitere)
              </Button>
            )}
          </Card>
        </>
      )}

      {tab === 'angebote' && (
        <Card className="grid gap-2">
          {msg && <p className="rounded-xl bg-panel2 px-3 py-2 text-sm font-semibold" role="status">{msg}</p>}
          {openOffers.length === 0 && <Empty>Keine offenen Angebote für deine Spieler. Biete Spieler im Kader an, um Angebote zu bekommen.</Empty>}
          {openOffers.map((o) => {
            const p = game.players[o.playerId]
            const from = teamById(game, o.fromTeamId)
            return (
              <div key={o.id} className="grid gap-2 rounded-xl bg-panel2 p-3">
                <div className="flex items-center gap-2">
                  <Crest team={from} size={28} />
                  <div className="min-w-0 flex-1 text-sm">
                    <b>{from.name}</b> bietet <b>{formatMoney(o.amount)}</b> für <b>{playerName(p)}</b>
                    <div className="text-xs text-mut">
                      {p.position} · Stärke {p.strength} · Marktwert {formatMoney(p.marketValue)}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button disabled={!window.open} onClick={() => setMsg(answerOffer(o.id, true).message)}>
                    Annehmen
                  </Button>
                  <Button variant="ghost" onClick={() => setMsg(answerOffer(o.id, false).message)}>
                    Ablehnen
                  </Button>
                </div>
              </div>
            )
          })}
          {game.offers.some((o) => o.status !== 'offen') && (
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-2 text-mut">Frühere Angebote</summary>
              <ul className="grid gap-1">
                {game.offers
                  .filter((o) => o.status !== 'offen')
                  .slice(-15)
                  .reverse()
                  .map((o) => (
                    <li key={o.id} className="flex justify-between gap-2 text-mut">
                      <span className="truncate">
                        {game.players[o.playerId] ? playerName(game.players[o.playerId]) : '–'} · {teamById(game, o.fromTeamId).shortName}
                      </span>
                      <span className="shrink-0 num">
                        {formatMoney(o.amount)} · {o.status}
                      </span>
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </Card>
      )}

      {tab === 'ticker' && <TransferTicker game={game} />}
      {tab === 'ausland' && <AbroadScouting game={game} />}

      {open && <PlayerSheet player={open} onClose={() => setOpenId(null)} actions={<BuyActions game={game} player={open} />} />}
    </div>
  )
}

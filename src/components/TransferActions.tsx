import { useState } from 'react'
import {
  askingPrice,
  buyBlocker,
  extensionBlocker,
  extensionSalary,
  extensionYears,
  newSalary,
  signingFee,
  talksBroken,
  transferWindow,
} from '../engine/transfers'
import { formatMoney, roundMoney } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, Player } from '../types'
import { Button } from './ui'

export function Feedback({ fb }: { fb: TransferFeedback | null }) {
  if (!fb) return null
  const color = fb.outcome === 'angenommen' ? 'bg-win/15 text-win' : fb.outcome === 'gegenangebot' ? 'bg-draw/15 text-draw' : 'bg-loss/15 text-loss'
  return (
    <p className={`rounded-xl px-3 py-2 text-sm font-semibold ${color}`} role="status">
      {fb.message}
    </p>
  )
}

/** Kaufen: Gebot abgeben bzw. vereinslosen Spieler verpflichten */
export function BuyActions({ game, player }: { game: GameState; player: Player }) {
  const { bid, takeCounter, signFree } = useGame()
  const asking = askingPrice(game, player)
  const [amount, setAmount] = useState(asking ?? 0)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const neg = game.negotiations.find((n) => n.playerId === player.id)
  const window = transferWindow(game)

  if (player.teamId === game.userTeamId) return <Feedback fb={fb} />

  if (player.teamId === null) {
    const fee = signingFee(player)
    const blocker = buyBlocker(game, player, fee)
    return (
      <div className="grid gap-2 rounded-2xl bg-panel2 p-3">
        <div className="text-sm">
          Vereinslos · Handgeld <b>{formatMoney(fee)}</b> · Gehalt <b>{formatMoney(newSalary(player))}</b>/Saison
        </div>
        {blocker && !fb && <p className="text-sm text-loss">{blocker}</p>}
        <Button disabled={!!blocker} onClick={() => setFb(signFree(player.id))}>
          Verpflichten
        </Button>
        <Feedback fb={fb} />
      </div>
    )
  }

  if (asking === null) return <p className="rounded-2xl bg-panel2 p-3 text-sm text-mut">Der Verein gibt den Spieler derzeit nicht ab.</p>
  const blocker = buyBlocker(game, player, amount)
  const broken = talksBroken(game, player.id)
  return (
    <div className="grid gap-2 rounded-2xl bg-panel2 p-3">
      <div className="text-sm">
        Forderung <b>{formatMoney(asking)}</b> · Gehalt im neuen Vertrag <b>{formatMoney(newSalary(player))}</b>/Saison
      </div>
      {!window.open && <p className="text-sm text-mut">{window.label}</p>}
      <label className="grid gap-1 text-sm">
        <span className="text-xs text-mut">Dein Gebot in Euro</span>
        <input
          id="bid-amount"
          type="number"
          inputMode="numeric"
          min={0}
          step={50_000}
          value={amount}
          onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
          className="min-h-11 rounded-xl border border-line bg-panel px-3 text-base num"
        />
        <span className="text-xs text-mut num">{formatMoney(amount)}</span>
      </label>
      <div className="flex flex-wrap gap-1">
        {[0.7, 0.85, 1].map((f) => (
          <button key={f} onClick={() => setAmount(roundMoney(asking * f))} className="min-h-10 rounded-lg bg-panel px-3 text-sm font-semibold hover:bg-line">
            {f === 1 ? 'Forderung' : `${Math.round(f * 100)} %`}
          </button>
        ))}
      </div>
      {blocker && window.open && <p className="text-sm text-loss">{blocker}</p>}
      {broken && <p className="text-sm text-loss">Der Verein hat die Gespräche abgebrochen.</p>}
      <Button disabled={!!blocker || broken} onClick={() => setFb(bid(player.id, amount))}>
        Gebot abgeben
      </Button>
      {neg?.status === 'gegenangebot' && neg.counter && (
        <Button variant="ghost" disabled={!!buyBlocker(game, player, neg.counter)} onClick={() => setFb(takeCounter(player.id))}>
          Gegenangebot über {formatMoney(neg.counter)} annehmen
        </Button>
      )}
      <Feedback fb={fb} />
    </div>
  )
}

/** Verkaufen: eigenen Spieler anbieten oder Angebot beantworten */
export function SellActions({ game, player }: { game: GameState; player: Player }) {
  const { offerPlayer, answerOffer } = useGame()
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const window = transferWindow(game)
  const offer = game.offers.find((o) => o.playerId === player.id && o.status === 'offen')
  if (player.teamId !== game.userTeamId) return <Feedback fb={fb} />
  return (
    <div className="grid gap-2 rounded-2xl bg-panel2 p-3">
      {!window.open && <p className="text-sm text-mut">{window.label}</p>}
      {player.contractYears < 2 && <ContractActions game={game} player={player} />}
      {offer ? (
        <>
          <div className="text-sm">
            <b>{game.teams.find((t) => t.id === offer.fromTeamId)?.name}</b> bietet <b>{formatMoney(offer.amount)}</b> (Marktwert {formatMoney(player.marketValue)}).
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={!window.open} onClick={() => setFb(answerOffer(offer.id, true))}>
              Annehmen
            </Button>
            <Button variant="ghost" onClick={() => setFb(answerOffer(offer.id, false))}>
              Ablehnen
            </Button>
          </div>
        </>
      ) : (
        <Button variant="ghost" disabled={!window.open} onClick={() => {
            const r = offerPlayer(player.id)
            // Ein neues Angebot erscheint direkt oben – nur Absagen als Meldung zeigen
            setFb(r.outcome === 'angenommen' ? null : r)
          }}>
          Auf dem Transfermarkt anbieten
        </Button>
      )}
      <Feedback fb={fb} />
    </div>
  )
}

/** Vertrag verlängern (für Verträge mit höchstens einer Saison Restlaufzeit) */
export function ContractActions({ game, player, compact = false }: { game: GameState; player: Player; compact?: boolean }) {
  const extend = useGame((s) => s.extend)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  if (player.teamId !== game.userTeamId) return null
  if (player.contractYears >= 2) return <Feedback fb={fb} />
  const years = extensionYears(player)
  if (years.length === 0) {
    return <p className="text-sm text-mut">{player.age} Jahre – der Spieler beendet nach Vertragsende seine Karriere.</p>
  }
  const salary = extensionSalary(player)
  return (
    <div className="grid gap-2">
      {!compact && (
        <div className="text-sm">
          {player.contractYears === 0 ? 'Vertrag endet zum Saisonende.' : 'Vertrag läuft noch eine Saison.'} Forderung: <b>{formatMoney(salary)}</b>/Saison
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {years.map((y) => {
          const blocker = extensionBlocker(game, player, y)
          return (
            <Button key={y} variant="ghost" className="flex-1" disabled={!!blocker} title={blocker ?? undefined} onClick={() => setFb(extend(player.id, y))}>
              +{y} {y === 1 ? 'Saison' : 'Saisons'}
            </Button>
          )
        })}
      </div>
      {extensionBlocker(game, player, years[0]) && !fb && <p className="text-xs text-loss">{extensionBlocker(game, player, years[0])}</p>}
      <Feedback fb={fb} />
    </div>
  )
}

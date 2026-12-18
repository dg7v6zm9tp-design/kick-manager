import { useState } from 'react'
import {
  askingPrice,
  buyBlocker,
  contractAsk,
  contractTalk,
  extensionBlocker,
  extensionYears,
  MAX_CONTRACT_OFFERS,
  newSalary,
  preferredYears,
  signingFee,
  talksBroken,
  transferWindow,
} from '../engine/transfers'
import { FAVORITE_SALE, fanFavorite } from '../engine/fans'
import { formatMoney, roundMoney, roundSalary } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, Player } from '../types'
import { FavoriteMark } from './PlayerBits'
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
  const favorite = fanFavorite(game)?.id === player.id
  return (
    <div className="grid gap-2 rounded-2xl bg-panel2 p-3">
      {!window.open && <p className="text-sm text-mut">{window.label}</p>}
      {favorite && (
        <p className="flex items-start gap-2 text-sm">
          <span className="mt-0.5 shrink-0">
            <FavoriteMark />
          </span>
          <span>Er ist der Publikumsliebling. Ein Verkauf kostet {-FAVORITE_SALE} Punkte Fanstimmung und kann einen Protest auslösen.</span>
        </p>
      )}
      <ContractActions game={game} player={player} />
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

/** Angebotsstufen in Prozent der Beraterforderung */
const OFFER_STEPS = [80, 82.5, 85, 87.5, 90, 92.5, 95, 97.5, 100]

/** Vertragsverhandlung (für Verträge mit höchstens einer Saison Restlaufzeit) */
export function ContractActions({ game, player }: { game: GameState; player: Player }) {
  const offer = useGame((s) => s.offerContract)
  const takeCounter = useGame((s) => s.takeContractCounter)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const [open, setOpen] = useState(false)
  const allowed = extensionYears(player)
  const [years, setYears] = useState(() => preferredYears(player) || 1)
  const [step, setStep] = useState(OFFER_STEPS.length - 3)
  if (player.teamId !== game.userTeamId) return null
  if (player.contractYears >= 2) return <Feedback fb={fb} />
  if (allowed.length === 0) {
    return <p className="text-sm text-mut">{player.age} Jahre – der Spieler beendet nach Vertragsende seine Karriere.</p>
  }
  const y = allowed.includes(years) ? years : allowed[allowed.length - 1]
  const ask = contractAsk(game, player, y)
  const amount = roundSalary((ask * OFFER_STEPS[step]) / 100)
  const talk = contractTalk(game, player.id)
  const blocker = extensionBlocker(game, player, y, amount)
  const counter = talk?.counter
  const wish = preferredYears(player)
  const status = player.contractYears === 0 ? 'Vertrag endet zum Saisonende.' : 'Vertrag läuft noch eine Saison.'

  if (!open) {
    return (
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>
            {status} Berater fordert ca. <b>{formatMoney(contractAsk(game, player, wish))}</b>/Saison.
          </span>
          <Button variant="ghost" className="bg-panel" onClick={() => setOpen(true)} disabled={!!talk?.closed && !counter}>
            Verhandeln
          </Button>
        </div>
        {(player.wantsOut || (talk?.closed && !counter)) && <p className="text-xs text-loss">{extensionBlocker(game, player, y)}</p>}
        <Feedback fb={fb} />
      </div>
    )
  }

  return (
    <div className="grid gap-3 rounded-xl border border-line p-3">
      <div className="text-sm">
        {status} Wunschlaufzeit: <b>{wish === 1 ? '1 Saison' : `${wish} Saisons`}</b>, aktuelles Gehalt {formatMoney(player.salary)}.
      </div>
      <div className="grid gap-1">
        <span className="text-xs text-mut">Verlängerung um</span>
        <div className="flex gap-2" role="group" aria-label="Laufzeit">
          {allowed.map((n) => (
            <button
              key={n}
              aria-pressed={y === n}
              onClick={() => setYears(n)}
              className={`min-h-11 flex-1 rounded-xl text-sm font-semibold ${y === n ? 'bg-club text-club-ink' : 'bg-panel text-mut hover:text-ink'}`}
            >
              {n} {n === 1 ? 'Saison' : 'Saisons'}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-1">
        <span className="text-xs text-mut">
          Forderung bei dieser Laufzeit: {formatMoney(ask)}/Saison · dein Angebot ({String(OFFER_STEPS[step]).replace('.', ',')} %):
        </span>
        <div className="flex items-center gap-2">
          <Button variant="ghost" className="w-12 bg-panel text-xl" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0} aria-label="Weniger bieten">
            −
          </Button>
          <span className="flex-1 text-center font-display text-2xl font-bold num">{formatMoney(amount)}</span>
          <Button
            variant="ghost"
            className="w-12 bg-panel text-xl"
            onClick={() => setStep(Math.min(OFFER_STEPS.length - 1, step + 1))}
            disabled={step === OFFER_STEPS.length - 1}
            aria-label="Mehr bieten"
          >
            +
          </Button>
        </div>
      </div>
      <Button disabled={!!blocker} onClick={() => setFb(offer(player.id, amount, y))}>
        Angebot machen
      </Button>
      {counter && (
        <Button variant="ghost" className="bg-panel" onClick={() => setFb(takeCounter(player.id))}>
          Forderung annehmen: {formatMoney(counter.salary)} · {counter.years === 1 ? '1 Saison' : `${counter.years} Saisons`}
        </Button>
      )}
      {blocker && <p className="text-xs text-loss">{blocker}</p>}
      {talk && !talk.closed && (
        <p className="text-xs text-mut">
          Gescheiterte Angebote: {talk.attempts} von {MAX_CONTRACT_OFFERS} – danach bricht er die Gespräche ab.
        </p>
      )}
      <Feedback fb={fb} />
    </div>
  )
}

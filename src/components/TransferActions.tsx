import { useState } from 'react'
import {
  askingPrice,
  buyBlocker,
  CLAUSE_OPTIONS,
  clauseAmount,
  contractAsk,
  contractTalk,
  extensionBlocker,
  extensionYears,
  MAX_CONTRACT_OFFERS,
  EXTEND_FROM,
  LENGTH_PREMIUM,
  MAX_CONTRACT_YEARS,
  newSalary,
  preferredYears,
  signingFee,
  signingWish,
  signingYears,
  talksBroken,
  transferWindow,
} from '../engine/transfers'
import { FAVORITE_SALE, fanFavorite } from '../engine/fans'
import { lendBlocker, lendTargets, loanInBlocker, loanInTerms, optionBlocker } from '../engine/loans'
import { clauseBlocker, clauseRisk } from '../engine/clauses'
import {
  deadlineText,
  preContractAsk,
  preContractBlocker,
  preContractEligibility,
  preContractFee,
  preContractOf,
  preContractPhase,
  preInterestOf,
} from '../engine/precontract'
import { leagueById, playerName, teamById, userLeague, winterBreak } from '../engine/query'
import { formatMoney, roundMoney, roundSalary } from '../engine/value'
import { extensionWarning, financePlan, frameWarning, nextEtat, type PlanChange } from '../engine/etat'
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

const seasons = (n: number) => (n === 1 ? 'Saison' : 'Saisons')

/** Weicher Hinweis, wenn ein Geschäft den Kaderetat überzieht (kein Verbot) */
function EtatNote({ text }: { text: string | null }) {
  if (!text) return null
  return <p className="text-sm text-draw">! {text}</p>
}

/** Änderung am Finanzplan durch einen neuen Vertrag mit Ablöse bzw. Handgeld */
const signing = (pay: number, salary: number): PlanChange => ({ pay, salaryNow: salary, salaryNext: salary })

/** Laufzeit-Auswahl für einen neuen Vertrag samt Gehalt (6 % Aufschlag je Saison Abstand zum Wunsch) */
function LengthPicker({ player, years, onChange }: { player: Player; years: number; onChange: (n: number) => void }) {
  const options = signingYears(player)
  const wish = signingWish(player)
  return (
    <div className="grid gap-1">
      <span className="text-xs text-mut">
        Vertragslaufzeit · Wunsch des Spielers: {wish} {seasons(wish)}
      </span>
      <div className="grid grid-cols-5 gap-1" role="group" aria-label="Vertragslaufzeit">
        {options.map((n) => (
          <button
            key={n}
            aria-pressed={years === n}
            onClick={() => onChange(n)}
            className={`min-h-11 rounded-xl px-1 text-sm font-semibold leading-tight ${years === n ? 'bg-club text-club-ink' : 'bg-panel text-mut hover:text-ink'}`}
          >
            {n}
            <span className="block text-[11px] font-normal">{seasons(n)}</span>
          </button>
        ))}
      </div>
      <span className="text-sm">
        Gehalt bei {years} {seasons(years)}: <b>{formatMoney(newSalary(player, years))}</b>/Saison
        {years !== wish && <span className="text-mut"> (+{Math.round(Math.abs(years - wish) * LENGTH_PREMIUM * 100)}{"\u00a0"}% gegenüber dem Wunsch)</span>}
      </span>
    </div>
  )
}

/** Kaufen: Gebot abgeben bzw. vereinslosen Spieler verpflichten */
export function BuyActions({ game, player }: { game: GameState; player: Player }) {
  const { bid, takeCounter, signFree } = useGame()
  const asking = askingPrice(game, player)
  const [amount, setAmount] = useState(asking ?? 0)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const [chosen, setYears] = useState(() => signingWish(player))
  const years = signingYears(player).includes(chosen) ? chosen : signingWish(player)
  const neg = game.negotiations.find((n) => n.playerId === player.id)
  const window = transferWindow(game)

  if (player.teamId === game.userTeamId) return <Feedback fb={fb} />

  if (player.teamId === null) {
    const fee = signingFee(player)
    const blocker = buyBlocker(game, player, fee, years)
    return (
      <div className="grid gap-2 rounded-2xl bg-panel2 p-3">
        <div className="text-sm">
          Vereinslos · Handgeld <b>{formatMoney(fee)}</b>
        </div>
        <LengthPicker player={player} years={years} onChange={setYears} />
        {blocker && !fb && <p className="text-sm text-loss">{blocker}</p>}
        {!blocker && !fb && <EtatNote text={frameWarning(game, signing(fee, newSalary(player, years)))} />}
        <Button disabled={!!blocker} onClick={() => setFb(signFree(player.id, years))}>
          Verpflichten
        </Button>
        <Feedback fb={fb} />
      </div>
    )
  }

  if (player.loan) return <LoanNote game={game} player={player} />
  const pre = <PreContractActions game={game} player={player} />
  // Mit Vorabvertrag ist er für die neue Saison gebunden: kein Kauf mehr
  if (preContractOf(game, player.id)) return <div className="grid gap-2">{pre}</div>
  if (asking === null) {
    return (
      <div className="grid gap-2">
        {pre}
        <p className="rounded-2xl bg-panel2 p-3 text-sm text-mut">Der Verein gibt den Spieler derzeit nicht ab.</p>
        <ClauseActions game={game} player={player} onResult={setFb} years={years} onYears={setYears} />
        <LoanInActions game={game} player={player} onResult={setFb} />
      </div>
    )
  }
  const blocker = buyBlocker(game, player, amount, years)
  const broken = talksBroken(game, player.id)
  return (
    <div className="grid gap-2">
    {pre}
    <div className="grid gap-2 rounded-2xl bg-panel2 p-3">
      <div className="text-sm">
        Forderung des Vereins <b>{formatMoney(asking)}</b>
      </div>
      <LengthPicker player={player} years={years} onChange={setYears} />
      <ClauseActions game={game} player={player} onResult={setFb} years={years} inline />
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
      {!blocker && !broken && <EtatNote text={frameWarning(game, signing(amount, newSalary(player, years)))} />}
      {broken && <p className="text-sm text-loss">Der Verein hat die Gespräche abgebrochen.</p>}
      <Button disabled={!!blocker || broken} onClick={() => setFb(bid(player.id, amount, years))}>
        Gebot abgeben
      </Button>
      {neg?.status === 'gegenangebot' && neg.counter && (
        <Button variant="ghost" disabled={!!buyBlocker(game, player, neg.counter, years)} onClick={() => setFb(takeCounter(player.id, years))}>
          Gegenangebot über {formatMoney(neg.counter)} annehmen
        </Button>
      )}
      <Feedback fb={fb} />
      <LoanInActions game={game} player={player} onResult={setFb} />
    </div>
    </div>
  )
}

/** Vorabvertrag: fremder Spieler mit auslaufendem Vertrag, ab der Winterpause */
function PreContractActions({ game, player }: { game: GameState; player: Player }) {
  const offer = useGame((s) => s.offerPreContract)
  const takeCounter = useGame((s) => s.takePreCounter)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const [open, setOpen] = useState(false)
  const [chosen, setYears] = useState(() => signingWish(player))
  const [step, setStep] = useState(OFFER_STEPS.length - 3)
  if (!player.teamId || player.teamId === game.userTeamId || player.loan || player.contractYears > 0) return null
  const signed = preContractOf(game, player.id)
  if (signed) {
    const mine = signed.toId === game.userTeamId
    return (
      <div className="grid gap-1 rounded-2xl bg-panel2 p-3 text-sm">
        <PreTag mine={mine} />
        <span>
          {mine
            ? `Kommt zur neuen Saison ablösefrei: ${formatMoney(signed.salary)} pro Saison, ${signed.years} ${seasons(signed.years)}.`
            : `Hat bei ${teamById(game, signed.toId).name} unterschrieben und wechselt im Sommer.`}
        </span>
        <Feedback fb={fb} />
      </div>
    )
  }
  const reason = preContractEligibility(game, player)
  if (reason) return null
  if (!preContractPhase(game)) {
    return (
      <p className="rounded-2xl bg-panel2 p-3 text-sm text-mut">
        Sein Vertrag läuft zum Saisonende aus. Ab der Winterpause (nach dem {winterBreak(game)}. Spieltag) kann er bei dir einen Vorabvertrag unterschreiben und
        im Sommer ablösefrei kommen.
      </p>
    )
  }
  const options = signingYears(player)
  const years = options.includes(chosen) ? chosen : signingWish(player)
  const ask = preContractAsk(game, player, years)
  const amount = roundSalary((ask * OFFER_STEPS[step]) / 100)
  const fee = preContractFee(player)
  const talk = contractTalk(game, player.id)
  const blocker = preContractBlocker(game, player, years, amount)
  const counter = talk?.counter
  if (!open) {
    return (
      <div className="grid gap-2 rounded-2xl bg-panel2 p-3">
        <p className="text-sm">
          <b>Vertrag endet zum Saisonende.</b> Mit einem Vorabvertrag kommt er im Sommer ablösefrei – nur das Handgeld ({formatMoney(fee)}) ist gleich fällig.
        </p>
        <Button variant="ghost" className="border border-line" onClick={() => setOpen(true)} disabled={!!talk?.closed && !counter}>
          Vorabvertrag verhandeln
        </Button>
        {talk?.closed && !counter && <p className="text-xs text-loss">{blocker}</p>}
        <Feedback fb={fb} />
      </div>
    )
  }
  return (
    <div className="grid gap-3 rounded-2xl bg-panel2 p-3">
      <div className="text-sm">
        <b>Vorabvertrag ab der neuen Saison</b> · Handgeld {formatMoney(fee)} jetzt, Gehalt erst ab Sommer.
      </div>
      <div className="grid gap-1">
        <span className="text-xs text-mut">
          Vertragslaufzeit · Wunsch des Spielers: {signingWish(player)} {seasons(signingWish(player))}
        </span>
        <div className="grid grid-cols-5 gap-1" role="group" aria-label="Laufzeit Vorabvertrag">
          {options.map((n) => (
            <button
              key={n}
              aria-pressed={years === n}
              onClick={() => setYears(n)}
              className={`min-h-11 rounded-xl px-1 text-sm font-semibold leading-tight ${years === n ? 'bg-club text-club-ink' : 'bg-panel text-mut hover:text-ink'}`}
            >
              {n}
              <span className="block text-[11px] font-normal">{seasons(n)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-1">
        <span className="text-xs text-mut">
          Forderung des Beraters: {formatMoney(ask)}/Saison · dein Angebot ({String(OFFER_STEPS[step]).replace('.', ',')} %):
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
      <Button disabled={!!blocker} onClick={() => setFb(offer(player.id, amount, years))}>
        Vorabvertrag anbieten
      </Button>
      {counter && (
        <Button variant="ghost" className="bg-panel" onClick={() => setFb(takeCounter(player.id))}>
          Forderung annehmen: {formatMoney(counter.salary)} · {counter.years} {seasons(counter.years)}
        </Button>
      )}
      {blocker && <p className="text-xs text-loss">{blocker}</p>}
      {!blocker && <EtatNote text={frameWarning(game, { pay: fee, salaryNext: amount })} />}
      {talk && !talk.closed && (
        <p className="text-xs text-mut">
          Gescheiterte Angebote: {talk.attempts} von {MAX_CONTRACT_OFFERS} – danach bricht er die Gespräche ab.
        </p>
      )}
      <Feedback fb={fb} />
    </div>
  )
}

/** Kennzeichen für Vorabverträge (Text, nicht nur Farbe) */
function PreTag({ mine }: { mine: boolean }) {
  return (
    <span className={`w-fit rounded px-1.5 py-0.5 text-[11px] font-semibold ${mine ? 'bg-win/15 text-win' : 'bg-loss/15 text-loss'}`}>
      {mine ? '✓ Vorabvertrag bei dir' : '→ Vorabvertrag woanders'}
    </span>
  )
}

/** Eigener Spieler: Interesse eines KI-Vereins oder bereits unterschriebener Vorabvertrag */
function PreContractNote({ game, player }: { game: GameState; player: Player }) {
  const signed = preContractOf(game, player.id)
  if (signed && signed.fromId === game.userTeamId) {
    return (
      <div className="grid gap-1 rounded-xl border border-loss/40 p-3 text-sm">
        <PreTag mine={false} />
        <span>
          {playerName(player)} hat bei <b>{teamById(game, signed.toId).name}</b> einen Vorabvertrag unterschrieben ({formatMoney(signed.salary)} pro Saison). Er
          spielt die Saison bei dir zu Ende und geht im Sommer ablösefrei.
        </span>
      </div>
    )
  }
  const interest = preInterestOf(game, player.id)
  if (!interest) return null
  return (
    <div className="grid gap-1 rounded-xl border border-draw/50 p-3 text-sm">
      <span className="w-fit rounded bg-draw/15 px-1.5 py-0.5 text-[11px] font-semibold text-draw">! Abwerbeversuch</span>
      <span>
        <b>{teamById(game, interest.teamId).name}</b> bietet ihm einen Vorabvertrag über {formatMoney(interest.salary)} pro Saison. Verlängere{' '}
        <b>{deadlineText(interest.deadline, userLeague(game).matchdays.length)}</b> – mindestens zu diesem Gehalt –, sonst unterschreibt er dort
        und geht im Sommer ablösefrei.
      </span>
    </div>
  )
}

/** Ausstiegsklausel eines KI-Spielers ziehen: fester Preis, der Verein kann nicht ablehnen */
function ClauseActions({
  game,
  player,
  onResult,
  years,
  onYears,
  inline = false,
}: {
  game: GameState
  player: Player
  onResult: (fb: TransferFeedback) => void
  years: number
  /** eigene Laufzeit-Auswahl (wenn die Klausel allein steht) */
  onYears?: (n: number) => void
  inline?: boolean
}) {
  const pay = useGame((s) => s.payClause)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  if (player.releaseClause === undefined || !player.teamId || player.teamId === game.userTeamId) return null
  const blocker = clauseBlocker(game, player, years)
  const window = transferWindow(game)
  return (
    <div className={`grid gap-2 ${inline ? 'border-b border-line pb-2' : 'rounded-2xl bg-panel2 p-3'}`}>
      <div className="text-sm">
        <b>Ausstiegsklausel {formatMoney(player.releaseClause)}</b> – dafür muss der Verein ihn ziehen lassen.
      </div>
      {onYears && <LengthPicker player={player} years={years} onChange={onYears} />}
      {blocker && window.open && <p className="text-sm text-loss">{blocker}</p>}
      {!blocker && <EtatNote text={frameWarning(game, signing(player.releaseClause, newSalary(player, years)))} />}
      <Button
        variant="ghost"
        className="border border-line"
        disabled={!!blocker}
        onClick={() => {
          const r = pay(player.id, years)
          if (r.outcome === 'angenommen') onResult(r)
          else setFb(r)
        }}
      >
        Klausel ziehen: {formatMoney(player.releaseClause)}
      </Button>
      <Feedback fb={fb} />
    </div>
  )
}

/** Ausstiegsklausel eines eigenen Spielers mit dem Risiko je Fenster */
function OwnClauseNote({ player }: { player: Player }) {
  if (player.releaseClause === undefined) return null
  const risk = clauseRisk(player)
  const level = risk >= 0.4 ? 'hoch' : risk >= 0.15 ? 'mittel' : 'gering'
  return (
    <p className="text-sm">
      <b>Ausstiegsklausel {formatMoney(player.releaseClause)}</b>
      <span className="text-mut">
        {' '}
        – ein Verein kann ihn dafür in jedem Transferfenster holen. Risiko: {level} ({Math.round(risk * 100)} % je Fenster).
      </span>
    </p>
  )
}

/** Hinweis bei Spielern, die gerade verliehen sind */
function LoanNote({ game, player }: { game: GameState; player: Player }) {
  const loan = player.loan
  if (!loan) return null
  const owner = game.teams.find((t) => t.id === loan.fromId)
  const borrower = player.teamId ? game.teams.find((t) => t.id === player.teamId) : undefined
  return (
    <p className="rounded-2xl bg-panel2 p-3 text-sm">
      Leihspieler: gehört <b>{owner?.name ?? 'einem anderen Verein'}</b>
      {borrower && (
        <>
          , spielt bis Saisonende bei <b>{borrower.name}</b>
        </>
      )}
      .
    </p>
  )
}

/** Ausleihen bis zum Saisonende, wahlweise mit Kaufoption */
function LoanInActions({ game, player, onResult }: { game: GameState; player: Player; onResult: (fb: TransferFeedback) => void }) {
  const loanIn = useGame((s) => s.loanIn)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const run = (withOption: boolean) => {
    const r = loanIn(player.id, withOption)
    if (r.outcome === 'angenommen') onResult(r)
    else setFb(r)
  }
  if (!player.teamId || player.teamId === game.userTeamId || player.loan) return null
  const terms = loanInTerms(game, player)
  const blocker = loanInBlocker(game, player)
  const blockerOption = loanInBlocker(game, player, true)
  const window = transferWindow(game)
  return (
    <div className="grid gap-2 border-t border-line pt-2">
      <div className="text-sm">
        <b>Leihe bis Saisonende</b> · Leihgebühr <b>{formatMoney(terms.fee)}</b> · du zahlst sein Gehalt ({formatMoney(player.salary)}/Saison).
      </div>
      <div className="text-xs text-mut">
        Mit Kaufoption: Leihgebühr {formatMoney(terms.feeWithOption)}, danach fest verpflichten für {formatMoney(terms.option)}.
      </div>
      {blocker && window.open && <p className="text-sm text-loss">{blocker}</p>}
      {!blocker && <EtatNote text={frameWarning(game, { pay: terms.fee, salaryNow: player.salary })} />}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="ghost" className="border border-line" disabled={!!blocker} onClick={() => run(false)}>
          Ausleihen
        </Button>
        <Button variant="ghost" className="border border-line" disabled={!!blockerOption} onClick={() => run(true)}>
          Mit Kaufoption
        </Button>
      </div>
      <Feedback fb={fb} />
    </div>
  )
}

/** Ausgeliehener Spieler im eigenen Kader: Kaufoption ziehen */
function LoanedInActions({ game, player }: { game: GameState; player: Player }) {
  const exercise = useGame((s) => s.exerciseOption)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const loan = player.loan
  if (!loan) return <Feedback fb={fb} />
  const owner = game.teams.find((t) => t.id === loan.fromId)
  const blocker = optionBlocker(game, player)
  return (
    <div className="grid gap-2 rounded-2xl bg-panel2 p-3">
      <p className="text-sm">
        Ausgeliehen von <b>{owner?.name ?? 'einem anderen Verein'}</b> bis zum Saisonende · Leihgebühr {formatMoney(loan.fee)}. Danach kehrt er zurück.
      </p>
      {loan.option !== undefined ? (
        <>
          <Button disabled={!!blocker} onClick={() => setFb(exercise(player.id))}>
            Kaufoption ziehen: {formatMoney(loan.option)}
          </Button>
          {blocker && <p className="text-xs text-loss">{blocker}</p>}
        </>
      ) : (
        <p className="text-xs text-mut">Ohne Kaufoption – Verlängern und Verkaufen geht nur beim Stammverein.</p>
      )}
      <Feedback fb={fb} />
    </div>
  )
}

/** Eigenen Spieler bis zum Saisonende verleihen */
function LendActions({ game, player, onResult }: { game: GameState; player: Player; onResult: (fb: TransferFeedback) => void }) {
  const lend = useGame((s) => s.lend)
  const [open, setOpen] = useState(false)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const blocker = lendBlocker(game, player)
  const window = transferWindow(game)
  if (!open) {
    return (
      <div className="grid gap-1">
        <Button variant="ghost" className="border border-line" disabled={!!blocker} onClick={() => setOpen(true)}>
          Verleihen …
        </Button>
        {blocker && window.open && <p className="text-xs text-loss">{blocker}</p>}
        <Feedback fb={fb} />
      </div>
    )
  }
  const targets = lendTargets(game, player)
  return (
    <div className="grid gap-2 rounded-xl border border-line p-3">
      <div className="text-sm">
        <b>Leihe bis Saisonende.</b> Der Verein zahlt Gehalt und Leihgebühr. Wer spielt, entwickelt sich besser.
      </div>
      {targets.length === 0 && <p className="text-sm text-mut">Kein Verein möchte ihn derzeit ausleihen.</p>}
      <ul className="grid gap-2">
        {targets.map((t) => {
          const team = teamById(game, t.teamId)
          const league = leagueById(game, team.leagueId)
          return (
            <li key={t.teamId} className="flex items-center justify-between gap-2 rounded-xl bg-panel p-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{team.name}</div>
                <div className="text-xs text-mut">
                  {league?.short ?? league?.name} · {t.role} · {t.fee > 0 ? `${formatMoney(t.fee)} Gebühr` : 'ohne Gebühr'}
                </div>
              </div>
              <Button
                className="shrink-0"
                onClick={() => {
                  const r = lend(player.id, t.teamId)
                  if (r.outcome === 'angenommen') onResult(r)
                  else setFb(r)
                }}
              >
                Verleihen
              </Button>
            </li>
          )
        })}
      </ul>
      <Button variant="ghost" className="border border-line" onClick={() => setOpen(false)}>
        Abbrechen
      </Button>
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
  if (player.loan?.fromId === game.userTeamId && player.teamId !== game.userTeamId) {
    return (
      <div className="grid gap-2">
        <Feedback fb={fb} />
        <LoanNote game={game} player={player} />
      </div>
    )
  }
  if (player.teamId !== game.userTeamId) return <Feedback fb={fb} />
  if (player.loan) return <LoanedInActions game={game} player={player} />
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
      <OwnClauseNote player={player} />
      <PreContractNote game={game} player={player} />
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
      {!offer && <LendActions game={game} player={player} onResult={setFb} />}
    </div>
  )
}

/** Angebotsstufen in Prozent der Beraterforderung */
const OFFER_STEPS = [80, 82.5, 85, 87.5, 90, 92.5, 95, 97.5, 100]

/** Vertragsverhandlung (ab zwei Saisons Restlaufzeit, Verträge laufen höchstens fünf Saisons) */
export function ContractActions({ game, player }: { game: GameState; player: Player }) {
  const offer = useGame((s) => s.offerContract)
  const takeCounter = useGame((s) => s.takeContractCounter)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const [open, setOpen] = useState(false)
  const allowed = extensionYears(player)
  const [years, setYears] = useState(() => preferredYears(player) || 1)
  const [step, setStep] = useState(OFFER_STEPS.length - 3)
  const [clause, setClause] = useState(0)
  if (player.teamId !== game.userTeamId) return null
  if (player.contractYears > EXTEND_FROM) return <Feedback fb={fb} />
  const gone = preContractOf(game, player.id)
  if (gone) return <p className="text-sm text-loss">→ Wechselt im Sommer per Vorabvertrag zu {teamById(game, gone.toId).name}.</p>
  if (allowed.length === 0) {
    return <p className="text-sm text-mut">{player.age} Jahre – der Spieler beendet nach Vertragsende seine Karriere.</p>
  }
  const y = allowed.includes(years) ? years : allowed[allowed.length - 1]
  const ask = contractAsk(game, player, y, clause)
  const amount = roundSalary((ask * OFFER_STEPS[step]) / 100)
  const talk = contractTalk(game, player.id)
  const blocker = extensionBlocker(game, player, y, amount)
  const counter = talk?.counter
  const wish = preferredYears(player)
  const status =
    player.contractYears === 0
      ? 'Vertrag endet zum Saisonende.'
      : `Vertrag läuft noch ${player.contractYears === 1 ? 'eine Saison' : `${player.contractYears} Saisons`}.`
  // Nach dem letzten Spieltag wird gegen Kader und Rahmen der neuen Saison gerechnet
  const next = nextEtat(game, player.id)
  const nextHint = next && (
    <p className="text-xs text-mut">
      Gerechnet wird schon mit der neuen Saison: Gehaltsrahmen voraussichtlich <b className="whitespace-nowrap">{formatMoney(next.wageFrame)}</b>, frei für ihn{' '}
      <b className="whitespace-nowrap">{formatMoney(Math.max(0, next.wageFrame - next.payroll))}</b>; der Finanzplan trägt bis{' '}
      <b className="whitespace-nowrap">{formatMoney(Math.max(0, financePlan(game).end + (player.contractYears > 0 ? player.salary : 0)))}</b>.
    </p>
  )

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
        {nextHint}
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
      {nextHint}
      <div className="grid gap-1">
        <span className="text-xs text-mut">
          Verlängerung um · danach noch {player.contractYears + y} {seasons(player.contractYears + y)} (höchstens {MAX_CONTRACT_YEARS})
        </span>
        <div className="grid grid-cols-5 gap-1" role="group" aria-label="Laufzeit">
          {allowed.map((n) => (
            <button
              key={n}
              aria-pressed={y === n}
              onClick={() => setYears(n)}
              className={`min-h-11 rounded-xl px-1 text-sm font-semibold leading-tight ${y === n ? 'bg-club text-club-ink' : 'bg-panel text-mut hover:text-ink'}`}
            >
              {n}
              <span className="block text-[11px] font-normal">{seasons(n)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-1">
        <span className="text-xs text-mut">Ausstiegsklausel (weniger Gehalt, aber ein Verein kann ihn zum festen Preis holen)</span>
        <div className="grid grid-cols-4 gap-1" role="group" aria-label="Ausstiegsklausel">
          {CLAUSE_OPTIONS.map((o) => (
            <button
              key={o.factor}
              aria-pressed={clause === o.factor}
              onClick={() => setClause(o.factor)}
              className={`min-h-11 rounded-xl px-1 text-sm font-semibold leading-tight ${clause === o.factor ? 'bg-club text-club-ink' : 'bg-panel text-mut hover:text-ink'}`}
            >
              {o.factor === 0 ? 'Keine' : `${String(o.factor).replace('.', ',')}× MW`}
              {o.discount > 0 && <span className="block text-[11px] font-normal">−{Math.round(o.discount * 100)} %</span>}
            </button>
          ))}
        </div>
        {clause > 0 && (
          <span className="text-xs text-mut">
            Klausel: {formatMoney(clauseAmount(player, clause))} (Marktwert {formatMoney(player.marketValue)})
          </span>
        )}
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
      <Button disabled={!!blocker} onClick={() => setFb(offer(player.id, amount, y, clause))}>
        Angebot machen
      </Button>
      {counter && (
        <Button variant="ghost" className="bg-panel" onClick={() => setFb(takeCounter(player.id))}>
          Forderung annehmen: {formatMoney(counter.salary)} · {counter.years === 1 ? '1 Saison' : `${counter.years} Saisons`}
          {counter.clause ? ` · Klausel ${String(counter.clause).replace('.', ',')}× MW` : ''}
        </Button>
      )}
      {blocker && <p className="text-xs text-loss">{blocker}</p>}
      {!blocker && <EtatNote text={extensionWarning(game, player, amount)} />}
      {talk && !talk.closed && (
        <p className="text-xs text-mut">
          Gescheiterte Angebote: {talk.attempts} von {MAX_CONTRACT_OFFERS} – danach bricht er die Gespräche ab.
        </p>
      )}
      <Feedback fb={fb} />
    </div>
  )
}

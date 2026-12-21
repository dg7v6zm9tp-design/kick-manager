import { useState } from 'react'
import { Feedback } from '../components/TransferActions'
import { LicenseCard } from '../components/LicenseCard'
import { SeasonTrends } from '../components/TrendChart'
import { Button, Card, Stat, Title } from '../components/ui'
import { MAX_SHIFT_UP, shiftLimits, shiftNow } from '../engine/budget'
import { gatePrice, LEDGER_LABEL, mediaKind, mediaMoney, payroll, salaryCap, seasonFinances, sponsorBase, winBonus } from '../engine/finance'
import { userLeague } from '../engine/query'
import { teamById } from '../engine/season'
import { formatMoney, formatPrice } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState } from '../types'

export function Finance() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const team = teamById(game, game.userTeamId)
  const league = userLeague(game)
  const pay = payroll(game, team.id)
  const sum = seasonFinances(game)
  const max = Math.max(1, ...sum.income.map((e) => e.amount), ...sum.expenses.map((e) => -e.amount))
  const balanceOfSeason = sum.totalIncome + sum.totalExpenses
  const cap = salaryCap(game, team)
  const usage = Math.min(100, (pay / Math.max(1, cap)) * 100)
  const recent = game.ledger.slice(-20).reverse()

  return (
    <div className="grid gap-4">
      <Card className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="Kontostand" value={formatMoney(team.balance)} />
        <Stat
          label={`Saisonbilanz ${game.season.label}`}
          value={<span className={balanceOfSeason >= 0 ? 'text-win' : 'text-loss'}>{formatMoney(balanceOfSeason)}</span>}
        />
        <div className="col-span-2 sm:col-span-1">
          <div className="text-xs text-mut">Gehälter / Gehaltsbudget</div>
          <div className="font-semibold num">
            {formatMoney(pay)} von {formatMoney(cap)}
          </div>
          <div className="mt-1 h-2 rounded-full bg-line">
            <div className={`h-full rounded-full ${usage > 95 ? 'bg-loss' : 'bg-club'}`} style={{ width: `${usage}%` }} />
          </div>
          {game.budgetShift !== 0 && (
            <div className="mt-1 text-xs text-mut num">
              davon {game.budgetShift > 0 ? '+' : '−'}
              {formatMoney(Math.abs(game.budgetShift))} umgeschichtet (bis Saisonende)
            </div>
          )}
        </div>
      </Card>

      <LicenseCard game={game} />

      <Card className="grid gap-3">
        <Title>Kontoverlauf {game.season.label}</Title>
        <SeasonTrends game={game} kinds={['konto']} />
      </Card>

      <BudgetShift game={game} />

      <Card className="grid gap-3">
        <Title>Einnahmen und Ausgaben</Title>
        {sum.income.length + sum.expenses.length === 0 && <p className="text-mut">Noch keine Buchungen in dieser Saison.</p>}
        {[...sum.income, ...sum.expenses].map((e) => (
          <div key={e.kind}>
            <div className="flex justify-between text-sm">
              <span>{LEDGER_LABEL[e.kind]}</span>
              <span className={`font-semibold num ${e.amount >= 0 ? 'text-win' : 'text-loss'}`}>{formatMoney(e.amount)}</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-line">
              <div className={`h-full rounded-full ${e.amount >= 0 ? 'bg-win' : 'bg-loss'}`} style={{ width: `${(Math.abs(e.amount) / max) * 100}%` }} />
            </div>
          </div>
        ))}
        <p className="text-xs text-mut">
          Eintritt {formatPrice(gatePrice(game, team.id, league.level))} ({team.stadium.name}, {team.stadium.capacity.toLocaleString('de-DE')} Plätze),{' '}
          {mediaKind(league.level) === 'tv' ? 'Fernsehgeld' : 'Sponsoring'} {formatMoney(mediaMoney(team, league.level, league.matchdays.length) - (game.sponsor ? sponsorBase(team, league.level, league.matchdays.length) : 0))} pro Spieltag
          {game.sponsor
            ? `, Hauptsponsor ${game.sponsor.name} ${formatMoney(game.sponsor.perMatch)} pro Spieltag und ${formatMoney(game.sponsor.winBonus)} je Sieg.`
            : `, Siegprämie ${formatMoney(winBonus(team))}.`}
        </p>
        <Button variant="ghost" onClick={() => go('verein')}>
          Stadion, Eintritt und Sponsor
        </Button>
      </Card>

      <Card>
        <Title>Letzte Buchungen</Title>
        <ul className="mt-2 grid gap-1 text-sm">
          {recent.map((e, i) => (
            <li key={i} className="flex justify-between gap-3 border-t border-line py-1.5 first:border-0">
              <span className="min-w-0 truncate">
                <span className="text-mut num">ST {e.matchday} · </span>
                {e.text}
              </span>
              <span className={`shrink-0 font-semibold num ${e.amount >= 0 ? 'text-win' : 'text-loss'}`}>{formatMoney(e.amount)}</span>
            </li>
          ))}
          {recent.length === 0 && <li className="text-mut">Noch keine Buchungen.</li>}
        </ul>
      </Card>
      <Button variant="ghost" onClick={() => go('markt')}>
        Zum Transfermarkt
      </Button>
    </div>
  )
}

/** Runde Schrittweite (1, 2 oder 5 mal Zehnerpotenz) für den Regler */
function niceStep(x: number): number {
  if (x <= 1) return 1
  const p = 10 ** Math.floor(Math.log10(x))
  return [1, 2, 5, 10].map((f) => f * p).find((v) => v >= x) ?? 10 * p
}

/** Geld zwischen Kontostand und Gehaltsbudget umschichten */
function BudgetShift({ game }: { game: GameState }) {
  const shift = useGame((s) => s.shiftSalaryBudget)
  const [dir, setDir] = useState<'up' | 'down'>('up')
  const [amount, setAmount] = useState(0)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const team = teamById(game, game.userTeamId)
  const limits = shiftLimits(game)
  const max = dir === 'up' ? limits.up : limits.down
  const step = niceStep(Math.max(team.salaryBudget, 1) / 100)
  const top = Math.floor(max / step) * step
  const value = Math.min(amount, top)
  const now = shiftNow(limits, value)
  const cap = salaryCap(game, team)

  const choose = (d: 'up' | 'down') => {
    setDir(d)
    setAmount(0)
  }
  const submit = () => {
    const res = shift(dir === 'up' ? value : -value)
    setFb(res)
    if (res.outcome === 'angenommen') setAmount(0)
  }

  return (
    <Card className="grid gap-3">
      <div>
        <Title>Gehaltsbudget umschichten</Title>
        <p className="mt-1 text-sm text-mut">
          {dir === 'up'
            ? 'Die zusätzlichen Gehälter bis Saisonende gehen jetzt vom Konto ab. Was du davon nicht nutzt, fließt Spieltag für Spieltag zurück.'
            : 'Ungenutztes Budget bis Saisonende kommt sofort als Vorschuss aufs Konto und wird an den restlichen Spieltagen verrechnet.'}{' '}
          Zur neuen Saison verfällt die Umschichtung.
        </p>
      </div>
      {limits.blocked ? (
        <p className="text-sm text-mut">{limits.blocked}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['up', 'Konto → Budget', `bis ${formatMoney(Math.floor(limits.up / step) * step)}`],
                ['down', 'Budget → Konto', `bis ${formatMoney(Math.floor(limits.down / step) * step)}`],
              ] as const
            ).map(([id, label, sub]) => (
              <button
                key={id}
                aria-pressed={dir === id}
                onClick={() => choose(id)}
                className={`min-h-14 rounded-xl px-3 py-2 text-left ${dir === id ? 'bg-club text-club-ink' : 'bg-panel2 hover:bg-line'}`}
              >
                <div className="text-sm font-semibold">{label}</div>
                <div className={`text-xs num ${dir === id ? '' : 'text-mut'}`}>{sub}</div>
              </button>
            ))}
          </div>
          {top <= 0 ? (
            <p className="text-sm text-mut">
              {dir === 'up'
                ? `Gerade nicht möglich: Es fehlt das Geld, oder der Vorstand erlaubt nicht mehr als ${Math.round(MAX_SHIFT_UP * 100)} % zusätzliches Budget.`
                : 'Gerade nicht möglich: Das Gehaltsbudget ist mit den laufenden Gehältern ausgeschöpft.'}
            </p>
          ) : (
            <>
              <label className="grid gap-1">
                <span className="flex justify-between text-sm">
                  <span>Betrag pro Saison</span>
                  <b className="num">{formatMoney(value)}</b>
                </span>
                <input
                  type="range"
                  min={0}
                  max={top}
                  step={step}
                  value={value}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  className="w-full accent-[var(--club)]"
                  aria-label="Betrag pro Saison"
                />
              </label>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <div className="text-xs text-mut">{dir === 'up' ? 'Jetzt vom Konto' : 'Jetzt aufs Konto'}</div>
                  <div className={`font-semibold num ${dir === 'up' ? 'text-loss' : 'text-win'}`}>
                    {now > 0 && (dir === 'up' ? '−' : '+')}
                    {formatMoney(now)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-mut">Gehaltsbudget danach</div>
                  <div className="font-semibold num">{formatMoney(cap + (dir === 'up' ? value : -value))}</div>
                </div>
              </div>
              <p className="text-xs text-mut num">
                Noch {limits.remaining} von {limits.rounds} Ligaspieltagen: {dir === 'up' ? 'je Spieltag fließen' : 'je Spieltag werden'}{' '}
                {formatMoney(Math.round(value / limits.rounds))} {dir === 'up' ? 'aus dem Gehaltstopf zurück' : 'verrechnet'}.
              </p>
              <Button disabled={value <= 0} onClick={submit}>
                {dir === 'up' ? 'Budget aufstocken' : 'Vorschuss nehmen'}
              </Button>
            </>
          )}
        </>
      )}
      <Feedback fb={fb} />
    </Card>
  )
}

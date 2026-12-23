import { useState } from 'react'
import { Feedback, SellActions } from '../components/TransferActions'
import { LicenseCard } from '../components/LicenseCard'
import { PlayerSheet } from '../components/PlayerSheet'
import { SeasonTrends } from '../components/TrendChart'
import { Button, Card, Stat, Title } from '../components/ui'
import { ETAT_SHARE, ETAT_TOLERANCE, etatOf, financePlan, frameCheck, MAX_WAGE_SHARE, MIN_WAGE_SHARE, planRoom, WAGE_SHARE_STEP, type Etat } from '../engine/etat'
import { activeSideDeals, gatePrice, LEDGER_LABEL, mediaKind, mediaMoney, seasonFinances, sideCut, sponsorBase, winBonus } from '../engine/finance'
import { userLeague } from '../engine/query'
import { teamById } from '../engine/season'
import { formatMoney, formatPrice } from '../engine/value'
import { CUP_RAISE, EURO_RAISE, GOAL_MET_RAISE, GOAL_MISSED_CUT, PROMOTION_RAISE, RELEGATION_KEEP, TITLE_RAISE } from '../engine/wages'
import { wagePlan } from '../engine/wageplan'
import { NextSeasonBox } from '../components/NextSeasonBox'
import { playerName } from '../engine/query'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState } from '../types'

export function Finance() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const team = teamById(game, game.userTeamId)
  const league = userLeague(game)
  const etat = etatOf(game)
  const sum = seasonFinances(game)
  const max = Math.max(1, ...sum.income.map((e) => e.amount), ...sum.expenses.map((e) => -e.amount))
  const balanceOfSeason = sum.totalIncome + sum.totalExpenses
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
          <FrameBar label="Gehälter / Gehaltsrahmen" used={etat.payroll} frame={etat.wageFrame} limit={etat.wageLimit} />
        </div>
      </Card>

      <LicenseCard game={game} />

      <Card className="grid gap-3">
        <Title>Kontoverlauf {game.season.label}</Title>
        <SeasonTrends game={game} kinds={['konto']} />
      </Card>

      {!game.gameOver && <EtatCard game={game} etat={etat} />}

      {!game.gameOver && <PlanCard game={game} />}

      <WagePlanCard game={game} />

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
          {mediaKind(league.level) === 'tv' ? 'Fernsehgeld' : 'Sponsoring'}{' '}
          {formatMoney(
            mediaMoney(team, league.level, league.matchdays.length) -
              (game.sponsor ? sponsorBase(team, league.level, league.matchdays.length) : 0) -
              sideCut(activeSideDeals(game), mediaMoney(team, league.level, league.matchdays.length)),
          )}{' '}
          pro Spieltag
          {game.sponsor
            ? `, Hauptsponsor ${game.sponsor.name} ${formatMoney(game.sponsor.perMatch)} pro Spieltag und ${formatMoney(game.sponsor.winBonus)} je Sieg`
            : `, Siegprämie ${formatMoney(winBonus(team))}`}
          {activeSideDeals(game).length > 0 ? `, dazu ${activeSideDeals(game).length} weitere Sponsoren.` : '.'}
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

const pct = (x: number) => `${Math.round(x * 100)}\u00a0%`

/** Gehaltsplanung: was zum Saisonende frei wird, was Verlängerungen kosten, wie der Kaderetat wächst */
function WagePlanCard({ game }: { game: GameState }) {
  const [openId, setOpenId] = useState<string | null>(null)
  if (game.gameOver) return null
  const plan = wagePlan(game)
  const open = openId ? game.players[openId] : undefined
  const shown = plan.expiring.slice(0, 8)
  const extra = plan.renewAsk - plan.renewNow
  return (
    <Card className="grid gap-3">
      <Title>Gehaltsplanung</Title>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="text-xs text-mut">Zum Saisonende frei</div>
          <div className="font-semibold num">{formatMoney(plan.freed)}</div>
          <div className="text-xs text-mut">
            {plan.expiring.length === 1 ? '1 Vertrag läuft aus' : `${plan.expiring.length} Verträge laufen aus`}
            {plan.loansBack.length > 0 && `, ${plan.loansBack.length} ${plan.loansBack.length === 1 ? 'Leihspieler geht' : 'Leihspieler gehen'} zurück`}
          </div>
        </div>
        <div>
          <div className="text-xs text-mut">Alle Auslaufenden verlängern</div>
          <div className="font-semibold num">{plan.renewAsk > 0 ? formatMoney(plan.renewAsk) : '–'}</div>
          {plan.renewAsk > 0 && (
            <div className="text-xs text-mut num">
              statt {formatMoney(plan.renewNow)}{' '}
              <span className="whitespace-nowrap">
                ({extra >= 0 ? '+' : '−'}
                {formatMoney(Math.abs(extra))})
              </span>
            </div>
          )}
        </div>
      </div>
      {plan.next && <NextSeasonBox game={game} />}
      {shown.length > 0 && (
        <ul className="grid gap-1 text-sm" aria-label="Auslaufende Verträge">
          {shown.map(({ player, ask }) => (
            <li key={player.id}>
              <button
                onClick={() => setOpenId(player.id)}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2 py-1 text-left hover:bg-panel2"
              >
                <span className="min-w-0">
                  <span className="block truncate">{playerName(player)}</span>
                  <span className="block text-xs text-mut num">
                    {player.age} J. · bisher {formatMoney(player.salary)}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-xs text-mut">{ask === null ? 'geht' : 'Forderung'}</span>
                  {ask === null ? <span className="text-mut">{player.wantsOut ? 'will weg' : 'Karriereende'}</span> : <b className="num">{formatMoney(ask)}</b>}
                </span>
              </button>
            </li>
          ))}
          {plan.expiring.length > shown.length && <li className="px-2 text-xs text-mut">und {plan.expiring.length - shown.length} weitere</li>}
        </ul>
      )}
      <div className="grid gap-1 rounded-xl bg-panel2 p-3 text-sm">
        <div className="font-semibold">So wächst der Kaderetat</div>
        <p className="text-mut">
          Sofort mit den Einnahmen: mehr Zuschauer, Fans, Fanartikel oder ein besserer Sponsor. Zur neuen Saison mit der Wirtschaftskraft (Grundlage für
          Fernsehgeld, Prämien und Kosten): Saisonziel erreicht +{pct(GOAL_MET_RAISE)}, verfehlt −{pct(GOAL_MISSED_CUT)} · Meisterschaft +{pct(TITLE_RAISE)} ·
          Pokalsieg +{pct(CUP_RAISE)} · Europapokal +{pct(EURO_RAISE.start)} bis +{pct(EURO_RAISE.sieger)} · Aufstieg mindestens +{pct(PROMOTION_RAISE)},
          Abstieg −{pct(1 - RELEGATION_KEEP)}. Gewinne bleiben auf dem Konto und vergrößern den Spielraum im Finanzplan. Spieler ab 30, die nachlassen,
          verlängern auch für bis zu 20{'\u00a0'}% weniger.
        </p>
        <div className="flex justify-between gap-3">
          <span>Wirtschaftskraft</span>
          <span className="shrink-0 whitespace-nowrap font-semibold num">{formatMoney(teamById(game, game.userTeamId).economy)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span>Überschuss bisher</span>
          <span className={`shrink-0 whitespace-nowrap font-semibold num ${plan.surplus >= 0 ? 'text-win' : 'text-loss'}`}>{formatMoney(plan.surplus)}</span>
        </div>
      </div>
      {open && <PlayerSheet player={open} onClose={() => setOpenId(null)} actions={<SellActions game={game} player={open} />} />}
    </Card>
  )
}

/** Status eines Rahmens: Symbol und Text, nie nur Farbe */
function frameStatus(used: number, frame: number, limit = frame): { icon: string; label: string; text: string; bar: string } {
  if (used <= frame) return { icon: '✓', label: 'im Rahmen', text: 'text-win', bar: 'bg-win' }
  if (used <= limit) return { icon: '!', label: 'darüber – Schonfrist nach Abstieg/Vereinswechsel', text: 'text-draw', bar: 'bg-draw' }
  if (used <= limit * (1 + ETAT_TOLERANCE)) return { icon: '!', label: 'knapp darüber – geduldet', text: 'text-draw', bar: 'bg-draw' }
  return { icon: '⚠', label: 'darüber – Vorstand unzufrieden', text: 'text-loss', bar: 'bg-loss' }
}

/** Auslastung eines Rahmens mit Balken und Status */
function FrameBar({ label, used, frame, limit }: { label: string; used: number; frame: number; limit?: number }) {
  const status = frameStatus(used, frame, limit)
  const width = frame > 0 ? Math.min(100, (used / frame) * 100) : used > 0 ? 100 : 0
  return (
    <div>
      <div className="text-xs text-mut">{label}</div>
      <div className="font-semibold num">
        {formatMoney(used)} von {formatMoney(frame)}
      </div>
      <div className="mt-1 h-2 rounded-full bg-line">
        <div className={`h-full rounded-full ${status.bar}`} style={{ width: `${width}%` }} />
      </div>
      <div className={`mt-1 text-xs font-semibold ${status.text}`}>
        {status.icon} {status.label}
      </div>
    </div>
  )
}

function Row({ label, value, strong, sign }: { label: string; value: number; strong?: boolean; sign?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'border-t border-line pt-1 font-semibold' : ''}`}>
      <dt className="min-w-0">{label}</dt>
      <dd className="shrink-0 whitespace-nowrap num">
        {sign && value > 0 ? '+' : value < 0 ? '−' : ''}
        {formatMoney(Math.abs(value))}
      </dd>
    </div>
  )
}

/** Kaderetat aus den erwarteten Einnahmen und Regler zwischen Gehältern und Ablösen */
function EtatCard({ game, etat }: { game: GameState; etat: Etat }) {
  const setShare = useGame((s) => s.setWageShare)
  const [draft, setDraft] = useState<number | null>(null)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const share = draft ?? etat.wageShare
  const preview = draft === null ? etat : etatOf(game, share)
  const league = userLeague(game)
  const income: [string, number][] = (
    [
      ['Zuschauer', etat.income.zuschauer],
      [mediaKind(league.level) === 'tv' ? 'Fernsehgeld' : 'Sponsoring', etat.income.medien],
      ['Hauptsponsor', etat.income.sponsor],
      ['Siegprämien', etat.income.siege],
      ['Fanartikel', etat.income.fanartikel],
      ['Platzierungsprämie (Saisonziel)', etat.income.platzierung],
    ] as [string, number][]
  ).filter(([, v]) => v > 0)
  const check = frameCheck(game, etat)
  const changed = draft !== null && draft !== etat.wageShare
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Kaderetat {game.season.label}</Title>
        <p className="mt-1 text-sm text-mut">
          Der Vorstand gibt {pct(ETAT_SHARE)} der erwarteten Einnahmen nach den laufenden Kosten für den Kader frei. Mehr Zuschauer, Fans oder ein
          besserer Sponsor heben den Etat sofort.
        </p>
      </div>
      <dl className="grid gap-1 text-sm">
        {income.map(([label, value]) => (
          <Row key={label} label={label} value={value} />
        ))}
        <Row label="Erwartete Einnahmen" value={etat.income.total} strong />
        {etat.costs > 0 && <Row label="Laufende Kosten (Stab, Anlagen, Akademie, Scouting)" value={-etat.costs} />}
        <Row label="Kaderetat" value={etat.etat} strong />
      </dl>
      <label className="grid gap-1">
        <span className="flex flex-wrap justify-between gap-x-3 text-sm">
          <span>Aufteilung</span>
          <b className="num">
            {pct(share)} Gehälter · {pct(1 - share)} Ablösen
          </b>
        </span>
        <input
          type="range"
          min={MIN_WAGE_SHARE}
          max={MAX_WAGE_SHARE}
          step={WAGE_SHARE_STEP}
          value={share}
          onChange={(e) => {
            setDraft(Number(e.target.value))
            setFb(null)
          }}
          className="w-full accent-[var(--club)]"
          aria-label="Anteil des Kaderetats für Gehälter"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <FrameBar label="Gehaltsrahmen (pro Saison)" used={preview.payroll} frame={preview.wageFrame} limit={preview.wageLimit} />
        <FrameBar label="Transferrahmen (diese Saison, Verkäufe abgezogen)" used={Math.max(0, preview.transferSpent)} frame={preview.transferFrame} />
      </div>
      {etat.grace > etat.wageFrame && (
        <p className="text-xs text-mut">
          Schonfrist: In dieser Saison akzeptiert der Vorstand die übernommenen Verträge bis {formatMoney(etat.grace)}. Zusätzliche Gehälter darüber
          hinaus sieht er nicht gern.
        </p>
      )}
      {preview.transferSpent < 0 && <p className="text-xs text-mut">Deine Verkäufe übersteigen die Ablösen um {formatMoney(-preview.transferSpent)} – das erweitert den Transferrahmen.</p>}
      {changed && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="ghost" className="bg-panel2" onClick={() => setDraft(null)}>
            Zurücksetzen
          </Button>
          <Button
            onClick={() => {
              setFb(setShare(share))
              setDraft(null)
            }}
          >
            Übernehmen
          </Button>
        </div>
      )}
      <p className="text-xs text-mut">
        Bis {pct(ETAT_TOLERANCE)} über einem Rahmen duldet der Vorstand. Darüber sinkt sein Vertrauen nach jedem Ligaspieltag – gesperrt wird nichts. Hart
        begrenzt ist nur der Finanzplan.
      </p>
      {check.penalty > 0 && (
        <p className="text-sm font-semibold text-loss">
          ⚠ Der Vorstand verliert derzeit {check.penalty} {check.penalty === 1 ? 'Punkt' : 'Punkte'} Vertrauen je Spieltag.
        </p>
      )}
      <Feedback fb={fb} />
    </Card>
  )
}

/** Finanzplan bis zum Ende der nächsten Saison: die harte Grenze für neue Verträge */
function PlanCard({ game }: { game: GameState }) {
  const plan = financePlan(game)
  const room = planRoom(game)
  const ok = plan.end >= 0
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Finanzplan</Title>
        <p className="mt-1 text-sm text-mut">
          Neue Verträge, Verlängerungen und Ablösen gehen nur, solange das Konto bis zum Ende der nächsten Saison im Plus bleibt. Pokal-, Europapokal- und
          Transfergeld sind nicht eingerechnet.
        </p>
      </div>
      <dl className="grid gap-1 text-sm">
        <Row label={game.debt ? 'Kontostand minus Verbindlichkeiten' : 'Kontostand'} value={plan.cash} />
        {plan.remaining > 0 ? (
          <>
            <Row label={`Einnahmen bis Saisonende (${plan.remaining} Spieltage)`} value={plan.restIncome} sign />
            <Row label="Gehälter bis Saisonende" value={-plan.restWages} sign />
            {plan.restCosts > 0 && <Row label="Trainerstab bis Saisonende" value={-plan.restCosts} sign />}
          </>
        ) : (
          plan.restIncome > 0 && <Row label="Platzierungsprämie (zum Saisonstart)" value={plan.restIncome} sign />
        )}
        <Row label="Ende dieser Saison" value={plan.seasonEnd} strong />
        <Row label="Einnahmen nächste Saison" value={plan.nextIncome} sign />
        <Row label="Gehälter laufender Verträge" value={-plan.nextWages} sign />
        {plan.nextCosts > 0 && <Row label="Laufende Kosten" value={-plan.nextCosts} sign />}
        <Row label="Ende nächster Saison" value={plan.end} strong />
      </dl>
      <p className={`text-sm font-semibold ${ok ? 'text-win' : 'text-loss'}`}>
        {ok ? `✓ Spielraum für neue Gehälter: ${formatMoney(room)} pro Saison (ohne Ablöse)` : '⚠ Im Minus – neue Verträge und Ablösen sind gesperrt, bis Gehälter sinken oder Geld kommt.'}
      </p>
    </Card>
  )
}

import { Button, Card, Stat, Title } from '../components/ui'
import { gatePrice, LEDGER_LABEL, mediaKind, mediaMoney, payroll, seasonFinances, sponsorBase, winBonus } from '../engine/finance'
import { userLeague } from '../engine/query'
import { teamById } from '../engine/season'
import { formatMoney, formatPrice } from '../engine/value'
import { useGame } from '../store/game'

export function Finance() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const team = teamById(game, game.userTeamId)
  const league = userLeague(game)
  const pay = payroll(game, team.id)
  const sum = seasonFinances(game)
  const max = Math.max(1, ...sum.income.map((e) => e.amount), ...sum.expenses.map((e) => -e.amount))
  const balanceOfSeason = sum.totalIncome + sum.totalExpenses
  const usage = Math.min(100, (pay / Math.max(1, team.salaryBudget)) * 100)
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
            {formatMoney(pay)} von {formatMoney(team.salaryBudget)}
          </div>
          <div className="mt-1 h-2 rounded-full bg-line">
            <div className={`h-full rounded-full ${usage > 95 ? 'bg-loss' : 'bg-club'}`} style={{ width: `${usage}%` }} />
          </div>
        </div>
      </Card>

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

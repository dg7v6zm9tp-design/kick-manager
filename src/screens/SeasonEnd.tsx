import { LeagueTable } from '../components/LeagueTable'
import { PosBadge } from '../components/PlayerBits'
import { ContractActions } from '../components/TransferActions'
import { Button, Card, Stat, Title } from '../components/ui'
import { computeTable, playerName, squadOf } from '../engine/season'
import { formatMoney } from '../engine/value'
import { useGame } from '../store/game'

export function SeasonEnd() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const newSetup = useGame((s) => s.newSetup)
  const newSeason = useGame((s) => s.newSeason)
  const summary = game.history.find((h) => h.season === game.season.number)
  if (!summary) {
    return (
      <Card>
        <Title>Die Saison läuft noch</Title>
        <Button className="mt-3" onClick={() => go('uebersicht')}>
          Zur Übersicht
        </Button>
      </Card>
    )
  }
  const midSeason = game.gameOver && !game.seasonEnded
  const expiring = game.gameOver ? [] : squadOf(game, game.userTeamId).filter((p) => p.contractYears === 0).sort((a, b) => b.strength - a.strength)

  return (
    <div className="grid gap-4">
      <section className={`rounded-2xl p-5 ${summary.objectiveMet && !game.gameOver ? 'bg-grass-dark' : game.gameOver ? 'bg-loss/20' : 'bg-panel'}`}>
        <div className="text-sm font-semibold text-mut">
          Saison {summary.label} · {midSeason ? `Entlassung nach dem ${game.season.played}. Spieltag` : 'Abschluss'}
        </div>
        <div className="mt-2 flex items-end gap-4">
          <span className="font-display text-7xl font-bold leading-none num">{summary.place}.</span>
          <span className="pb-2 text-lg">{summary.place === 1 && !midSeason ? 'Meister!' : `Platz ${summary.place} von 10`}</span>
        </div>
        <p className="mt-3">
          {midSeason
            ? `Das Vertrauen des Vorstands ist aufgebraucht – du wurdest während der Saison entlassen.`
            : summary.objectiveMet
              ? `Saisonziel „${summary.objective.label}“ erreicht.`
              : game.gameOver
                ? `Saisonziel „${summary.objective.label}“ klar verfehlt – der Vorstand hat dich entlassen.`
                : `Saisonziel „${summary.objective.label}“ verfehlt. Der Vorstand gibt dir noch eine Chance.`}
        </p>
      </section>
      <Card className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Punkte" value={summary.points} />
        <Stat label="Tore" value={`${summary.goalsFor}:${summary.goalsAgainst}`} />
        <Stat label={midSeason ? 'Tabellenführer' : 'Meister'} value={<span className="text-xl">{summary.champion}</span>} />
        <Stat
          label="Torschützenkönig"
          value={<span className="text-xl">{summary.topScorer?.name ?? '–'}</span>}
          sub={summary.topScorer ? `${summary.topScorer.goals} Tore · ${summary.topScorer.team}` : undefined}
        />
      </Card>

      {game.seasonEnded && !game.gameOver && (
        <Card className="grid gap-3">
          <Title>Auslaufende Verträge</Title>
          {expiring.length === 0 ? (
            <p className="text-sm text-mut">Alle Verträge laufen weiter.</p>
          ) : (
            <>
              <p className="text-sm text-mut">Diese Spieler verlassen den Verein, wenn du nicht verlängerst. Spieler ab 34 können ihre Karriere beenden.</p>
              <ul className="grid gap-2">
                {expiring.map((p) => (
                  <li key={p.id} className="grid gap-2 rounded-xl bg-panel2 p-3">
                    <div className="flex items-center gap-2">
                      <PosBadge pos={p.position} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{playerName(p)}</span>
                        <span className="block text-xs text-mut num">
                          {p.age} J. · Stärke {p.strength} · Gehalt {formatMoney(p.salary)}
                        </span>
                      </span>
                    </div>
                    <ContractActions game={game} player={p} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      )}

      {game.seasonEnded && !game.gameOver && (
        <Button onClick={newSeason} className="min-h-12 text-lg">
          Neue Saison starten
        </Button>
      )}

      <Card className="px-2">
        <Title className="px-2">{midSeason ? 'Tabelle' : 'Abschlusstabelle'}</Title>
        <LeagueTable game={game} rows={computeTable(game)} />
      </Card>
      {game.gameOver && (
        <Button onClick={() => newSetup()} className="min-h-12 text-lg">
          Neues Spiel beginnen
        </Button>
      )}
    </div>
  )
}

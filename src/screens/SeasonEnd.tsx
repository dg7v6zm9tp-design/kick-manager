import { LeagueTable } from '../components/LeagueTable'
import { Button, Card, Stat, Title } from '../components/ui'
import { computeTable } from '../engine/season'
import { useGame } from '../store/game'

export function SeasonEnd() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const newSetup = useGame((s) => s.newSetup)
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
  return (
    <div className="grid gap-4">
      <section className={`rounded-2xl p-5 ${summary.objectiveMet ? 'bg-grass-dark' : game.gameOver ? 'bg-loss/20' : 'bg-panel'}`}>
        <div className="text-sm font-semibold text-mut">Saison {summary.label} · Abschluss</div>
        <div className="mt-2 flex items-end gap-4">
          <span className="font-display text-7xl font-bold leading-none num">{summary.place}.</span>
          <span className="pb-2 text-lg">
            {summary.place === 1 ? 'Meister!' : `Platz ${summary.place} von 10`}
          </span>
        </div>
        <p className="mt-3">
          {summary.objectiveMet
            ? `Saisonziel „${summary.objective.label}“ erreicht.`
            : game.gameOver
              ? `Saisonziel „${summary.objective.label}“ klar verfehlt – der Vorstand hat dich entlassen.`
              : `Saisonziel „${summary.objective.label}“ verfehlt. Der Vorstand gibt dir noch eine Chance.`}
        </p>
      </section>
      <Card className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Punkte" value={summary.points} />
        <Stat label="Tore" value={`${summary.goalsFor}:${summary.goalsAgainst}`} />
        <Stat label="Meister" value={<span className="text-xl">{summary.champion}</span>} />
        <Stat
          label="Torschützenkönig"
          value={<span className="text-xl">{summary.topScorer?.name ?? '–'}</span>}
          sub={summary.topScorer ? `${summary.topScorer.goals} Tore · ${summary.topScorer.team}` : undefined}
        />
      </Card>
      <Card className="px-2">
        <Title className="px-2">Abschlusstabelle</Title>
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

import { useState } from 'react'
import { Crest } from '../components/Crest'
import { LeagueTable } from '../components/LeagueTable'
import { PlayerAvatar } from '../components/Face'
import { PreviewReviewCard } from '../components/PreviewCard'
import { DevelopmentCard } from '../components/DevelopmentCard'
import { ContractActions } from '../components/TransferActions'
import { NextSeasonBox } from '../components/NextSeasonBox'
import { PreContractCard } from '../components/PreContractCard'
import { Button, Card, Stat, Title } from '../components/ui'
import { leagueById, leagueOf } from '../engine/query'
import { leagueTable, playerName, squadOf, teamById } from '../engine/season'
import { formatMoney } from '../engine/value'
import { describeCupResult } from '../engine/cup'
import { describeEuroResult } from '../engine/euro'
import { MAX_SQUAD } from '../engine/transfers'
import { leavingYouth } from '../engine/youth'
import { destinationName } from '../engine/world'
import { nextSeasonView } from '../engine/wages'
import { useGame } from '../store/game'
import type { GameState, PlayoffResult, SeasonSummary } from '../types'
import { IconTable } from '../components/Icons'
import { ACHIEVEMENTS } from '../engine/achievements'
import { reputation } from '../engine/reputation'
import { XiPitch } from './Stats'
import { secondOf, secondSquad, U23_MAX } from '../engine/second'
import { scenarioById } from '../engine/scenarios'

export function SeasonEnd() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const newSetup = useGame((s) => s.newSetup)
  const newSeason = useGame((s) => s.newSeason)
  const takeJob = useGame((s) => s.takeJob)
  // Wer hier verlängert, bleibt mit seiner Rückmeldung in der Liste stehen
  const [listed] = useState(() => new Set(Object.values(game.players).filter((p) => p.teamId === game.userTeamId && p.contractYears === 0).map((p) => p.id)))
  const summary = game.history.find((h) => h.season === game.season.number)
  if (!summary || !game.seasonEnded) {
    return (
      <Card>
        <Title>Die Saison läuft noch</Title>
        <Button className="mt-3" onClick={() => go('uebersicht')}>
          Zur Übersicht
        </Button>
      </Card>
    )
  }
  const oldTeam = teamById(game, summary.teamId)
  const league = leagueOf(game, oldTeam.id)!
  const table = leagueTable(game, league)
  const switched = game.userTeamId !== summary.teamId
  const t = game.transition
  const nextLeagueId = t?.moves[oldTeam.id]
  const nextLeague = nextLeagueId ? leagueById(game, nextLeagueId) : undefined
  // Leihspieler gehen ohnehin zu ihren Vereinen zurück
  const expiring =
    game.gameOver || switched
      ? []
      : squadOf(game, game.userTeamId)
          .filter((p) => !p.loan && (p.contractYears === 0 || listed.has(p.id)))
          .sort((a, b) => b.strength - a.strength)
  const next = nextSeasonView(game)
  const headline = summary.move === 'auf' ? 'Aufstieg!' : summary.move === 'ab' ? 'Abstieg' : summary.place === 1 ? 'Meister!' : `Platz ${summary.place} von ${table.length}`
  const good = summary.objectiveMet && !summary.dismissed

  return (
    <div className="grid gap-4">
      <section className={`rounded-2xl p-5 ${good ? 'bg-grass-dark' : summary.dismissed ? 'bg-loss/20' : 'bg-panel'}`}>
        <div className="text-sm font-semibold text-mut">
          Saison {summary.label} · {summary.league}
        </div>
        <div className="mt-2 flex items-end gap-4">
          <span className="font-display text-7xl font-bold leading-none num">{summary.place}.</span>
          <span className="pb-2 text-lg font-semibold">{headline}</span>
        </div>
        <p className="mt-3">
          {summary.dismissed
            ? summary.dismissedAt
              ? `Das Vertrauen des Vorstands war aufgebraucht – du wurdest nach dem ${summary.dismissedAt}. Spieltag entlassen. Die Saison wurde ohne dich zu Ende gespielt.`
              : `Saisonziel „${summary.objective.label}“ verfehlt – der Vorstand hat sich von dir getrennt.`
            : summary.objectiveMet
              ? `Saisonziel „${summary.objective.label}“ erreicht.`
              : `Saisonziel „${summary.objective.label}“ verfehlt. Der Vorstand gibt dir noch eine Chance.`}
          {nextLeague && !summary.dismissed && ` Nächste Saison spielt ${oldTeam.shortName} in der ${nextLeague.name}.`}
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
        {summary.cup && (
          <div className="col-span-2 rounded-xl bg-panel2 px-3 py-2 text-sm sm:col-span-4">
            <span className="text-mut">Pokal: </span>
            <span className="font-semibold">{describeCupResult(summary.cup)}</span>
          </div>
        )}
        {summary.euro && (
          <div className="col-span-2 rounded-xl bg-panel2 px-3 py-2 text-sm sm:col-span-4">
            <span className="text-mut">Europa: </span>
            <span className="font-semibold">{describeEuroResult(summary.euro)}</span>
          </div>
        )}
        <RepLine game={game} />
      </Card>

      <JobOffers game={game} switched={switched} onTake={takeJob} />

      <SeasonHonours game={game} summary={summary} />

      {!game.gameOver && !switched && <DevelopmentCard game={game} mode="saison" />}

      <PreviewReviewCard game={game} />

      {expiring.length > 0 || (!game.gameOver && !switched) ? (
        <Card className="grid gap-3">
          <Title>Auslaufende Verträge</Title>
          {expiring.length === 0 ? (
            <p className="text-sm text-mut">Alle Verträge laufen weiter.</p>
          ) : (
            <>
              <p className="text-sm text-mut">Diese Spieler verlassen den Verein, wenn du nicht verlängerst. Spieler ab 34 können ihre Karriere beenden.</p>
              {next && <NextSeasonBox game={game} />}
              <ul className="grid gap-2">
                {expiring.map((p) => (
                  <li key={p.id} className="grid gap-2 rounded-xl bg-panel2 p-3">
                    <div className="flex items-center gap-3">
                      <PlayerAvatar player={p} ring="ring-panel2" />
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
      ) : null}

      {!game.gameOver && <PreContractCard game={game} />}

      {!game.gameOver && !switched && <YouthLeaving game={game} />}

      {!game.gameOver && (
        <Button onClick={newSeason} className="min-h-12 text-lg">
          {switched ? `Mit ${teamById(game, game.userTeamId).shortName} in die neue Saison` : 'Neue Saison starten'}
        </Button>
      )}

      <Card className="px-2">
        <Title className="px-2">Abschlusstabelle {league.name}</Title>
        <LeagueTable game={game} rows={table} level={league.level} />
      </Card>

      {t && <Movements game={game} leagueId={league.id} />}
      {t && t.playoffs.length > 0 && (
        <Card>
          <Title>Relegation</Title>
          <ul className="mt-2 grid gap-2">
            {t.playoffs.map((p) => (
              <Playoff key={p.label} game={game} p={p} />
            ))}
          </ul>
        </Card>
      )}

      {game.gameOver && (
        <Button variant="ghost" onClick={() => newSetup()} className="min-h-12 text-lg">
          {game.jobOffers.length > 0 ? 'Karriere beenden und neu beginnen' : 'Neues Spiel beginnen'}
        </Button>
      )}
    </div>
  )
}

/** Elf der Saison und in dieser Saison freigeschaltete Erfolge */
function SeasonHonours({ game, summary }: { game: GameState; summary: SeasonSummary }) {
  const xi = summary.teamOfSeason ?? []
  const fresh = ACHIEVEMENTS.filter((a) => game.achievements[a.id]?.season === summary.label)
  const own = xi.filter((x) => x.teamId === summary.teamId).length
  return (
    <>
      {fresh.length > 0 && (
        <Card className="grid gap-2">
          <Title>Neue Erfolge</Title>
          <ul className="grid gap-2">
            {fresh.map((a) => (
              <li key={a.id} className="flex items-center gap-3 rounded-xl bg-club/15 p-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-club text-club-ink">
                  <IconTable className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">{a.title}</span>
                  <span className="block text-sm text-mut">{a.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {xi.length > 0 && (
        <Card className="grid gap-3">
          <div>
            <Title>Elf der Saison</Title>
            <p className="text-sm text-mut">
              {own === 0 ? 'Kein Spieler deines Vereins hat es in die beste Elf geschafft.' : own === 1 ? 'Ein Spieler deines Vereins steht in der besten Elf.' : `${own} Spieler deines Vereins stehen in der besten Elf.`}
            </p>
          </div>
          <XiPitch game={game} xi={xi} />
        </Card>
      )}
    </>
  )
}

/** U19-Spieler, die zu alt werden: jetzt hochziehen oder sie gehen */
function YouthLeaving({ game }: { game: GameState }) {
  const promote = useGame((s) => s.promote)
  const [msg, setMsg] = useState<string | null>(null)
  const leaving = leavingYouth(game)
  if (leaving.length === 0 && !msg) return null
  const full = squadOf(game, game.userTeamId).length >= MAX_SQUAD
  return (
    <Card className="grid gap-3">
      <Title>U19: Letzte Chance</Title>
      <p className="text-sm text-mut">
        Diese Spieler sind zu alt für die U19. Wer nicht in den Kader {secondOf(game) ? 'oder die U23 ' : ''}rückt, verlässt den Verein.
      </p>
      <ul className="grid gap-2">
        {leaving.map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-xl bg-panel2 p-3">
            <PlayerAvatar player={p} ring="ring-panel2" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{playerName(p)}</span>
              <span className="block text-xs text-mut num">
                {p.age} J. · Stärke {p.strength} · Potenzial {p.potential}
              </span>
            </span>
            <span className="grid gap-1">
              <Button disabled={full} onClick={() => setMsg(promote(p.id).message)}>
                Hochziehen
              </Button>
              {secondOf(game) && (
                <Button variant="ghost" disabled={secondSquad(game).length >= U23_MAX} onClick={() => setMsg(promote(p.id, true).message)}>
                  In die U23
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {full && <p className="text-sm text-loss">Der Kader ist voll ({MAX_SQUAD} Spieler).</p>}
      {msg && <p className="text-sm text-win" role="status">{msg}</p>}
    </Card>
  )
}

function JobOffers({ game, switched, onTake }: { game: GameState; switched: boolean; onTake: (id: string) => void }) {
  if (switched) {
    const team = teamById(game, game.userTeamId)
    return (
      <Card className="flex items-center gap-3">
        <Crest team={team} size={44} />
        <p>
          Vertrag unterschrieben: Ab der neuen Saison trainierst du <b>{team.name}</b>.
        </p>
      </Card>
    )
  }
  if (game.jobOffers.length === 0) {
    if (!game.gameOver) return null
    return (
      <Card>
        <Title>Karriereende</Title>
        <p className="mt-1 text-mut">Kein Verein hat sich gemeldet. Starte eine neue Karriere.</p>
      </Card>
    )
  }
  return (
    <Card className="grid gap-3">
      <Title>Jobangebote</Title>
      <p className="text-sm text-mut">
        {game.gameOver ? 'Diese Vereine möchten dich als Trainer verpflichten.' : 'Du kannst bleiben – oder zur neuen Saison wechseln.'}
      </p>
      {game.scenario?.status === 'laeuft' && !game.gameOver && (
        <p className="rounded-xl bg-panel2 px-3 py-2 text-sm" role="note">
          <span aria-hidden>⚠ </span>Ein Wechsel beendet das Szenario „{scenarioById(game.scenario.id)?.title}“ als gescheitert.
        </p>
      )}
      <ul className="grid gap-2">
        {game.jobOffers.map((o) => {
          const team = teamById(game, o.teamId)
          return (
            <li key={o.teamId} className="flex flex-wrap items-center gap-3 rounded-xl bg-panel2 p-3">
              <Crest team={team} size={40} />
              <span className="min-w-0 flex-1 text-sm">{o.text}</span>
              <Button onClick={() => onTake(o.teamId)}>Annehmen</Button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

/** Auf- und Absteiger der eigenen Liga */
function Movements({ game, leagueId }: { game: GameState; leagueId: string }) {
  const t = game.transition!
  const league = leagueById(game, leagueId)!
  const out = Object.entries(t.moves).filter(([id]) => league.teamIds.includes(id))
  const incoming = Object.entries(t.moves).filter(([, to]) => to === leagueId)
  if (out.length === 0 && incoming.length === 0) return null
  const where = (id: string, to: string) => destinationName(game, teamById(game, id), to)
  return (
    <Card className="grid gap-3 sm:grid-cols-2">
      <div>
        <Title>Verlassen die Liga</Title>
        <ul className="mt-2 grid gap-1 text-sm">
          {out.map(([id, to]) => {
            const team = teamById(game, id)
            const up = (leagueById(game, to)?.level ?? 99) < league.level
            return (
              <li key={id} className="flex items-center gap-2">
                <Crest team={team} size={22} />
                <span className="min-w-0 flex-1 truncate">{team.shortName}</span>
                <span className={up ? 'text-win' : 'text-loss'}>
                  {up ? '▲' : '▼'} {where(id, to)}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
      <div>
        <Title>Neu in der Liga</Title>
        <ul className="mt-2 grid gap-1 text-sm">
          {incoming.map(([id]) => {
            const team = teamById(game, id)
            const from = leagueOf(game, id)
            return (
              <li key={id} className="flex items-center gap-2">
                <Crest team={team} size={22} />
                <span className="min-w-0 flex-1 truncate">{team.shortName}</span>
                <span className="text-mut">aus {from?.name ?? 'einer anderen Staffel'}</span>
              </li>
            )
          })}
          {(t.newcomers[leagueId] ?? 0) > 0 && (
            <li className="text-mut">+ {t.newcomers[leagueId]} Aufsteiger aus anderen Staffeln</li>
          )}
        </ul>
      </div>
    </Card>
  )
}

function Playoff({ game, p }: { game: GameState; p: PlayoffResult }) {
  const upper = teamById(game, p.upperId)
  const lower = teamById(game, p.lowerId)
  const [first, second] = p.legs
  return (
    <li className="rounded-xl bg-panel2 p-3 text-sm">
      <div className="text-xs text-mut">{p.label}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex items-center gap-1.5">
          <Crest team={lower} size={20} /> {lower.shortName}
        </span>
        <span className="num">
          {first[0]}:{first[1]} · {second[1]}:{second[0]}
          {p.penalties ? ` · i. E. ${p.penalties[1]}:${p.penalties[0]}` : ''}
        </span>
        <span className="flex items-center gap-1.5">
          <Crest team={upper} size={20} /> {upper.shortName}
        </span>
      </div>
      <div className="mt-1 font-semibold">{teamById(game, p.winnerId).shortName} spielt in der höheren Klasse.</div>
    </li>
  )
}

/** Ruf vor und nach der Saison, mit Weg zum Trainerprofil */
function RepLine({ game }: { game: GameState }) {
  const go = useGame((s) => s.go)
  const now = reputation(game)
  const before = reputation({ ...game, history: game.history.slice(0, -1) }).value
  const diff = now.value - before
  return (
    <button
      onClick={() => go('trainer')}
      className="col-span-2 flex min-h-11 items-center justify-between gap-2 rounded-xl bg-panel2 px-3 py-2 text-left text-sm hover:bg-line sm:col-span-4"
    >
      <span>
        <span className="text-mut">Trainerruf: </span>
        <span className="font-semibold num">
          {before} → {now.value}
        </span>
        {diff !== 0 && <span className={`ml-1 text-xs num ${diff > 0 ? 'text-win' : 'text-loss'}`}>{diff > 0 ? `+${diff}` : `−${-diff}`}</span>}
        <span className="text-mut"> · {now.label}</span>
      </span>
      <span className="shrink-0 font-semibold text-club">Profil</span>
    </button>
  )
}

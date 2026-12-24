import { Fragment, useState } from 'react'
import { CoachContractCard } from '../components/CoachContractCard'
import { Crest } from '../components/Crest'
import { IconTable } from '../components/Icons'
import { Card, Stat, Title } from '../components/ui'
import { leagueById, userLeague } from '../engine/query'
import { coachRanking, coachTeam, rankingExcerpt, rankingFor, RANKING_VIEWS, type RankingView } from '../engine/coaches'
import { bonusOffers, careerStations, jobReach, LEVEL_FACTOR_BOTTOM, LEVEL_FACTOR_TOP, REP_LEVELS, reputation, type Reputation, type Station } from '../engine/reputation'
import { useGame } from '../store/game'
import type { GameState } from '../types'

const factor = (x: number) => x.toLocaleString('de-DE', { maximumFractionDigits: 2 })
const points = (p: number) => `${p >= 0 ? '+' : '−'}${Math.abs(p).toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}`

/** Trainerprofil: Ruf, Bilanz, Lebenslauf und Rangliste */
export function CoachProfile() {
  const game = useGame((s) => s.game)!
  const rep = reputation(game)
  const ranking = coachRanking(game)
  const yourRank = ranking.findIndex((c) => c.you) + 1
  const team = game.teams.find((t) => t.id === game.userTeamId)
  const level = (team && leagueById(game, team.leagueId)?.level) ?? userLeague(game).level
  const reach = jobReach(rep.value, level)
  const bonus = bonusOffers(rep.value, level)
  const next = REP_LEVELS.slice().reverse().find((l) => l.min > rep.value)

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="grid content-start gap-3 md:col-span-2">
        <div className="flex items-center gap-3">
          {team && <Crest team={team} size={48} />}
          <div className="min-w-0">
            <h1 className="truncate font-display text-3xl font-bold leading-tight">{game.managerName}</h1>
            <div className="text-sm text-mut">{game.gameOver || !team ? 'Ohne Verein' : `Trainer bei ${team.name}`}</div>
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm">
              Ruf <b className="font-display text-2xl num">{rep.value}</b> <span className="text-mut">/ 100</span>
            </span>
            <span className="font-semibold">{rep.label}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-line" role="meter" aria-valuenow={rep.value} aria-valuemin={0} aria-valuemax={100} aria-label={`Ruf: ${rep.label}`}>
            <div className="h-full rounded-full bg-club" style={{ width: `${Math.max(2, rep.value)}%` }} />
          </div>
          <p className="mt-2 text-sm text-mut">
            {next && next.min <= rep.ceiling ? `Ab ${next.min} giltst du als „${next.label}“. ` : ''}
            Titel, Aufstiege und erreichte Saisonziele steigern den Ruf, Abstiege und Entlassungen kosten ihn; ältere Saisons zählen weniger. Erfolge
            in höheren Ligen zählen viel mehr (Bundesliga ×{factor(LEVEL_FACTOR_TOP)}, unterste Klasse ×{factor(LEVEL_FACTOR_BOTTOM)}).
          </p>
        </div>
        <ul className="grid gap-1.5 rounded-xl bg-panel2 p-3 text-sm">
          <li>
            Nach einer guten Saison melden sich Vereine bis zu <b>{reach === 1 ? 'eine Klasse' : `${reach} Klassen`}</b> höher
            {bonus ? ', dazu ein zusätzliches Angebot' : ''}.
          </li>
          <li>
            {rep.uncapped > rep.ceiling ? (
              <>
                Dein Ruf stößt an die <b>Grenze von {rep.ceiling}</b> für Trainer bis Stufe {rep.peak}. Erst eine höhere Liga hebt sie an.
              </>
            ) : (
              <>
                Grenze für Trainer bis Stufe {rep.peak}: <b className="num">{rep.ceiling}</b>
                {rep.peak > 1 ? ' – in höheren Ligen liegt sie höher.' : '.'}
              </>
            )}
          </li>
          <li>
            Trainerrangliste: <b className="num">Platz {yourRank}</b> von {ranking.length.toLocaleString('de-DE')}
          </li>
        </ul>
      </Card>

      <CoachContractCard game={game} />
      <Record game={game} />
      <RepBreakdown rep={rep} />
      <Cv game={game} stations={careerStations(game)} />
      <Ranking game={game} />
    </div>
  )
}

function Record({ game }: { game: GameState }) {
  const s = game.stats
  const rate = s.matches > 0 ? Math.round((s.wins / s.matches) * 100) : 0
  const promotions = game.history.filter((h) => h.move === 'auf' && !h.dismissed).length
  return (
    <Card className="grid content-start gap-3">
      <Title>Bilanz</Title>
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Pflichtspiele" value={s.matches} />
        <Stat label="Siegquote" value={`${rate} %`} />
        <Stat label="Tore" value={`${s.goalsFor}:${s.goalsAgainst}`} />
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-panel2 p-3 text-center text-sm num">
        <div>
          <div className="text-xs text-mut">Siege</div>
          <b>{s.wins}</b>
        </div>
        <div>
          <div className="text-xs text-mut">Remis</div>
          <b>{s.draws}</b>
        </div>
        <div>
          <div className="text-xs text-mut">Niederlagen</div>
          <b>{s.losses}</b>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        <dt className="text-mut">Meisterschaften</dt>
        <dd className="text-right num">{s.meisterTitles}</dd>
        <dt className="text-mut">Pokalsiege</dt>
        <dd className="text-right num">{s.cupWins}</dd>
        <dt className="text-mut">Europapokalsiege</dt>
        <dd className="text-right num">{s.euroTitles}</dd>
        <dt className="text-mut">Aufstiege</dt>
        <dd className="text-right num">{promotions}</dd>
        <dt className="text-mut">Saisons</dt>
        <dd className="text-right num">{game.history.length + (game.seasonEnded ? 0 : 1)}</dd>
      </dl>
    </Card>
  )
}

function RepBreakdown({ rep }: { rep: Reputation }) {
  const { base, seasons } = rep
  const shown = seasons.slice(0, 6)
  return (
    <Card className="grid content-start gap-3">
      <div>
        <Title>So entsteht dein Ruf</Title>
        <p className="text-sm text-mut">
          Grundwert der Spielklasse plus jede abgeschlossene Saison; jede Saison zurück zählt 20 % weniger. Ab 70 wird der Ruf gestaucht, die Grenze
          hängt an der höchsten Klasse, die du trainiert hast.
        </p>
      </div>
      <table className="w-full table-fixed border-collapse text-sm num">
        <colgroup>
          <col />
          <col className="w-16" />
        </colgroup>
        <tbody>
          <tr>
            <td className="py-1.5">{base.text}</td>
            <td className="py-1.5 text-right font-semibold">{points(base.points)}</td>
          </tr>
          {shown.map((s) => (
            <Fragment key={s.label}>
              <tr className="border-t border-line">
                <td className="pt-2 text-xs font-semibold text-mut">Saison {s.label}</td>
                <td className="pt-2 text-right text-xs font-semibold text-mut">{points(s.total)}</td>
              </tr>
              {s.items.map((x, i) => (
                <tr key={i}>
                  <td className="truncate py-0.5 pl-3">{x.text}</td>
                  <td className={`py-0.5 text-right ${x.points < 0 ? 'text-loss' : ''}`}>{points(x.points)}</td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
      {rep.uncapped > rep.ceiling && (
        <p className="rounded-xl bg-panel2 p-2 text-sm num">
          Ohne Grenze stündest du bei {rep.uncapped}, gezählt werden {rep.ceiling}.
        </p>
      )}
      {seasons.length === 0 && <p className="text-sm text-mut">Nach der ersten Saison zählen Platz, Titel und Saisonziel mit.</p>}
      {seasons.length > shown.length && <p className="text-xs text-mut">Dazu {seasons.length - shown.length} ältere Saisons mit kleinerem Gewicht.</p>}
    </Card>
  )
}

function Cv({ game, stations }: { game: GameState; stations: Station[] }) {
  return (
    <Card className="grid content-start gap-3">
      <Title>Lebenslauf</Title>
      <ol className="grid gap-3">
        {stations.map((st, i) => {
          const team = game.teams.find((t) => t.id === st.teamId)
          return (
            <li key={`${st.teamId}-${i}`} className="flex gap-3">
              {team ? <Crest team={team} size={36} className="shrink-0" /> : <span className="size-9 shrink-0 rounded-full bg-panel2" />}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold">{st.name}</span>
                  {st.current && <span className="rounded bg-club/20 px-1.5 py-0.5 text-[11px] font-semibold text-club">aktuell</span>}
                  {st.dismissed && <span className="rounded bg-loss/15 px-1.5 py-0.5 text-[11px] font-semibold text-loss">entlassen</span>}
                </div>
                <div className="text-sm text-mut num">
                  {st.from === st.to ? st.from : `${st.from} – ${st.to}`} · {st.seasons} {st.seasons === 1 ? 'Saison' : 'Saisons'}
                </div>
                <div className="text-sm text-mut">{st.leagues.join(' → ')}</div>
                {(st.promotions > 0 || st.relegations > 0 || st.bestPlace !== null) && (
                  <div className="mt-1 flex flex-wrap gap-1 text-[11px] font-semibold">
                    {st.bestPlace !== null && <span className="rounded bg-panel2 px-1.5 py-0.5 ring-1 ring-line">bester Platz {st.bestPlace}</span>}
                    {st.promotions > 0 && <span className="rounded bg-win/15 px-1.5 py-0.5 text-win">{st.promotions === 1 ? 'Aufstieg' : `${st.promotions} Aufstiege`}</span>}
                    {st.relegations > 0 && <span className="rounded bg-loss/15 px-1.5 py-0.5 text-loss">{st.relegations === 1 ? 'Abstieg' : `${st.relegations} Abstiege`}</span>}
                  </div>
                )}
                {st.titles.length > 0 && (
                  <ul className="mt-1 grid gap-0.5 text-sm">
                    {st.titles.map((t) => (
                      <li key={t} className="flex items-center gap-1.5">
                        <IconTable className="size-3.5 shrink-0 text-draw" />
                        {t}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

function Delta({ value }: { value: number | null }) {
  if (value === null) return <span className="text-mut">neu</span>
  if (value === 0) return <span className="text-mut">±0</span>
  return value > 0 ? <span className="text-win">▲{value}</span> : <span className="text-loss">▼{-value}</span>
}

function Ranking({ game }: { game: GameState }) {
  const [view, setView] = useState<RankingView>('gesamt')
  const list = rankingFor(game, view)
  const excerpt = rankingExcerpt(list, 10, 2)
  return (
    <Card className="grid content-start gap-3">
      <div>
        <Title>Trainerrangliste</Title>
        <p className="text-sm text-mut">
          Alle Trainer der Ligen im Spiel, sortiert nach Ruf; ▲▼ zeigt die Veränderung durch die letzte Saison. Die anderen Trainer sind erfunden und
          machen eigene Karrieren.
        </p>
      </div>
      <div className="grid grid-cols-4 gap-1" role="tablist" aria-label="Ansicht der Rangliste">
        {RANKING_VIEWS.map((v) => (
          <button
            key={v.id}
            role="tab"
            aria-selected={view === v.id}
            onClick={() => setView(v.id)}
            className={`min-h-9 rounded-lg px-1 text-xs font-semibold ${view === v.id ? 'bg-club text-club-ink' : 'bg-panel2 text-mut hover:text-ink'}`}
          >
            {v.label}
          </button>
        ))}
      </div>
      <ol className="grid gap-0.5 text-sm">
        {excerpt.map(({ rank, coach }, i) => {
          const team = coachTeam(game, coach)
          const league = team ? leagueById(game, team.leagueId) : undefined
          const gap = i > 0 && rank - excerpt[i - 1].rank > 1
          const sub = [team ? team.shortName : 'ohne Verein', league?.short, coach.you ? '' : `${coach.age} J.`, coach.titles > 0 ? `${coach.titles} Titel` : '']
            .filter(Boolean)
            .join(' · ')
          return (
            <Fragment key={`${rank}-${coach.id}`}>
              {gap && (
                <li className="py-0.5 text-center text-mut" aria-hidden>
                  …
                </li>
              )}
              <li className={`grid grid-cols-[2.25rem_1.75rem_minmax(0,1fr)_3rem] items-center gap-2 rounded-lg px-2 py-1.5 ${coach.you ? 'bg-club/15 ring-1 ring-club' : ''}`}>
                <span className="text-right text-mut num">{rank}.</span>
                {team ? <Crest team={team} size={24} /> : <span className="size-6 rounded-full bg-panel2" />}
                <span className="min-w-0">
                  <span className={`block truncate ${coach.you ? 'font-bold' : 'font-semibold'}`}>
                    {coach.name}
                    {coach.you && <span className="font-normal text-mut"> (du)</span>}
                  </span>
                  <span className="block truncate text-xs text-mut">{sub}</span>
                </span>
                <span className="text-right num">
                  <span className="block font-semibold">{coach.rep}</span>
                  <span className="block text-[11px]">
                    <Delta value={coach.delta} />
                  </span>
                </span>
              </li>
            </Fragment>
          )
        })}
      </ol>
      {list.length <= 1 && <p className="text-sm text-mut">In dieser Ansicht gibt es keine anderen Trainer.</p>}
    </Card>
  )
}

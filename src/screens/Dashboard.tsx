import { useState } from 'react'
import { Crest } from '../components/Crest'
import { FaceCrest } from '../components/Face'
import { LeagueTable } from '../components/LeagueTable'
import { MatchReportSheet } from '../components/MatchGrades'
import { MatchLine } from '../components/MatchLine'
import { OddsBar, OddsInfo, useNextMatchOdds } from '../components/Odds'
import { PressCard } from '../components/PressCard'
import { PreviewCard } from '../components/PreviewCard'
import { ForecastLine } from '../components/Forecast'
import { DevelopmentCard } from '../components/DevelopmentCard'
import { IntlBreakCard } from '../components/IntlBits'
import { LicenseAlert } from '../components/LicenseCard'
import { YouthTickerCard } from '../components/YouthCups'
import { summerDevelopment } from '../engine/development'
import { Button, Card, FormGuide, Stat, Title } from '../components/ui'
import { FINAL_VENUE, leagueNameOf, nextCupTie, nextFixture } from '../engine/cup'
import { EURO_DATES, nextEuroMatch } from '../engine/euro'
import { COUNTRY_NAMES } from '../data/europe'
import { fanLevel, fansOf } from '../engine/fans'
import { fitnessOf, tiredStarters } from '../engine/fitness'
import { playerName } from '../engine/query'
import { computeTable, expectedStyle, outcomeFor, playedMatchesOf, squadOf, teamById, userLeague } from '../engine/season'
import { potmLine } from '../engine/stats'
import { TRAINING } from '../engine/training'
import { formatMoney } from '../engine/value'
import { openTrial } from '../engine/youth'
import { useGame } from '../store/game'
import { DerbyHeat } from '../components/RivalsCard'
import { derbyOf, derbyRecord, recordText } from '../engine/rivals'
import { ScenarioCard } from '../components/ScenarioCard'

export function Dashboard() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const setLigaTab = useGame((s) => s.setLigaTab)
  const playNextInstant = useGame((s) => s.playNextInstant)
  const startLive = useGame((s) => s.startLive)
  const live = useGame((s) => s.live)
  const team = teamById(game, game.userTeamId)
  const league = userLeague(game)
  const table = computeTable(game)
  const place = table.findIndex((r) => r.teamId === team.id) + 1
  const row = table[place - 1]
  const next = nextFixture(game)
  const cupTie = nextCupTie(game)
  const euroMatch = nextEuroMatch(game)
  const last = playedMatchesOf(game, team.id).slice(-5).reverse()
  const guide = last.map((m) => outcomeFor(m, team.id)!).reverse()
  const potm = game.potm.at(-1)
  const [reportId, setReportId] = useState<string | null>(null)
  const report = last.find((m) => m.id === reportId)
  const tired = game.gameOver ? [] : tiredStarters(game)
  const leaving = game.gameOver ? [] : squadOf(game, team.id).filter((p) => p.wantsOut)
  const trial = openTrial(game)
  const fans = fansOf(game)

  // Tabellenausschnitt um den eigenen Platz
  const start = Math.max(0, Math.min(place - 3, table.length - 5))
  const slice = table.slice(start, start + 5)

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="grid content-start gap-4">
        {game.gameOver ? (
          <Card className="bg-loss/15">
            <Title>Ohne Verein</Title>
            <p className="mt-1 text-mut">
              {game.jobOffers.length > 0 ? `Du hast ${game.jobOffers.length === 1 ? 'ein Jobangebot' : `${game.jobOffers.length} Jobangebote`}.` : 'Der Vorstand hat sich von dir getrennt.'}
            </p>
            <Button className="mt-3" onClick={() => go('saisonende')}>
              Zur Bilanz
            </Button>
          </Card>
        ) : next ? (
          <>
            <NextMatch />
            {!game.sponsor && game.sponsorOffers.length > 0 && (
              <Card className="grid gap-2">
                <Title>Hauptsponsor gesucht</Title>
                <p className="text-sm text-mut">
                  {game.sponsorOffers.length} Unternehmen bieten einen Vertrag an: Festbetrag, Siegprämie oder Zielprämie. Wähle bis zum ersten Spieltag.
                </p>
                <Button onClick={() => go('verein')}>Angebote ansehen</Button>
              </Card>
            )}
            <PressCard />
            {trial && (
              <Card className="grid gap-2">
                <Title>Sichtungstag</Title>
                <p className="text-sm text-mut">
                  {trial.candidates.length} Talente stellen sich der Akademie vor. Zusagen bis zum {trial.deadline}. Spieltag
                  {trial.candidates.some((c) => c.rival) ? ' – andere Vereine sind schon an manchen dran.' : '.'}
                </p>
                <Button variant="ghost" onClick={() => go('jugend')}>
                  Kandidaten ansehen
                </Button>
              </Card>
            )}
            {leaving.length > 0 && (
              <Card className="grid gap-2 bg-loss/10">
                <Title>Unruhe im Kader</Title>
                <p className="text-sm">
                  {leaving.map((p) => playerName(p)).join(', ')} {leaving.length === 1 ? 'bittet' : 'bitten'} um die Freigabe. Mehr Einsatzzeit, Siege
                  oder ein Verkauf beruhigen die Lage.
                </p>
                <Button variant="ghost" onClick={() => go('kader')}>
                  Zum Kader
                </Button>
              </Card>
            )}
            {fans.protest && (
              <Card className="grid gap-2 bg-loss/10">
                <Title>Fanprotest</Title>
                <p className="text-sm">
                  Die Fans sind {fanLevel(fans.mood).label}: weniger Zuschauer, und der Vorstand verliert jeden Spieltag an Vertrauen. Siege, günstige
                  Karten oder ein Fantag helfen.
                </p>
                <Button variant="ghost" onClick={() => go('verein')}>
                  Zu den Fans
                </Button>
              </Card>
            )}
            {next.kind === 'liga' && cupTie && (
              <Card className="text-sm">
                <span className="font-semibold">{cupTie.cup.name}, {cupTie.round.name}:</span>{' '}
                {teamById(game, cupTie.tie.homeId).shortName} – {teamById(game, cupTie.tie.awayId).shortName}, vor dem {cupTie.round.at + 1}. Spieltag
              </Card>
            )}
            {next.kind !== 'europa' && euroMatch && (
              <Card className="text-sm">
                <span className="font-semibold">
                  {euroMatch.comp.name}, {EURO_DATES[euroMatch.index].name}:
                </span>{' '}
                {teamById(game, euroMatch.tie.homeId).shortName} – {teamById(game, euroMatch.tie.awayId).shortName}, vor dem {euroMatch.comp.at[euroMatch.index] + 1}. Spieltag
              </Card>
            )}
            <IntlBreakCard game={game} />
            <LicenseAlert game={game} onOpen={() => go('finanzen')} />
          </>
        ) : (
          <Card>
            <Title>Saison beendet</Title>
            <p className="mt-1 text-mut">Alle {league.matchdays.length} Spieltage der {league.name} sind gespielt.</p>
            <Button className="mt-3" onClick={() => go('saisonende')}>
              Zum Saisonabschluss
            </Button>
          </Card>
        )}

        <Card className="grid grid-cols-3 gap-3">
          <Stat label="Tabellenplatz" value={row.played > 0 ? `${place}.` : '–'} sub={`${row.points} Punkte`} />
          <Stat label="Saisonziel" value={`${game.season.objective.targetPlace}.`} sub={game.season.objective.label} />
          <Stat label="Kontostand" value={<span className="whitespace-nowrap text-xl">{formatMoney(team.balance)}</span>} sub={`Vorstand ${game.boardConfidence} %`} />
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <Title>Letzte Spiele</Title>
            {guide.length > 0 && <FormGuide guide={guide} />}
          </div>
          {last.length === 0 ? (
            <p className="mt-2 text-mut">Noch kein Spiel absolviert.</p>
          ) : (
            <div className="mt-2 grid gap-1">
              {last.map((m) => (
                <MatchLine key={m.id} game={game} match={m} onClick={m.result?.grades ? () => setReportId(m.id) : undefined} />
              ))}
              {last.some((m) => m.result?.grades) && <p className="px-1 pt-1 text-xs text-mut">Tippe auf ein Spiel für die Noten.</p>}
            </div>
          )}
        </Card>
        {report && <MatchReportSheet game={game} match={report} onClose={() => setReportId(null)} />}

        <ScenarioCard game={game} />
        {potm && <PotmCard />}
        <YouthTickerCard game={game} onOpen={() => go('jugend')} />
      </div>

      <div className="grid content-start gap-4">
        {game.season.played <= 3 && !game.seasonEnded && !game.gameOver && (
          <PreviewCard
            game={game}
            compact
            onMore={() => {
              setLigaTab('tabelle')
              go('liga')
            }}
          />
        )}
        {game.season.number > 1 && game.season.played <= 3 && !game.seasonEnded && !game.gameOver && summerDevelopment(game).length > 0 && (
          <DevelopmentCard game={game} mode="sommer" compact />
        )}
        <Card>
          <div className="flex items-center justify-between">
            <Title>Tabelle</Title>
            <button className="min-h-11 px-2 text-sm font-semibold text-club" onClick={() => go('liga')}>
              Alle
            </button>
          </div>
          <LeagueTable game={game} rows={slice} compact level={league.level} size={table.length} offset={start} />
          {game.season.played > 3 && <ForecastLine game={game} />}
        </Card>
        <Card>
          <Title>Nachrichten</Title>
          <ul className="mt-2 grid gap-2 text-sm">
            {game.news
              .slice(-6)
              .reverse()
              .map((n) => (
                <li key={n.id} className={`rounded-xl px-3 py-2 ${n.kind === 'erfolg' ? 'bg-club/15' : 'bg-panel2'}`}>
                  <div className={`text-xs ${n.kind === 'erfolg' ? 'font-semibold text-club' : 'text-mut'}`}>
                    {n.matchday === 0 ? 'Saisonstart' : `Spieltag ${n.matchday}`}
                    {n.kind === 'erfolg' ? ' · Erfolg' : ''}
                  </div>
                  {n.text}
                </li>
              ))}
          </ul>
        </Card>
      </div>
    </div>
  )

  function PotmCard() {
    const e = potm!
    const club = game.teams.find((t) => t.id === e.teamId)
    const own = e.teamId === team.id
    return (
      <Card className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <Title>Spieler des Spieltags</Title>
          <button className="min-h-11 shrink-0 px-2 text-sm font-semibold text-club" onClick={() => go('statistik')}>
            Statistik
          </button>
        </div>
        <div className="flex items-center gap-3">
          <FaceCrest player={game.players[e.playerId]} team={club} size={48} />
          <div className="min-w-0">
            <div className={`truncate font-semibold ${own ? 'text-club' : ''}`}>{e.name}</div>
            <div className="truncate text-sm text-mut">
              {e.matchday}. Spieltag · {club?.shortName}
            </div>
            <div className="text-sm text-mut">{potmLine(e)}</div>
          </div>
        </div>
      </Card>
    )
  }

  function NextMatch() {
    const f = next!
    const m = f.kind === 'liga' ? f.match : f.tie
    const home = teamById(game, m.homeId)
    const away = teamById(game, m.awayId)
    const opp = m.homeId === team.id ? away : home
    const oppPlace = table.findIndex((r) => r.teamId === opp.id) + 1
    const neutral = f.kind !== 'liga' && !!f.tie.neutral
    const where = neutral ? 'Endspiel' : m.homeId === team.id ? 'Heimspiel' : 'Auswärtsspiel'
    const venue = neutral ? (f.kind === 'pokal' ? FINAL_VENUE : 'neutraler Ort') : home.stadium.name
    const first = f.kind === 'europa' && f.aggregate ? (m.homeId === team.id ? f.aggregate : [f.aggregate[1], f.aggregate[0]]) : null
    const info =
      f.kind === 'pokal'
        ? `Gegner: ${leagueNameOf(game, opp)}`
        : f.kind === 'europa'
          ? `Gegner aus ${COUNTRY_NAMES[opp.country ?? 'GER'] ?? opp.country}${first ? ` · Hinspiel ${first[0]}:${first[1]}` : ''}`
          : game.season.played > 0
            ? `Gegner steht auf Platz ${oppPlace}`
            : 'Erster Spieltag der Saison'
    const label = f.kind === 'pokal' ? `${f.cup.name} · ${f.round.name}` : f.kind === 'europa' ? `${f.comp.name} · ${EURO_DATES[f.index].name}` : `Spieltag ${f.match.matchday}`
    const bg = f.kind === 'pokal' ? 'bg-[#5a4a12]' : f.kind === 'europa' ? 'bg-[#182a63]' : 'bg-grass-dark'
    const oppStyle = expectedStyle(game, opp.id, m.homeId === opp.id && !neutral)
    const derby = derbyOf(game, team.id, opp.id)
    const derbyRec = derby ? derbyRecord(game, team.id, opp.id) : undefined
    const { odds, pending } = useNextMatchOdds(game)
    return (
      <section className={`overflow-hidden rounded-2xl ${bg}`}>
        <div className="bg-[repeating-linear-gradient(90deg,rgba(255,255,255,.05)_0_40px,transparent_40px_80px)] p-4">
          <div className="text-sm font-semibold text-white/80">
            {label} · {where} · {venue}
          </div>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-white">
            <div className="flex flex-col items-center gap-2 text-center">
              <Crest team={home} size={64} />
              <span className="font-display text-xl font-bold leading-tight">{home.name}</span>
            </div>
            <span className="font-display text-3xl font-bold text-white/70">vs</span>
            <div className="flex flex-col items-center gap-2 text-center">
              <Crest team={away} size={64} />
              <span className="font-display text-xl font-bold leading-tight">{away.name}</span>
            </div>
          </div>
          {derby && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-xl bg-black/25 px-3 py-2 text-center text-sm text-white">
              <span className="font-bold">
                <span aria-hidden>⚔ </span>
                {derby.name}
              </span>
              <DerbyHeat derby={derby} light />
              {derbyRec && <span className="text-xs text-white/80 num">Bilanz {recordText(derbyRec)}</span>}
            </div>
          )}
          <div className="mt-3 text-center text-sm text-white/80">
            {info} · spielt vermutlich {oppStyle}
          </div>
          <div className="mt-3 rounded-xl bg-black/25 px-3 pt-2 text-white">
            <div className="mb-1 text-xs font-semibold text-white/80">Siegchance</div>
            <OddsBar odds={odds} pending={pending} light />
            <OddsInfo light />
          </div>
          <button onClick={() => go('taktik')} className="mx-auto mt-1 block min-h-9 px-2 text-xs font-semibold text-white/75 underline-offset-4 hover:underline">
            Training: {TRAINING[game.training].label} · ändern
          </button>
          {tired.length > 0 && (
            <button onClick={() => go('taktik')} className="mt-2 block w-full rounded-xl bg-black/25 px-3 py-2 text-left text-sm text-white">
              <span className="font-semibold">
                {tired.length === 1 ? '1 Spieler der Startelf ist müde' : `${tired.length} Spieler der Startelf sind müde`}:
              </span>{' '}
              {tired.map((p) => `${p.lastName} ${fitnessOf(p)} %`).join(', ')} · Aufstellung prüfen
            </button>
          )}
          <div className="mt-4 grid gap-2">
            <Button variant="light" onClick={startLive} className="min-h-12 text-lg">
              {live ? 'Zurück zum Spiel' : 'Spiel live verfolgen'}
            </Button>
            {!live && (
              <button onClick={playNextInstant} className="min-h-11 text-sm font-semibold text-white/85 underline-offset-4 hover:underline">
                Nur Ergebnis – sofort simulieren
              </button>
            )}
          </div>
        </div>
      </section>
    )
  }
}

import { useState, type ReactNode } from 'react'
import { Crest } from '../components/Crest'
import { FaceCrest } from '../components/Face'
import { IconLock, IconTable } from '../components/Icons'
import { Pitch } from '../components/Pitch'
import { PlayerSheet } from '../components/PlayerSheet'
import { SeasonTrends } from '../components/TrendChart'
import { DevelopmentCard } from '../components/DevelopmentCard'
import { Card, Empty, Segmented, Stat, Tabs, Title } from '../components/ui'
import { ACHIEVEMENT_GROUPS, ACHIEVEMENTS, seasonsAtClub } from '../engine/achievements'
import { describeCupResult } from '../engine/cup'
import { describeEuroResult } from '../engine/euro'
import { formatGrade } from '../engine/grades'
import { userLeague } from '../engine/query'
import { allTimeSeasons, allTimeTable, potmLine, squadLeaders, teamOfSeason } from '../engine/stats'
import { senior } from '../engine/world'
import { playerName } from '../engine/season'
import { useGame } from '../store/game'
import type { GameState, MatchRecord, SeasonSummary, Team, XiEntry } from '../types'

type Tab = 'saison' | 'rekorde' | 'ewig' | 'erfolge'

const TABS: { id: Tab; label: string }[] = [
  { id: 'saison', label: 'Saison' },
  { id: 'rekorde', label: 'Rekorde' },
  { id: 'ewig', label: 'Ewige Tabelle' },
  { id: 'erfolge', label: 'Erfolge' },
]

export function Stats() {
  const [tab, setTab] = useState<Tab>('saison')
  return (
    <div className="grid gap-4">
      <Tabs value={tab} options={TABS} onChange={setTab} />
      {tab === 'saison' && <SeasonTab />}
      {tab === 'rekorde' && <RecordsTab />}
      {tab === 'ewig' && <AllTimeTab />}
      {tab === 'erfolge' && <AchievementsTab />}
    </div>
  )
}

const teamOf = (game: GameState, id: string): Team | undefined => game.teams.find((t) => t.id === id)

// ---------------------------------------------------------------- Saison

function SeasonTab() {
  const game = useGame((s) => s.game)!
  const [openId, setOpenId] = useState<string | null>(null)
  const league = userLeague(game)
  const xi = teamOfSeason(game)
  const open = openId ? game.players[openId] : undefined
  const ownPotm = game.potm.filter((e) => e.teamId === game.userTeamId).length
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="grid content-start gap-3 md:col-span-2">
        <div>
          <Title>Saisonverlauf</Title>
          <p className="text-sm text-mut">
            {game.season.label} in der {league.name}: Tabellenplatz, Kontostand, Zuschauer und Fanstimmung je Spieltag.
          </p>
        </div>
        <SeasonTrends game={game} />
      </Card>
      {!game.gameOver && <DevelopmentCard game={game} mode="saison" className="md:col-span-2" />}
      <Card className="grid content-start gap-3">
        <div>
          <Title>Elf der Saison</Title>
          <p className="text-sm text-mut">
            {xi.length === 0
              ? `Nach dem ersten Spieltag steht hier die beste Elf der ${league.name}.`
              : game.seasonEnded
                ? `Die beste Elf der ${league.name} ${game.season.label}.`
                : `Die beste Elf der ${league.name} nach ${league.played} Spieltagen.`}
            {xi.length > 0 && ' Gewertet nach Notenschnitt, mindestens 40 % der Spiele.'}
          </p>
        </div>
        {xi.length > 0 && <XiPitch game={game} xi={xi} onPick={(id) => game.players[id] && setOpenId(id)} />}
      </Card>
      <Card className="grid content-start gap-3">
        <div>
          <Title>Spieler des Spieltags</Title>
          <p className="text-sm text-mut">
            {game.potm.length === 0
              ? 'Nach jedem Spieltag wird der beste Spieler der Liga gekürt.'
              : ownPotm === 0
                ? 'Noch kein eigener Spieler war Spieler des Spieltags.'
                : `${ownPotm}-mal ging die Auszeichnung an deine Mannschaft.`}
          </p>
        </div>
        {game.potm.length > 0 && (
          <ul className="grid gap-1 text-sm">
            {[...game.potm].reverse().map((e) => {
              const team = teamOf(game, e.teamId)
              const own = e.teamId === game.userTeamId
              return (
                <li key={e.matchday}>
                  <button
                    onClick={() => game.players[e.playerId] && setOpenId(e.playerId)}
                    className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left ${own ? 'bg-club/15' : 'hover:bg-panel2'}`}
                  >
                    <span className="w-7 shrink-0 text-xs text-mut num">{e.matchday}.</span>
                    <FaceCrest player={game.players[e.playerId]} team={team} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate font-semibold ${own ? 'text-club' : ''}`}>{e.name}</span>
                      <span className="block text-xs text-mut">
                        {team?.shortName ?? ''} · {potmLine(e)}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      {open && <PlayerSheet player={open} onClose={() => setOpenId(null)} />}
    </div>
  )
}

/** Elf der Saison als 4-3-3 auf dem Spielfeld */
export function XiPitch({ game, xi, onPick }: { game: GameState; xi: XiEntry[]; onPick?: (playerId: string) => void }) {
  const by = (pos: XiEntry['position'][]) => xi.filter((x) => pos.includes(x.position))
  const iv = by(['IV'])
  const av = by(['AV'])
  const rows = [
    { y: 15, list: by(['FL', 'ST']) },
    { y: 39, list: by(['ZM', 'OM']) },
    { y: 63, list: [av[0], ...iv, av[1]].filter(Boolean) },
    { y: 86, list: by(['TW']) },
  ]
  return (
    <Pitch className="mx-auto max-w-sm">
      {rows.flatMap((row) =>
        row.list.map((x, i) => {
          const team = teamOf(game, x.teamId)
          const own = x.teamId === game.userTeamId
          const left = ((i + 0.5) / row.list.length) * 100
          return (
            <button
              key={x.playerId}
              onClick={() => onPick?.(x.playerId)}
              className={`absolute flex w-[23%] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-center text-white ${own ? 'bg-club/40 ring-2 ring-club' : 'bg-night/45'}`}
              style={{ left: `${left}%`, top: `${row.y}%` }}
            >
              <FaceCrest player={game.players[x.playerId]} team={team} size={30} />
              <span className="w-full truncate text-[11px] font-bold leading-tight">{x.name.split(' ').slice(-1)[0]}</span>
              <span className="w-full truncate text-[10px] leading-tight text-white/80 num">
                {x.grade !== undefined ? `Ø ${formatGrade(x.grade, 2)}` : `${x.apps} Sp`}
                {x.goals > 0 ? ` · ${x.goals} T` : x.assists > 0 ? ` · ${x.assists} V` : ''}
              </span>
            </button>
          )
        }),
      )}
    </Pitch>
  )
}

// ---------------------------------------------------------------- Rekorde

function RecordsTab() {
  const game = useGame((s) => s.game)!
  const s = game.stats
  const team = teamOf(game, game.userTeamId)!
  const quote = s.matches > 0 ? Math.round((s.wins / s.matches) * 100) : 0
  const leaders = squadLeaders(game)
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="grid content-start gap-3">
        <Title>Bilanz als Trainer</Title>
        <div className="grid grid-cols-4 gap-2">
          <Stat label="Spiele" value={s.matches} />
          <Stat label="Siege" value={s.wins} />
          <Stat label="Remis" value={s.draws} />
          <Stat label="Niederl." value={s.losses} />
        </div>
        <p className="text-sm text-mut num">
          Tore {s.goalsFor}:{s.goalsAgainst} · Siegquote {quote} % ·{' '}
          {game.history.length === 0
            ? `erste Saison bei ${team.shortName}`
            : `${game.history.length} ${game.history.length === 1 ? 'Saison' : 'Saisons'} abgeschlossen, davon ${seasonsAtClub(game)} bei ${team.shortName}`}
        </p>
        <p className="text-xs text-mut">Liga und Pokal; ein Elfmeterschießen zählt als Unentschieden.</p>
      </Card>

      <Card className="grid content-start gap-2">
        <Title>Serien</Title>
        <Rows
          rows={[
            ['Siege in Folge (Liga)', s.winStreak],
            ['Ohne Niederlage (Liga)', s.unbeaten],
            ['Längste Siegesserie', s.bestWinStreak],
            ['Längste Serie ohne Niederlage', s.bestUnbeaten],
            ['Zu null in dieser Saison', s.cleanSheets],
          ]}
        />
      </Card>

      <Card className="grid content-start gap-2">
        <Title>Rekordspiele</Title>
        <RecordLine label="Höchster Sieg" rec={s.biggestWin} club={team.name} />
        <RecordLine label="Höchste Niederlage" rec={s.biggestLoss} club={team.name} />
        <RecordLine label="Zuschauerrekord (Heimspiel)" rec={s.recordCrowd} club={team.name} crowd />
      </Card>

      <Card className="grid content-start gap-2">
        <Title>Pokal und Besonderes</Title>
        <Rows
          rows={[
            ['Pokalsiege', s.cupWins],
            ['Siege gegen höherklassige Pokalgegner (3+ Klassen)', s.giantKills],
            ['Gewonnene Elfmeterschießen', s.shootoutWins],
            ['Siege nach 0:2-Rückstand', s.comebacks],
            ['Talente aus der U19 hochgezogen', s.promotedYouth],
          ]}
        />
      </Card>

      {!game.gameOver && (leaders.apps.length > 0 || leaders.goals.length > 0) && (
        <Card className="grid content-start gap-2">
          <Title>Bestenliste {team.shortName}</Title>
          <p className="text-sm text-mut">Einsätze und Tore der aktuellen Spieler für den Verein, alle Saisons seit Spielbeginn.</p>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Leaders title="Einsätze" list={leaders.apps} />
            <Leaders title="Tore" list={leaders.goals} />
          </div>
        </Card>
      )}

      <Card className="grid content-start gap-2 md:col-span-2">
        <Title>Deine Saisons</Title>
        {game.history.length === 0 ? (
          <p className="text-sm text-mut">Nach der ersten Saison steht hier deine Bilanz.</p>
        ) : (
          <ul className="grid gap-1">
            {[...game.history].reverse().map((h) => (
              <SeasonRow key={h.season} game={game} h={h} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function Rows({ rows }: { rows: [string, number][] }) {
  return (
    <dl className="grid text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-center justify-between gap-3 border-t border-line py-2 first:border-0">
          <dt className="text-mut">{label}</dt>
          <dd className="font-display text-xl font-bold num">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function RecordLine({ label, rec, club, crowd = false }: { label: string; rec: MatchRecord | null; club: string; crowd?: boolean }) {
  return (
    <div className="border-t border-line pt-2 text-sm first-of-type:border-0">
      <div className="text-xs text-mut">{label}</div>
      {rec ? (
        <>
          <div className="font-semibold">
            {crowd ? `${(rec.attendance ?? 0).toLocaleString('de-DE')} Zuschauer` : `${rec.score[0]}:${rec.score[1]}`} gegen {rec.opponent}
          </div>
          <div className="text-xs text-mut">
            {rec.comp} · {rec.season}
            {rec.team !== club ? ` · mit ${rec.team}` : ''}
          </div>
        </>
      ) : (
        <div className="text-mut">–</div>
      )}
    </div>
  )
}

function Leaders({ title, list }: { title: string; list: { player: { id: string; firstName: string; lastName: string }; value: number }[] }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-mut">{title}</div>
      {list.length === 0 ? (
        <div className="text-mut">–</div>
      ) : (
        <ol className="grid gap-1">
          {list.map((l) => (
            <li key={l.player.id} className="flex items-center justify-between gap-2">
              <span className="truncate">{playerName(l.player)}</span>
              <span className="font-semibold num">{l.value}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function SeasonRow({ game, h }: { game: GameState; h: SeasonSummary }) {
  const [open, setOpen] = useState(false)
  const team = teamOf(game, h.teamId)
  const own = (h.teamOfSeason ?? []).filter((x) => x.teamId === h.teamId)
  const badge = h.dismissed
    ? { text: 'entlassen', cls: 'bg-loss/20 text-loss' }
    : h.move === 'auf'
      ? { text: 'Aufstieg', cls: 'bg-win/20 text-win' }
      : h.move === 'ab'
        ? { text: 'Abstieg', cls: 'bg-loss/20 text-loss' }
        : h.objectiveMet
          ? { text: 'Ziel erreicht', cls: 'bg-win/20 text-win' }
          : { text: 'Ziel verfehlt', cls: 'bg-draw/20 text-draw' }
  return (
    <li className="border-t border-line first:border-0">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-12 w-full items-center gap-2 py-2 text-left">
        {team && <Crest team={team} size={26} />}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold num">
            {h.label} · Platz {h.place}
          </span>
          <span className="block truncate text-xs text-mut">{h.league}</span>
        </span>
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>{badge.text}</span>
      </button>
      {open && (
        <dl className="mb-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-panel2 p-3 text-sm">
          <Fact label="Verein">{team?.name ?? '–'}</Fact>
          <Fact label="Punkte · Tore">
            {h.points} · {h.goalsFor}:{h.goalsAgainst}
          </Fact>
          <Fact label="Saisonziel">{h.objective.label}</Fact>
          <Fact label="Meister">{h.champion}</Fact>
          <Fact label="Bester eigener Torschütze">{h.ownTopScorer ? `${h.ownTopScorer.name} (${h.ownTopScorer.goals})` : '–'}</Fact>
          <Fact label="Pokal">{h.cup ? describeCupResult(h.cup) : '–'}</Fact>
          {h.euro && <Fact label="Europa">{describeEuroResult(h.euro)}</Fact>}
          <div className="col-span-2">
            <Fact label="In der Elf der Saison">{own.length > 0 ? own.map((x) => x.name).join(', ') : 'niemand'}</Fact>
          </div>
        </dl>
      )}
    </li>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-mut">{label}</dt>
      <dd className="font-semibold num">{children}</dd>
    </div>
  )
}

// ---------------------------------------------------------------- Ewige Tabelle

function AllTimeTab() {
  const game = useGame((s) => s.game)!
  const own = userLeague(game)
  const leagues = senior(game).filter((l) => l.teamIds.length >= 2 || game.allTime[l.id])
  const [leagueId, setLeagueId] = useState(own.id)
  const rows = allTimeTable(game, leagueId)
  const done = allTimeSeasons(game, leagueId)
  const running = !game.seasonEnded && (leagues.find((l) => l.id === leagueId)?.played ?? 0) > 0
  return (
    <Card className="grid gap-3 px-2">
      <div className="grid gap-2 px-2">
        <Title>Ewige Tabelle</Title>
        <select
          value={leagueId}
          onChange={(e) => setLeagueId(e.target.value)}
          className="min-h-11 rounded-xl border border-line bg-panel px-3 text-base font-semibold"
          aria-label="Liga"
        >
          {leagues.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <p className="text-sm text-mut">
          Seit 2025/26 · {done} {done === 1 ? 'abgeschlossene Saison' : 'abgeschlossene Saisons'}
          {running ? ', die laufende eingerechnet' : ''}. Sieg = 3 Punkte.
        </p>
      </div>
      {rows.length === 0 ? (
        <Empty>Hier wurde noch nicht gespielt.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full table-fixed border-collapse text-sm num">
            <thead>
              <tr className="text-left text-xs text-mut">
                <th className="w-8 py-2 pl-2 font-medium">Pl.</th>
                <th className="py-2 font-medium">Verein</th>
                <th className="hidden w-14 py-2 text-center font-medium sm:table-cell">Saisons</th>
                <th className="w-9 py-2 text-center font-medium">Sp</th>
                <th className="hidden w-24 py-2 text-center font-medium sm:table-cell">S-U-N</th>
                <th className="w-[4.5rem] py-2 text-center font-medium">Tore</th>
                <th className="w-11 py-2 pr-2 text-right font-medium">Pkt</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const team = teamOf(game, r.teamId)
                const user = r.teamId === game.userTeamId
                return (
                  <tr key={r.teamId} className={`border-t border-line ${user ? 'bg-panel2 font-semibold' : ''} ${r.current ? '' : 'text-mut'}`}>
                    <td className={`py-2 pl-2 ${user ? 'text-club' : ''}`}>{i + 1}</td>
                    <td className="py-2">
                      <span className="flex min-w-0 items-center gap-2">
                        {team ? <Crest team={team} size={22} /> : <span className="size-[22px] shrink-0" />}
                        <span className="truncate">{team?.shortName ?? r.name}</span>
                        {r.titles > 0 && (
                          <span className="shrink-0 rounded bg-draw/20 px-1 text-[11px] font-bold text-draw" title={`${r.titles}-mal Meister`}>
                            {r.titles}×
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="hidden py-2 text-center sm:table-cell">{r.seasons}</td>
                    <td className="py-2 text-center">{r.played}</td>
                    <td className="hidden py-2 text-center sm:table-cell">
                      {r.won}-{r.drawn}-{r.lost}
                    </td>
                    <td className="py-2 text-center">
                      {r.goalsFor}:{r.goalsAgainst}
                    </td>
                    <td className="py-2 pr-2 text-right font-display text-base font-bold">{r.points}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="px-2 pt-2 text-xs text-mut">Grau: spielt derzeit nicht in dieser Liga. 2× = Meisterschaften.</p>
        </div>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------- Erfolge

type AchievementFilter = 'alle' | 'offen' | 'erreicht'

function AchievementsTab() {
  const game = useGame((s) => s.game)!
  const [filter, setFilter] = useState<AchievementFilter>('alle')
  const count = ACHIEVEMENTS.filter((a) => game.achievements[a.id]).length
  const pct = Math.round((count / ACHIEVEMENTS.length) * 100)
  const shown = (id: string) => filter === 'alle' || (filter === 'erreicht') === !!game.achievements[id]
  return (
    <div className="grid gap-4">
      <Card className="grid gap-3">
        <div className="flex items-end justify-between gap-3">
          <Title>Erfolge</Title>
          <span className="font-display text-2xl font-bold num">
            {count}/{ACHIEVEMENTS.length}
          </span>
        </div>
        <div className="h-2 rounded-full bg-line" role="meter" aria-valuenow={count} aria-valuemin={0} aria-valuemax={ACHIEVEMENTS.length} aria-label="Freigeschaltete Erfolge">
          <div className="h-full rounded-full bg-club" style={{ width: `${pct}%` }} />
        </div>
        <Segmented label="Anzeigen" value={filter} options={['alle', 'offen', 'erreicht'] as const} onChange={setFilter} />
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {ACHIEVEMENT_GROUPS.map((group) => {
          const all = ACHIEVEMENTS.filter((a) => a.group === group)
          const list = all.filter((a) => shown(a.id))
          if (list.length === 0) return null
          const got = all.filter((a) => game.achievements[a.id]).length
          return (
            <Card key={group} className="grid content-start gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <Title>{group}</Title>
                <span className="text-sm font-semibold text-mut num">
                  {got}/{all.length}
                </span>
              </div>
              <ul className="grid gap-2">
                {list.map((a) => {
                  const u = game.achievements[a.id]
                  const progress = !u && a.progress ? a.progress(game) : null
                  return (
                    <li key={a.id} className={`flex items-start gap-3 rounded-xl p-3 ${u ? 'bg-club/15' : 'bg-panel2'}`}>
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-full ${u ? 'bg-club text-club-ink' : 'bg-line text-mut'}`}
                        aria-label={u ? 'erreicht' : 'offen'}
                        role="img"
                      >
                        {u ? <IconTable className="size-5" /> : <IconLock className="size-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block font-semibold ${u ? '' : 'text-mut'}`}>{a.title}</span>
                        <span className="block text-sm text-mut">{a.text}</span>
                        {u && (
                          <span className="mt-0.5 block text-xs font-semibold text-mut num">
                            Erreicht {u.season}
                            {u.matchday > 0 ? `, ${u.matchday}. Spieltag` : ', Saisonstart'}
                          </span>
                        )}
                        {progress && progress[0] > 0 && (
                          <span className="mt-1.5 flex items-center gap-2">
                            <span
                              className="h-1.5 flex-1 rounded-full bg-line"
                              role="meter"
                              aria-valuenow={progress[0]}
                              aria-valuemin={0}
                              aria-valuemax={progress[1]}
                              aria-label={`Fortschritt ${a.title}`}
                            >
                              <span className="block h-full rounded-full bg-mut" style={{ width: `${(progress[0] / progress[1]) * 100}%` }} />
                            </span>
                            <span className="text-xs font-semibold text-mut num">
                              {progress[0]}/{progress[1]}
                            </span>
                          </span>
                        )}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

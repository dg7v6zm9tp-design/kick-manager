import { useState } from 'react'
import { AcademyMoneyCard, DeptCard, RepCard } from '../components/AcademyDepts'
import { YouthCupsView } from '../components/YouthCups'
import { poachRisk, youthDealBlocker, youthDealPay } from '../engine/youthfunds'
import { Crest } from '../components/Crest'
import { LeagueTable } from '../components/LeagueTable'
import { MatchLine } from '../components/MatchLine'
import { PlayerAvatar } from '../components/Face'
import { PlayerSheet } from '../components/PlayerSheet'
import { Feedback } from '../components/TransferActions'
import { Button, Card, Empty, Segmented, Tabs, Title } from '../components/ui'
import { leagueTable, playerName, squadOf, teamById } from '../engine/season'
import { MAX_SQUAD } from '../engine/transfers'
import { ACADEMY_LEVELS, academyBuildCost, academyLevel, academyUpkeep, MAX_ACADEMY, toAcademy } from '../engine/academy'
import { formatMoney } from '../engine/value'
import { seasonLabel } from '../engine/game'
import {
  freeYouthPlaces,
  GROUP_AGES,
  groupOfAge,
  isBenched,
  openTrial,
  PRO_CONTRACT_AGE,
  PRO_TRAINING_MAX,
  proTrainees,
  proTrainingBlocker,
  youthPlayShare,
  TRIAL_SCOUT_BONUS,
  trialBlocker,
  YOUTH_GROUPS,
  YOUTH_MAX_AGE,
  youthScoutLabels,
  youthContractSalary,
  youthLeague,
  youthScoutFee,
  youthScoutPaid,
  youthSquad,
  youthTeam,
} from '../engine/youth'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, League, Match, Player, TrialCandidate, YouthGroup } from '../types'
import { sortPlayers } from './Squad'
import { secondOf, secondSquad, U23_MAX } from '../engine/second'

type Tab = 'kader' | 'sichtung' | 'akademie' | 'liga'

export function Youth() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const trial = game.youthTrial?.season === game.season.number ? game.youthTrial : undefined
  const open = openTrial(game)
  const [tab, setTab] = useState<Tab>(open ? 'sichtung' : 'kader')
  const [group, setGroup] = useState<YouthGroup>('U19')
  const [openId, setOpenId] = useState<string | null>(null)
  const [age, setAge] = useState<number | 'alle'>('alle')
  const [view, setView] = useState<'Tabelle' | 'Spiele' | 'Pokale'>('Tabelle')
  const team = youthTeam(game, group)
  const league = youthLeague(game, group)
  const club = teamById(game, game.userTeamId)
  const capacity = ACADEMY_LEVELS[academyLevel(game)].capacity
  const total = youthSquad(game).length

  if (!youthTeam(game)) {
    return (
      <Card>
        <Title>Jugend</Title>
        <p className="mt-1 text-mut">Die Jugend von {club.name} stellt sich zur neuen Saison vor.</p>
        <Button className="mt-3" variant="ghost" onClick={() => go('kader')}>
          Zurück zum Kader
        </Button>
      </Card>
    )
  }

  const all = youthSquad(game, group)
  const ages = GROUP_AGES[group]
  const squad = sortPlayers(age === 'alle' ? all : all.filter((p) => Math.min(p.age, YOUTH_MAX_AGE) === age), 'position')
  const table = league ? leagueTable(game, league) : []
  const place = team ? table.findIndex((r) => r.teamId === team.id) + 1 : 0
  const row = place > 0 ? table[place - 1] : undefined
  const sheet = openId ? game.players[openId] : null
  const pickGroup = (g: YouthGroup) => {
    setGroup(g)
    setAge('alle')
  }

  return (
    <div className="grid gap-4">
      <Card className="flex items-center gap-3">
        <Crest team={team ?? club} size={48} />
        <div className="min-w-0 flex-1">
          <Title>{team?.name ?? `${club.shortName} ${group}`}</Title>
          <p className="text-sm text-mut num">
            {league
              ? `${league.name} · ${row && row.played > 0 ? `Platz ${place} · ${row.points} Punkte` : `${league.matchdays.length} Spieltage`}`
              : 'startet zur nächsten Saison'}{' '}
            · Akademie {total}/{capacity}
          </p>
        </div>
      </Card>
      <button className="-mt-2 justify-self-start px-1 text-sm font-semibold text-club" onClick={() => go('kader')}>
        ← Zum Kader der ersten Mannschaft
      </button>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        fit
        options={[
          { id: 'kader', label: 'Spieler' },
          ...(trial ? [{ id: 'sichtung' as const, label: open ? `Sichtung ${open.candidates.length}` : 'Sichtung' }] : []),
          { id: 'akademie', label: 'Akademie' },
          { id: 'liga', label: 'Liga' },
        ]}
      />

      {tab === 'liga' && <Segmented label="Ansicht" value={view} options={['Tabelle', 'Spiele', 'Pokale'] as const} onChange={setView} />}
      {(tab === 'kader' || (tab === 'liga' && view !== 'Pokale')) && <Segmented label="Jahrgang" value={group} options={YOUTH_GROUPS} onChange={pickGroup} />}
      {tab === 'liga' && view === 'Pokale' && <YouthCupsView game={game} />}

      {tab === 'kader' && (
        <Card className="p-2">
          <p className="px-2 pb-2 text-xs text-mut">
            Potenzial in Klammern. Jeden Sommer rückt jeder nach Alter in den nächsten Jahrgang. Wer {YOUTH_MAX_AGE} ist, spielt seine letzte U19-Saison – hol ihn
            rechtzeitig in den Kader. Einen Profivertrag gibt es ab {PRO_CONTRACT_AGE}. Spielzeit zählt: Wer kaum spielt, stockt und geht im Sommer vielleicht –
            außer er trainiert bei den Profis mit (höchstens {PRO_TRAINING_MAX}).
          </p>
          <div className="flex flex-wrap gap-1 px-2 pb-2" role="group" aria-label="Alter">
            {(['alle', ages[1], ages[0]] as const).map((a) => {
              const n = a === 'alle' ? all.length : all.filter((p) => Math.min(p.age, YOUTH_MAX_AGE) === a).length
              return (
                <button
                  key={a}
                  aria-pressed={age === a}
                  onClick={() => setAge(a)}
                  className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${age === a ? 'bg-club text-club-ink' : 'bg-panel2 text-mut hover:text-ink'}`}
                >
                  {a === 'alle' ? group : `${a} J.`} <span className="num opacity-75">{n}</span>
                </button>
              )
            })}
          </div>
          {squad.length === 0 && (
            <Empty>{team ? 'Kein Spieler in diesem Jahrgang.' : `Die ${group} startet zur nächsten Saison – bis dahin spielen alle Talente in der U19.`}</Empty>
          )}
          <ul className="grid gap-1">
            {squad.map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => setOpenId(p.id)}
                  className="grid w-full grid-cols-[2.75rem_minmax(0,1fr)_4.5rem] items-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-panel2"
                >
                  <PlayerAvatar player={p} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{playerName(p)}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-mut num">
                      <span>
                        {p.position} · {p.age} J. · {p.stats.apps} Spiele · {p.stats.goals} Tore
                      </span>
                      {p.age >= YOUTH_MAX_AGE && <span className="rounded bg-draw/20 px-1.5 py-0.5 text-[11px] font-semibold text-draw">letzte Saison</span>}
                      {p.proTraining && <span className="rounded bg-club/20 px-1.5 py-0.5 text-[11px] font-semibold text-ink">Profitraining</span>}
                      {p.youthDeal && <span className="rounded bg-win/20 px-1.5 py-0.5 text-[11px] font-semibold text-win">✓ Fördervertrag</span>}
                      {poachRisk(game, p) > 0 && <span className="rounded bg-draw/20 px-1.5 py-0.5 text-[11px] font-semibold text-draw">! umworben</span>}
                      {isBenched(game, p) && <span className="rounded bg-loss/20 px-1.5 py-0.5 text-[11px] font-semibold text-loss">! kaum Spielzeit</span>}
                    </span>
                  </span>
                  <span className="text-right num">
                    <span className="font-display text-2xl font-bold">{p.strength}</span>
                    <span className="ml-1 text-sm text-mut">({p.potential})</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {tab === 'sichtung' && trial && <TrialCard game={game} />}

      {tab === 'akademie' && (
        <>
          <AcademyCard game={game} />
          <RepCard game={game} />
          <DeptCard game={game} />
          <AcademyMoneyCard game={game} />
          <YouthScouting game={game} />
        </>
      )}

      {tab === 'liga' &&
        view === 'Tabelle' &&
        (league ? (
          <Card className="px-2">
            <LeagueTable game={game} rows={table} highlight={team?.id} />
          </Card>
        ) : (
          <Card>
            <Empty>Die {group} spielt ab der nächsten Saison in einer eigenen Liga.</Empty>
          </Card>
        ))}

      {tab === 'liga' &&
        view === 'Spiele' &&
        (league && team ? (
          <YouthMatches game={game} league={league} teamId={team.id} />
        ) : (
          <Card>
            <Empty>Die {group} spielt ab der nächsten Saison in einer eigenen Liga.</Empty>
          </Card>
        ))}

      {sheet && <PlayerSheet player={sheet} onClose={() => setOpenId(null)} actions={<YouthActions game={game} player={sheet} />} />}
    </div>
  )
}

/** Hochziehen oder freigeben */
function YouthActions({ game, player }: { game: GameState; player: Player }) {
  const { promote, releaseYouthPlayer, toggleProTraining, setYouthDeal } = useGame()
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  if (!youthSquad(game).some((p) => p.id === player.id)) return <Feedback fb={fb} />
  const full = squadOf(game, game.userTeamId).length >= MAX_SQUAD
  const young = player.age < PRO_CONTRACT_AGE
  const trainBlocker = proTrainingBlocker(game, player)
  const share = youthPlayShare(game, player)
  const risk = poachRisk(game, player)
  const dealBlocker = youthDealBlocker(game, player)
  return (
    <div className="grid gap-2 rounded-2xl bg-panel2 p-3">
      <div className="grid gap-1">
        {player.youthDeal ? (
          <p className="text-sm">
            <b className="text-win">✓ Fördervertrag</b> bis {seasonLabel(player.youthDeal.until)}, {formatMoney(player.youthDeal.pay)} je Saison
          </p>
        ) : (
          <p className="text-sm">
            {risk > 0 ? (
              <>
                <b className="text-draw">! Umworben:</b> Größere Vereine sind interessiert – ohne Fördervertrag geht er im Sommer mit etwa{' '}
                {Math.max(1, Math.round(risk * 100))} % Wahrscheinlichkeit (gegen Ausbildungsentschädigung).
              </>
            ) : (
              'Ein Fördervertrag schützt vor Abwerbung und hält ihn auch bei wenig Spielzeit.'
            )}
          </p>
        )}
        {player.youthDeal ? (
          <Button variant="ghost" onClick={() => setFb(setYouthDeal(player.id, false))}>
            Fördervertrag auflösen
          </Button>
        ) : (
          <Button variant="ghost" disabled={!!dealBlocker} title={dealBlocker ?? undefined} onClick={() => setFb(setYouthDeal(player.id, true))}>
            Fördervertrag anbieten ({formatMoney(youthDealPay(game, player))} je Saison)
          </Button>
        )}
        {!player.youthDeal && dealBlocker && <p className="text-xs text-mut">{dealBlocker}</p>}
      </div>
      {share !== null && (
        <p className="text-sm num">
          Spielzeit: in {Math.round(share * 100)} % der Spiele dabei
          {isBenched(game, player) ? <span className="text-loss"> – zu wenig, er stockt und könnte im Sommer gehen</span> : ''}
        </p>
      )}
      <div className="grid gap-1">
        <Button variant="ghost" disabled={!!trainBlocker} title={trainBlocker ?? undefined} onClick={() => setFb(toggleProTraining(player.id))}>
          {player.proTraining ? 'Profitraining beenden' : 'Bei den Profis mittrainieren'}
        </Button>
        <p className="text-xs text-mut">
          {player.proTraining
            ? 'Trainiert bei den Profis mit: +1 Stärke je Saison, kein Frust über wenig Spielzeit.'
            : (trainBlocker ?? `+1 Stärke je Saison, kein Frust über wenig Spielzeit (${proTrainees(game).length} von ${PRO_TRAINING_MAX} Plätzen belegt).`)}
        </p>
      </div>
      {young ? (
        <p className="text-sm">Mit {player.age} Jahren ist er noch zu jung für einen Profivertrag (ab {PRO_CONTRACT_AGE}).</p>
      ) : (
        <div className="text-sm">
          Profivertrag über 3 Saisons · Gehalt <b>{formatMoney(youthContractSalary(player))}</b>/Saison
        </div>
      )}
      {!young && full && !fb && <p className="text-sm text-loss">Der Kader ist voll ({MAX_SQUAD} Spieler).</p>}
      {!young && (
        <Button disabled={full} onClick={() => setFb(promote(player.id))}>
          In den Kader hochziehen
        </Button>
      )}
      {!young && secondOf(game) && (
        <Button variant="ghost" disabled={secondSquad(game).length >= U23_MAX} onClick={() => setFb(promote(player.id, true))}>
          In die U23 hochziehen ({secondSquad(game).length}/{U23_MAX})
        </Button>
      )}
      <Button variant="ghost" onClick={() => setFb(releaseYouthPlayer(player.id))}>
        Freigeben
      </Button>
      <Feedback fb={fb} />
    </div>
  )
}

/** Sichtungstag: Kandidaten für die freien Plätze */
function TrialCard({ game }: { game: GameState }) {
  const sign = useGame((s) => s.signTrialCandidate)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const trial = game.youthTrial!
  const open = openTrial(game)
  const free = freeYouthPlaces(game)
  const left = trial.deadline - game.season.played
  return (
    <div className="grid gap-4">
      <Card className="grid gap-2">
        <Title>Sichtungstag</Title>
        <p className="text-sm text-mut">
          Die Scouts stellen Talente vor. Gib ihnen einen Platz in der Akademie – gegen eine einmalige Förderprämie. Das Potenzial ist eine Schätzung: Je besser
          das Jugendscouting, desto genauer. Umworbene Talente kosten mehr und sind schnell bei der Konkurrenz.
        </p>
        <p className="text-sm num">
          {open ? (
            <>
              Zusagen bis zum <b>{trial.deadline}. Spieltag</b>
              {left > 0 && game.season.played > 0 ? ` (noch ${left === 1 ? 'ein Spieltag' : `${left} Spieltage`})` : ''} · Freie Plätze: <b>{free}</b>
            </>
          ) : (
            'Der Sichtungstag ist vorbei – der nächste kommt zum Saisonstart.'
          )}
        </p>
        <Feedback fb={fb} />
      </Card>

      {open && (
        <Card className="p-2">
          <ul className="grid gap-2">
            {open.candidates.map((c, i) => (
              <CandidateRow key={c.player.id} game={game} c={c} index={i} onSign={() => setFb(sign(i))} />
            ))}
          </ul>
        </Card>
      )}

      {(trial.signed.length > 0 || trial.lost.length > 0) && (
        <Card className="grid gap-2">
          {trial.signed.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold">Zugesagt ({trial.signed.length})</h3>
              <p className="text-sm text-mut">{trial.signed.join(', ')}</p>
            </div>
          )}
          {trial.lost.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold">Zu anderen Vereinen ({trial.lost.length})</h3>
              <ul className="text-sm text-mut">
                {trial.lost.map((l) => (
                  <li key={l.name}>
                    {l.name} → {l.club}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}

function CandidateRow({ game, c, index, onSign }: { game: GameState; c: TrialCandidate; index: number; onSign: () => void }) {
  const p = c.player
  const blocker = trialBlocker(game, index)
  return (
    <li className="grid gap-2 rounded-xl bg-panel2 p-2">
      <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-2">
        <PlayerAvatar player={p} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{playerName(p)}</span>
          <span className="block text-xs text-mut num">
            {p.position} · {p.age} J. · kommt in die {groupOfAge(p.age)}
          </span>
        </span>
        <span className="text-right num">
          <span className="block font-display text-xl font-bold">{p.strength}</span>
          <span className="block text-xs text-mut">
            Pot. {c.potLo}–{c.potHi}
          </span>
        </span>
      </div>
      {c.rival && <p className="text-xs font-semibold text-draw">! umworben von {c.rival}</p>}
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm num">
          Förderprämie <b>{formatMoney(c.bonus)}</b>
        </span>
        <Button className="min-h-10 px-4" disabled={!!blocker} onClick={onSign} title={blocker ?? undefined}>
          Zusagen
        </Button>
      </div>
      {blocker && <p className="text-xs text-mut">{blocker}</p>}
    </li>
  )
}

/** Ausbaustufe der Jugendakademie */
export function AcademyCard({ game }: { game: GameState }) {
  const change = useGame((s) => s.changeAcademy)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const club = teamById(game, game.userTeamId)
  const level = academyLevel(game)
  const def = ACADEMY_LEVELS[level]
  const next = ACADEMY_LEVELS[level + 1]
  const cost = next ? academyBuildCost(club, level + 1) : 0
  const players = youthSquad(game).length
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Jugendakademie</Title>
        <p className="mt-1 text-sm text-mut">
          Mehr Plätze für Talente in U15, U17 und U19, mehr Kandidaten beim Sichtungstag, bessere Anlagen lassen sie schneller wachsen. Der Unterhalt wird zum
          Saisonstart fällig.
        </p>
      </div>
      <ol className="grid gap-1" aria-label="Ausbaustufen">
        {ACADEMY_LEVELS.map((l, i) => (
          <li
            key={l.name}
            aria-current={i === level ? 'step' : undefined}
            className={`rounded-xl px-3 py-2 text-sm ${i === level ? 'bg-club text-club-ink' : i < level ? 'bg-panel2' : 'bg-panel2 text-mut'}`}
          >
            <span className="block hyphens-auto break-words font-semibold">{l.name}</span>
            <span className="block text-xs num opacity-80">
              {l.capacity} Plätze · {l.candidates} Kandidaten{l.growth > 0 ? ` · +${l.growth.toLocaleString('de-DE')} Stärke/Saison` : ''} ·{' '}
              {l.upkeep > 0 ? `Unterhalt ${formatMoney(academyUpkeep(club, i))}/Saison` : 'kein Unterhalt'}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-sm num">
        Belegt: <b>{players}</b> von {def.capacity} Plätzen ({YOUTH_GROUPS.map((g) => `${g}: ${youthSquad(game, g).length}`).join(', ')})
        {players > def.capacity && <span className="text-loss"> – zu viele, bis wieder Platz ist, kann niemand zusagen</span>}
      </p>
      <div className="flex flex-wrap gap-2">
        {next && (
          <Button disabled={cost > club.balance || game.gameOver} onClick={() => setFb(change(1))}>
            Ausbau {toAcademy(next)} · {formatMoney(cost)}
          </Button>
        )}
        {level > 0 && (
          <Button variant="ghost" onClick={() => setFb(change(-1))}>
            Zurückbauen
          </Button>
        )}
      </div>
      {next && cost > club.balance && <p className="text-xs text-mut">Für den Ausbau fehlen {formatMoney(cost - club.balance)}.</p>}
      {level === MAX_ACADEMY && <p className="text-xs text-mut">Voll ausgebaut.</p>}
      <Feedback fb={fb} />
    </Card>
  )
}

/** Stufe des Jugendscoutings */
function YouthScouting({ game }: { game: GameState }) {
  const setLevel = useGame((s) => s.setYouthScouting)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const club = teamById(game, game.userTeamId)
  const paid = youthScoutPaid(game)
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Jugendscouting</Title>
        <p className="mt-1 text-sm text-mut">
          Bessere Scouts bringen je Stufe {TRIAL_SCOUT_BONUS} Kandidaten mehr zum Sichtungstag, finden stärkere Talente mit mehr Potenzial und schätzen genauer. Die
          Jahresgebühr wird zum Saisonstart fällig; bei einem Ausbau zahlst du jetzt die Differenz.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {youthScoutLabels(game).map((label, level) => {
          const fee = youthScoutFee(club, level)
          const active = game.youthScout === level
          return (
            <button
              key={label}
              aria-pressed={active}
              onClick={() => setFb(setLevel(level))}
              className={`min-h-14 rounded-xl px-3 py-2 text-left ${active ? 'bg-club text-club-ink' : 'bg-panel2 hover:bg-line'}`}
            >
              <div className="text-sm font-semibold">{label}</div>
              <div className={`text-xs num ${active ? '' : 'text-mut'}`}>{fee === 0 ? 'kostenlos' : `${formatMoney(fee)} pro Saison`}</div>
            </button>
          )
        })}
      </div>
      {paid > 0 && <p className="text-xs text-mut">In dieser Saison bezahlt: {formatMoney(paid)}</p>}
      <Feedback fb={fb} />
    </Card>
  )
}

/** Spiele eines eigenen Jugendteams mit Torschützen */
export function YouthMatches({ game, league, teamId }: { game: GameState; league: League; teamId: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const matches = league.matchdays.flat().filter((m) => m.homeId === teamId || m.awayId === teamId)
  if (matches.length === 0) return <Card><Empty>Noch keine Spiele angesetzt.</Empty></Card>
  return (
    <Card>
      <div className="grid gap-1">
        {matches.map((m, i) => (
          <div key={m.id}>
            <div className="px-3 pt-1 text-xs text-mut">{i + 1}. Spieltag</div>
            <MatchLine game={game} match={m} highlight={teamId} onClick={m.result?.events?.length ? () => setOpen(open === m.id ? null : m.id) : undefined} />
            {open === m.id && <YouthGoals game={game} match={m} />}
          </div>
        ))}
      </div>
    </Card>
  )
}

function YouthGoals({ game, match }: { game: GameState; match: Match }) {
  const goals = match.result?.events ?? []
  return (
    <ul className="grid gap-0.5 px-3 pb-2 text-sm">
      {goals.map((e, i) => {
        const p = e.playerId ? game.players[e.playerId] : undefined
        const name = p ? playerName(p) : teamById(game, e.side === 'home' ? match.homeId : match.awayId).shortName
        return (
          <li key={i} className={`flex gap-2 ${e.side === 'home' ? '' : 'justify-end text-right'}`}>
            <span className="w-8 text-mut num">{e.minute}.</span>
            <span>
              {e.score[0]}:{e.score[1]} {name}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

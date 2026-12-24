import { useState, type ReactNode } from 'react'
import { POSITION_LABEL } from '../data/formations'
import { fitnessOf } from '../engine/fitness'
import { fanFavorite } from '../engine/fans'
import { averageGrade } from '../engine/grades'
import { resolveRoles, ROLE_KEYS, ROLE_LABEL } from '../engine/instructions'
import { moraleOf, SQUAD_ROLE_LABEL, squadRoles } from '../engine/morale'
import { potentialText, potentialView, scoutBlocker, scoutFee } from '../engine/scouting'
import { playerName } from '../engine/season'
import { careerRows, growthRows } from '../engine/stats'
import { formatMoney } from '../engine/value'
import { groupOf, isYouthPlayer } from '../engine/youth'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, Player } from '../types'
import { FitnessBar, FitnessText, FormMeter, GradeText, HeartIcon, MoraleText, PosBadge, Sheet, StatusTag, StrengthBar, TraitList } from './PlayerBits'
import { PlayerFace } from './Face'
import { GrowthChart } from './GrowthChart'
import { PlayerTrends } from './TrendChart'
import { ComparePicker, CompareView } from './PlayerCompare'
import { Feedback } from './TransferActions'
import { Button } from './ui'
import { IntlLine, IntlTag } from './IntlBits'
import { SecondBox } from './SecondBox'

/** Detailansicht eines Spielers; actions erscheinen unten */
type Mode = { kind: 'detail' } | { kind: 'pick' } | { kind: 'compare'; otherId: string }

export function PlayerSheet({ player, onClose, actions }: { player: Player; onClose: () => void; actions?: ReactNode }) {
  const p = player
  const game = useGame((s) => s.game)!
  const [mode, setMode] = useState<Mode>({ kind: 'detail' })
  if (mode.kind !== 'detail') {
    const other = mode.kind === 'compare' ? game.players[mode.otherId] : undefined
    return (
      <Sheet
        key={mode.kind}
        onClose={onClose}
        title={
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMode(mode.kind === 'compare' ? { kind: 'pick' } : { kind: 'detail' })}
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-panel2 text-xl text-mut hover:text-ink"
              aria-label="Zurück"
            >
              ‹
            </button>
            <h3 className="min-w-0 truncate font-display text-2xl font-bold leading-tight">
              {mode.kind === 'pick' ? 'Vergleichen mit …' : 'Spielervergleich'}
            </h3>
          </div>
        }
      >
        {mode.kind === 'pick' ? (
          <ComparePicker game={game} player={p} onPick={(id) => setMode({ kind: 'compare', otherId: id })} />
        ) : other ? (
          <CompareView game={game} a={p} b={other} />
        ) : (
          <p className="text-sm text-mut">Der Spieler ist nicht mehr da.</p>
        )}
      </Sheet>
    )
  }
  const pot = potentialView(game, p)
  const youth = isYouthPlayer(game, p)
  const avg = averageGrade(p.stats)
  const roles = ownRoles(game, p)
  const favorite = p.teamId === game.userTeamId && !game.gameOver && fanFavorite(game)?.id === p.id
  return (
    <Sheet
      onClose={onClose}
      title={
        <div className="flex items-center gap-3">
          <PlayerFace player={p} size={72} className="ring-2 ring-line" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <PosBadge pos={p.position} />
              <span className="text-sm text-mut">{POSITION_LABEL[p.position]}</span>
              <StatusTag p={p} />
              {roles.map((r) => (
                <span key={r} className="rounded bg-club/20 px-1.5 py-0.5 text-[11px] font-semibold text-club">
                  {r}
                </span>
              ))}
              <IntlTag game={game} player={p} />
              {favorite && (
                <span className="inline-flex items-center gap-1 rounded bg-draw/20 px-1.5 py-0.5 text-[11px] font-semibold text-draw">
                  <HeartIcon className="size-3" /> Publikumsliebling
                </span>
              )}
            </div>
            <h3 className="mt-1 font-display text-3xl font-bold leading-tight">
              {p.shirt > 0 && <span className="text-mut">{p.shirt} </span>}
              {playerName(p)}
            </h3>
          </div>
        </div>
      }
    >
      <div className="grid gap-4">
        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span>
              Stärke <b className="font-display text-xl num">{p.strength}</b>
            </span>
            <span className="text-mut num">
              Potenzial {pot.exact ? <b className="text-ink">{pot.value}</b> : `ca. ${potentialText(pot)}`}
            </span>
          </div>
          <StrengthBar strength={p.strength} potential={pot.value} range={[pot.lo, pot.hi]} />
          {!pot.exact && <ScoutBox game={game} player={p} pendingAt={pot.pendingAt} />}
        </div>
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <Item label="Alter">{p.age} Jahre</Item>
          <Item label="Form">
            <span className="inline-flex items-center gap-2">
              <FormMeter form={p.form} /> {p.form}
            </span>
          </Item>
          <Item label="Frische">
            <span className="grid gap-1">
              <FitnessText fitness={fitnessOf(p)} />
              <FitnessBar fitness={fitnessOf(p)} className="w-14" />
            </span>
          </Item>
          <Item label="Marktwert">{formatMoney(p.marketValue)}</Item>
          <Item label="Gehalt">{youth ? '–' : `${formatMoney(p.salary)}/Saison`}</Item>
          <Item label="Vertrag">
            {youth
              ? `Jugend (${groupOf(game.teams.find((t) => t.id === p.teamId) ?? {})})`
              : p.teamId === null
                ? 'vereinslos'
                : p.contractYears === 0
                  ? 'endet zum Saisonende'
                  : `noch ${p.contractYears} ${p.contractYears === 1 ? 'Saison' : 'Saisons'}`}
            {!youth && p.releaseClause !== undefined && <span className="block text-xs text-mut">Klausel {formatMoney(p.releaseClause)}</span>}
          </Item>
        </dl>
        <IntlLine game={game} player={p} />
        <TraitList player={p} />
        {p.teamId === game.userTeamId && !youth && !game.gameOver && <MoraleBox game={game} player={p} />}
        {p.teamId === game.userTeamId && !youth && !game.gameOver && <SecondBox game={game} player={p} />}
        <div className="grid grid-cols-6 gap-1 rounded-2xl bg-panel2 p-3 text-center text-sm">
          <Item label="Spiele">{p.stats.apps}</Item>
          <Item label="Tore">{p.stats.goals}</Item>
          <Item label="Vorl.">{p.stats.assists}</Item>
          <Item label="Ø Note">{avg !== null ? <GradeText grade={avg} digits={2} /> : '–'}</Item>
          <Item label="Gelb">
            {p.stats.yellow}
            {p.yellowCount > 0 && <span className="block text-[10px] font-normal text-mut">{p.yellowCount}/5</span>}
          </Item>
          <Item label="Rot">{p.stats.red}</Item>
        </div>
        <Button variant="ghost" onClick={() => setMode({ kind: 'pick' })}>
          Mit anderem Spieler vergleichen
        </Button>
        <DevelopmentSection game={game} player={p} potential={pot.exact ? pot.value : undefined} />
        <Career game={game} player={p} />
        {actions}
      </div>
    </Sheet>
  )
}

/** Entwicklung: diese Saison je Ligaspieltag (eigene Spieler und U19) oder je Saison */
function DevelopmentSection({ game, player, potential }: { game: GameState; player: Player; potential?: number }) {
  const hasSeason = (player.dev?.length ?? 0) > 0
  const [view, setView] = useState<'saison' | 'karriere'>('saison')
  if (!hasSeason) return <GrowthChart rows={growthRows(game, player)} potential={potential} />
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold">Entwicklung</div>
        <div className="flex gap-1 rounded-lg bg-panel2 p-0.5" role="tablist" aria-label="Zeitraum der Entwicklung">
          {(['saison', 'karriere'] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`min-h-9 rounded-md px-2.5 text-xs font-semibold ${view === v ? 'bg-club text-club-ink' : 'text-mut hover:text-ink'}`}
            >
              {v === 'saison' ? 'Diese Saison' : 'Je Saison'}
            </button>
          ))}
        </div>
      </div>
      {view === 'saison' ? <PlayerTrends game={game} player={player} /> : <GrowthChart rows={growthRows(game, player)} potential={potential} label="Je Saison" />}
    </div>
  )
}

/** Moral, Rolle im Kader und Wechselwunsch eines eigenen Spielers */
function MoraleBox({ game, player }: { game: GameState; player: Player }) {
  const role = squadRoles(game, game.userTeamId)[player.id] ?? 'reserve'
  const promise = game.promises.find((pr) => pr.playerId === player.id)
  return (
    <div className={`grid gap-1 rounded-2xl p-3 text-sm ${player.wantsOut ? 'bg-loss/10' : 'bg-panel2'}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <span>
          Moral <MoraleText morale={moraleOf(player)} />
        </span>
        <span className="text-mut">Rolle: {player.u23 === game.userTeamId ? 'U23' : SQUAD_ROLE_LABEL[role]}</span>
      </div>
      <p className="text-xs text-mut">
        {player.wantsOut
          ? 'Bittet um seine Freigabe und verlängert nicht. Angebote für ihn abzulehnen, verärgert ihn weiter.'
          : role === 'stamm'
            ? 'Erwartet, regelmäßig von Beginn an zu spielen.'
            : role === 'rotation'
              ? 'Möchte regelmäßig Einsatzzeit bekommen.'
              : 'Freut sich über jeden Einsatz.'}
        {promise ? ' Du hast ihm eine Chance versprochen.' : ''}
      </p>
    </div>
  )
}

/** Rollen eines Spielers im eigenen Verein (Vorgabe oder automatisch) */
function ownRoles(game: GameState, p: Player): string[] {
  if (p.teamId !== game.userTeamId) return []
  const team = game.teams.find((t) => t.id === game.userTeamId)!
  const squad = Object.values(game.players).filter((x) => x.teamId === team.id)
  const starters = team.lineup.map((id) => (id ? game.players[id] : undefined)).filter((x): x is Player => !!x && x.teamId === team.id)
  const roles = resolveRoles(team.roles, starters, squad)
  return ROLE_KEYS.filter((k) => roles[k] === p.id).map((k) => ROLE_LABEL[k])
}

/** Scout schicken bzw. Stand des Auftrags */
function ScoutBox({ game, player, pendingAt }: { game: GameState; player: Player; pendingAt?: number }) {
  const scout = useGame((s) => s.scout)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  if (pendingAt !== undefined) {
    const left = Math.max(0, pendingAt - game.season.played)
    return (
      <p className="mt-2 text-sm text-mut">
        Ein Scout beobachtet den Spieler – Bericht {left === 0 || game.seasonEnded ? 'zur neuen Saison' : `in ${left} ${left === 1 ? 'Spieltag' : 'Spieltagen'}`}.
      </p>
    )
  }
  const blocker = scoutBlocker(game, player)
  return (
    <div className="mt-2 grid gap-2">
      <p className="text-xs text-mut">Das Potenzial fremder Spieler ist nur geschätzt. Ein Scout-Bericht verrät den genauen Wert.</p>
      <Button variant="ghost" disabled={!!blocker} onClick={() => setFb(scout(player.id))}>
        Scout schicken · {formatMoney(scoutFee(game))}
      </Button>
      {blocker && !fb && <p className="text-xs text-mut">{blocker}</p>}
      <Feedback fb={fb} />
    </div>
  )
}

/** Saisons mit Einsätzen, die laufende eingeschlossen */
function Career({ game, player }: { game: GameState; player: Player }) {
  const rows = careerRows(game, player)
  if (rows.length === 0 || (rows.length === 1 && rows[0].current)) return null
  const sum = rows.reduce((t, r) => ({ apps: t.apps + r.apps, goals: t.goals + r.goals, assists: t.assists + r.assists }), { apps: 0, goals: 0, assists: 0 })
  // Notenschnitt über alle Saisons, nach Einsätzen gewichtet
  const graded = rows.filter((r) => r.grade !== null)
  const gradedApps = graded.reduce((s, r) => s + r.apps, 0)
  const totalGrade = gradedApps > 0 ? graded.reduce((s, r) => s + r.grade! * r.apps, 0) / gradedApps : null
  return (
    <div>
      <div className="mb-1 text-xs text-mut">Karriere</div>
      <table className="w-full table-fixed border-collapse text-sm num">
        <thead>
          <tr className="text-left text-xs text-mut">
            <th className="w-[4.5rem] py-1 font-medium">Saison</th>
            <th className="py-1 font-medium">Verein</th>
            <th className="w-8 py-1 text-right font-medium">Sp</th>
            <th className="w-8 py-1 text-right font-medium">T</th>
            <th className="w-8 py-1 text-right font-medium">V</th>
            <th className="w-11 py-1 text-right font-medium">Ø</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              <td className="whitespace-nowrap py-1.5 pr-2">{r.season}</td>
              <td className="truncate py-1.5 pr-2">
                {r.team}
                {r.current && <span className="text-mut"> (läuft)</span>}
              </td>
              <td className="py-1.5 text-right">{r.apps}</td>
              <td className="py-1.5 text-right">{r.goals}</td>
              <td className="py-1.5 text-right">{r.assists}</td>
              <td className="py-1.5 text-right">{r.grade !== null ? <GradeText grade={r.grade} digits={2} /> : <span className="text-mut">–</span>}</td>
            </tr>
          ))}
          <tr className="border-t border-line font-semibold">
            <td className="py-1.5" colSpan={2}>
              Gesamt
            </td>
            <td className="py-1.5 text-right">{sum.apps}</td>
            <td className="py-1.5 text-right">{sum.goals}</td>
            <td className="py-1.5 text-right">{sum.assists}</td>
            <td className="py-1.5 text-right">{totalGrade !== null ? <GradeText grade={totalGrade} digits={2} /> : <span className="text-mut">–</span>}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-mut">{label}</dt>
      <dd className="font-semibold num">{children}</dd>
    </div>
  )
}

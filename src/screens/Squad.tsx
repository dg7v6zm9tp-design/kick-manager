import { useMemo, useState } from 'react'
import { PlayerAvatar } from '../components/Face'
import { NationTag } from '../components/IntlBits'
import { FavoriteMark, FitnessBar, FormMeter, GradeText, MoraleText, StatusTag } from '../components/PlayerBits'
import { PlayerSheet } from '../components/PlayerSheet'
import { BuyActions, SellActions } from '../components/TransferActions'
import { PreContractCard } from '../components/PreContractCard'
import { Button, Card, Title } from '../components/ui'
import { POSITION_ORDER } from '../data/formations'
import { fitnessOf } from '../engine/fitness'
import { fanFavorite } from '../engine/fans'
import { loanedOut, loanReport } from '../engine/loans'
import { averageGrade } from '../engine/grades'
import { positionGroup } from '../engine/lineup'
import { moraleOf, teamMorale } from '../engine/morale'
import { playerName, squadOf, teamById } from '../engine/season'
import { formatMoney } from '../engine/value'
import { youthSquad, youthTeam } from '../engine/youth'
import { useGame } from '../store/game'
import type { Player, PositionGroup } from '../types'
import { secondOf, secondSquad } from '../engine/second'

type SortKey = 'position' | 'strength' | 'potential' | 'form' | 'grade' | 'fitness' | 'morale' | 'age' | 'marketValue'
const SORTS: { id: SortKey; label: string }[] = [
  { id: 'position', label: 'Position' },
  { id: 'strength', label: 'Stärke' },
  { id: 'potential', label: 'Potenzial' },
  { id: 'form', label: 'Form' },
  { id: 'grade', label: 'Notenschnitt' },
  { id: 'fitness', label: 'Frische (Müde zuerst)' },
  { id: 'morale', label: 'Moral (Frust zuerst)' },
  { id: 'age', label: 'Alter' },
  { id: 'marketValue', label: 'Marktwert' },
]
const FILTERS: ('Alle' | PositionGroup)[] = ['Alle', 'Tor', 'Abwehr', 'Mittelfeld', 'Sturm']

export function sortPlayers(list: Player[], key: SortKey): Player[] {
  const byPos = (a: Player, b: Player) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position)
  return [...list].sort((a, b) => {
    switch (key) {
      case 'position':
        return byPos(a, b) || b.strength - a.strength
      case 'age':
        return a.age - b.age || b.strength - a.strength
      case 'grade':
        return (averageGrade(a.stats) ?? 9) - (averageGrade(b.stats) ?? 9) || b.strength - a.strength
      case 'fitness':
        return fitnessOf(a) - fitnessOf(b) || byPos(a, b)
      case 'morale':
        return moraleOf(a) - moraleOf(b) || byPos(a, b)
      default:
        return b[key] - a[key] || byPos(a, b)
    }
  })
}

export function Squad() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const youth = youthTeam(game)
  const youthCount = youthSquad(game).length
  const [sort, setSort] = useState<SortKey>('position')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Alle')
  const [openId, setOpenId] = useState<string | null>(null)
  const favoriteId = useMemo(() => fanFavorite(game)?.id, [game])
  const team = teamById(game, game.userTeamId)
  const squad = squadOf(game, team.id)
  const inXI = new Set(team.lineup)

  const list = useMemo(
    () => sortPlayers(filter === 'Alle' ? squad : squad.filter((p) => positionGroup(p.position) === filter), sort),
    [squad, filter, sort],
  )
  const totalValue = squad.reduce((s, p) => s + p.marketValue, 0)
  const avgAge = squad.reduce((s, p) => s + p.age, 0) / Math.max(1, squad.length)
  const mood = teamMorale(game, team.id)
  const lent = useMemo(() => sortPlayers(loanedOut(game), 'position'), [game])
  const open = openId ? game.players[openId] : null

  return (
    <div className="grid gap-4">
      <Card className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Title>Kader</Title>
          <p className="text-sm text-mut num">
            {squad.length} Spieler · Ø {avgAge.toFixed(1)} Jahre · Wert {formatMoney(totalValue)}
          </p>
          <p className="text-sm text-mut">
            Stimmung: <MoraleText morale={mood} />
          </p>
        </div>
        <label className="min-w-0 max-w-full text-sm">
          <span className="sr-only">Sortieren nach</span>
          <select
            id="squad-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="min-h-11 max-w-full rounded-xl border border-line bg-panel2 px-3 text-base"
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                Sortiert nach {s.label}
              </option>
            ))}
          </select>
        </label>
      </Card>

      <PreContractCard game={game} onOpen={setOpenId} />

      {youth && (
        <Button variant="ghost" onClick={() => go('jugend')} className="justify-between">
          <span>Jugend U15–U19 · {youthCount} Talente</span>
          <span aria-hidden>→</span>
        </Button>
      )}
      {!game.gameOver && (
        <Button variant="ghost" onClick={() => go('u23')} className="justify-between">
          <span>{secondOf(game) ? `Zweite Mannschaft U23 · ${secondSquad(game).length} Spieler` : 'Zweite Mannschaft (U23) gründen'}</span>
          <span aria-hidden>→</span>
        </Button>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter nach Mannschaftsteil">
        {FILTERS.map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${filter === f ? 'bg-club text-club-ink' : 'bg-panel text-mut hover:text-ink'}`}
          >
            {f}
          </button>
        ))}
      </div>

      <Card className="p-2">
        <div className="hidden grid-cols-[2.75rem_minmax(0,1fr)_4rem_4rem_3.5rem_3.5rem_3.5rem_6rem] gap-2 px-2 pb-2 text-xs text-mut sm:grid">
          <span>Pos</span>
          <span>Name</span>
          <span className="text-center">Stärke</span>
          <span className="text-center">Form</span>
          <span className="text-center">Ø Note</span>
          <span className="text-center">Moral</span>
          <span className="text-center">Alter</span>
          <span className="text-right">Marktwert</span>
        </div>
        <ul className="grid gap-1">
          {list.map((p) => {
            const avg = averageGrade(p.stats)
            return (
            <li key={p.id}>
              <button
                onClick={() => setOpenId(p.id)}
                className="grid w-full grid-cols-[2.75rem_minmax(0,1fr)_3rem] items-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-panel2 sm:grid-cols-[2.75rem_minmax(0,1fr)_4rem_4rem_3.5rem_3.5rem_3.5rem_6rem]"
              >
                <PlayerAvatar player={p} />
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold">{playerName(p)}</span>
                    {p.id === favoriteId && <FavoriteMark />}
                    {inXI.has(p.id) && <span className="size-2 shrink-0 rounded-full bg-club" title="in der Startelf" />}
                    <NationTag player={p} />
                    <StatusTag p={p} />
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs text-mut sm:hidden num">
                    <span>
                      {p.age} J. · Pot. {p.potential} · {formatMoney(p.marketValue)}
                    </span>
                    <FormMeter form={p.form} />
                    {avg !== null && (
                      <span>
                        Ø <GradeText grade={avg} digits={2} />
                      </span>
                    )}
                    <span>
                      Moral <MoraleText morale={moraleOf(p)} short />
                    </span>
                  </span>
                </span>
                <span className="grid justify-items-center gap-1">
                  <span className="font-display text-2xl font-bold leading-none num">{p.strength}</span>
                  <FitnessBar fitness={fitnessOf(p)} className="w-9" />
                </span>
                <span className="hidden justify-center sm:flex">
                  <FormMeter form={p.form} />
                </span>
                <span className="hidden text-center sm:block">{avg !== null ? <GradeText grade={avg} digits={2} /> : <span className="text-mut">–</span>}</span>
                <span className="hidden text-center num sm:block">
                  <MoraleText morale={moraleOf(p)} short />
                </span>
                <span className="hidden text-center num sm:block">
                  {p.age}
                  <span className="block text-[11px] text-mut">Pot. {p.potential}</span>
                </span>
                <span className="hidden text-right text-sm num sm:block">{formatMoney(p.marketValue)}</span>
              </button>
            </li>
            )
          })}
        </ul>
      </Card>

      {lent.length > 0 && (
        <Card className="p-2">
          <h2 className="px-2 pt-1 font-display text-lg font-bold">Verliehen ({lent.length})</h2>
          <p className="px-2 pb-2 text-xs text-mut">Bis zum Saisonende – danach kehren sie zurück.</p>
          <ul className="grid gap-1">
            {lent.map((p) => {
              const club = p.teamId ? teamById(game, p.teamId) : undefined
              const report = game.season.played > (p.loan?.season === game.season.number ? p.loan.matchday : 0) ? loanReport(game, p) : null
              return (
                <li key={p.id}>
                  <button onClick={() => setOpenId(p.id)} className="grid w-full grid-cols-[2.75rem_minmax(0,1fr)_3rem] items-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-panel2">
                    <PlayerAvatar player={p} />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{playerName(p)}</span>
                      <span className="block truncate text-xs text-mut">
                        {club?.name ?? 'vereinslos'}
                        {report ? ` · ${report.role}, ${report.estimated ? 'etwa ' : ''}${report.apps} Einsätze` : ''}
                      </span>
                    </span>
                    <span className="text-center font-display text-2xl font-bold leading-none num">{p.strength}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      {open && <PlayerSheet player={open} onClose={() => setOpenId(null)} actions={
            open.teamId === game.userTeamId || open.loan?.fromId === game.userTeamId ? <SellActions game={game} player={open} /> : <BuyActions game={game} player={open} />
          } />}
    </div>
  )
}

import { useState } from 'react'
import { Crest } from '../components/Crest'
import { PersonFace } from '../components/Face'
import { IconTable } from '../components/Icons'
import { PosBadge } from '../components/PlayerBits'
import { PlayerSheet } from '../components/PlayerSheet'
import { Button, Card, Empty, Stat, Tabs, Title } from '../components/ui'
import { clubLegends, clubPromotions, clubSeasons, clubTrophies, museumFacts, spanLabel, type LegendRow, type Trophy } from '../engine/museum'
import { teamById } from '../engine/query'
import { honorRoll, type HonorRow } from '../engine/graduates'
import { seasonLabel } from '../engine/game'
import { formatMoney } from '../engine/value'
import { useGame } from '../store/game'
import type { GameState, Team } from '../types'

const KIND_LABEL: Record<Trophy['kind'], string> = { meister: 'Meister', pokal: 'Pokalsieger', europa: 'Europapokalsieger' }

/** Titel, Aufstiege, Legenden und Chronik des eigenen Vereins */
export function Museum() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const team = teamById(game, game.userTeamId)
  const facts = museumFacts(game, team.id)
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="grid gap-4 md:col-span-2">
        <div className="flex items-center gap-3">
          <Crest team={team} size={56} />
          <div className="min-w-0">
            <Title>Vereinsmuseum</Title>
            <p className="truncate text-sm text-mut">{team.name}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Saisons mit dir" value={facts.seasons} />
          <Stat label="Titel" value={facts.titles} />
          <Stat label="Aufstiege" value={facts.promotions} />
          <Stat label="Höchste Spielklasse" value={<span className="block text-xl leading-tight">{facts.highest?.league ?? '–'}</span>} />
        </div>
        <Button variant="ghost" onClick={() => go('chronik')}>
          Vereinschronik: alle Meilensteine als Zeitstrahl
        </Button>
      </Card>
      <div className="grid content-start gap-4">
        <TrophyCard game={game} team={team} />
        <PromotionCard game={game} team={team} />
      </div>
      <div className="grid content-start gap-4">
        <LegendCard game={game} team={team} />
        <HonorCard game={game} team={team} />
        <ChronicleCard game={game} team={team} />
      </div>
    </div>
  )
}

function TrophyCard({ game, team }: { game: GameState; team: Team }) {
  const trophies = clubTrophies(game, team.id)
  return (
    <Card className="grid content-start gap-3">
      <Title>Trophäenschrank</Title>
      {trophies.length === 0 ? (
        <p className="text-sm text-mut">Noch kein Titel. Meisterschaften, Pokalsiege und Europapokale unter deiner Führung landen hier.</p>
      ) : (
        <ul className="grid gap-2">
          {trophies.map((t) => (
            <li key={`${t.kind}-${t.name}`} className="flex items-center gap-3 rounded-xl bg-panel2 p-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-draw/15 text-draw">
                <IconTable className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {t.seasons.length > 1 && <span className="num">{t.seasons.length}× </span>}
                  {t.name}
                </span>
                <span className="block text-xs text-mut num">
                  {KIND_LABEL[t.kind]} {t.seasons.join(', ')}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function PromotionCard({ game, team }: { game: GameState; team: Team }) {
  const promos = clubPromotions(game, team.id)
  return (
    <Card className="grid content-start gap-3">
      <Title>Aufstiege</Title>
      {promos.length === 0 ? (
        <p className="text-sm text-mut">Noch kein Aufstieg mit {team.shortName}.</p>
      ) : (
        <ol className="grid gap-1">
          {[...promos].reverse().map((p) => (
            <li key={p.season} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2 border-t border-line py-2 text-sm first:border-t-0">
              <span className="text-mut num">{p.season}</span>
              <span className="min-w-0">
                <span className="block">
                  {p.to ? (
                    <>
                      In die <b>{p.to}</b>
                    </>
                  ) : (
                    <>
                      Aus der <b>{p.from}</b>
                    </>
                  )}
                </span>
                <span className="block text-xs text-mut num">
                  {p.place}. Platz{p.to ? ` in der ${p.from}` : ''}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

type LegendTab = 'apps' | 'goals'

function LegendCard({ game, team }: { game: GameState; team: Team }) {
  const [tab, setTab] = useState<LegendTab>('apps')
  const [openId, setOpenId] = useState<string | null>(null)
  const legends = clubLegends(game, team.id)
  const list = legends[tab]
  const open = openId ? game.players[openId] : undefined
  return (
    <Card className="grid content-start gap-3">
      <Title>Vereinslegenden</Title>
      <Tabs
        inset
        value={tab}
        onChange={setTab}
        options={[
          { id: 'apps', label: 'Einsätze' },
          { id: 'goals', label: 'Tore' },
        ]}
      />
      {list.length === 0 ? (
        <Empty>{tab === 'apps' ? 'Nach dem ersten Ligaspiel stehen hier die Rekordspieler.' : 'Noch kein Tor für den Verein.'}</Empty>
      ) : (
        <ol className="grid gap-1">
          {list.map((l, i) => (
            <LegendItem key={l.id} legend={l} rank={i + 1} team={team} value={tab === 'apps' ? l.apps : l.goals} sub={tab === 'apps' ? `${l.goals} Tore` : `${l.apps} Spiele`} onOpen={game.players[l.id] ? () => setOpenId(l.id) : undefined} />
          ))}
        </ol>
      )}
      <p className="text-xs text-mut">Ligaspiele seit Spielbeginn, die laufende Saison eingerechnet. Wer seine Karriere beendet, bleibt hier verewigt.</p>
      {open && <PlayerSheet player={open} onClose={() => setOpenId(null)} />}
    </Card>
  )
}

function LegendItem({ legend: l, rank, team, value, sub, onOpen }: { legend: LegendRow; rank: number; team: Team; value: number; sub: string; onOpen?: () => void }) {
  const body = (
    <>
      <span className="w-5 shrink-0 text-right text-xs text-mut num">{rank}.</span>
      <PersonFace person={l} colors={team.colors} size={36} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">
            {l.firstName} {l.lastName}
          </span>
          {l.active && <span className="shrink-0 rounded bg-line px-1.5 py-0.5 text-[11px] font-semibold text-ink">aktiv</span>}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-mut num">
          <PosBadge pos={l.position} small />
          {spanLabel(l.from, l.to)} · {sub}
        </span>
      </span>
      <span className="font-display text-2xl font-bold num">{value}</span>
    </>
  )
  return (
    <li>
      {onOpen ? (
        <button onClick={onOpen} className="flex w-full items-center gap-2 rounded-xl px-1 py-1.5 text-left hover:bg-panel2">
          {body}
        </button>
      ) : (
        <div className="flex items-center gap-2 px-1 py-1.5">{body}</div>
      )}
    </li>
  )
}

/** Ehrentafel: Spieler aus der eigenen Jugend */
function HonorCard({ game, team }: { game: GameState; team: Team }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const rows = honorRoll(game, team.id)
  const shown = all ? rows : rows.slice(0, 8)
  const open = openId ? game.players[openId] : undefined
  return (
    <Card className="grid content-start gap-3">
      <Title>Ehrentafel Eigengewächse</Title>
      {rows.length === 0 ? (
        <Empty>Wer aus der eigenen Jugend in den Kader aufrückt, bekommt hier einen Platz.</Empty>
      ) : (
        <ol className="grid gap-1">
          {shown.map((r) => (
            <HonorItem key={r.id} row={r} team={team} onOpen={game.players[r.id] ? () => setOpenId(r.id) : undefined} />
          ))}
        </ol>
      )}
      {rows.length > 8 && (
        <button className="justify-self-start text-sm font-semibold text-club" onClick={() => setAll(!all)}>
          {all ? 'Weniger zeigen' : `Alle ${rows.length} zeigen`}
        </button>
      )}
      <p className="text-xs text-mut">Sortiert nach Höchststärke. Einsätze und Tore zählen für den Verein, die laufende Saison eingerechnet.</p>
      {open && <PlayerSheet player={open} onClose={() => setOpenId(null)} />}
    </Card>
  )
}

function honorStatus(r: HonorRow): string {
  if (r.active) return 'im Kader'
  if (r.sold) {
    const sale = `verkauft an ${r.sold.to} (${formatMoney(r.sold.fee)})`
    if (r.resale) return `${sale}, weiterverkauft – Anteil ${formatMoney(r.resale.share)}`
    return r.sellOn ? `${sale} · ${Math.round(r.sellOn * 100)} % vom Weiterverkauf` : sale
  }
  if (r.retired) return 'Karriere beendet'
  if (r.club) return r.club === 'vereinslos' ? 'vereinslos' : `jetzt bei ${r.club}`
  return 'hat den Verein verlassen'
}

function HonorItem({ row: r, team, onOpen }: { row: HonorRow; team: Team; onOpen?: () => void }) {
  const body = (
    <>
      <PersonFace person={r} colors={team.colors} size={36} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">
            {r.firstName} {r.lastName}
          </span>
          {r.active && <span className="shrink-0 rounded bg-line px-1.5 py-0.5 text-[11px] font-semibold text-ink">aktiv</span>}
        </span>
        <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-mut num">
          <PosBadge pos={r.position} small />
          {r.season > 0 ? `aufgerückt ${seasonLabel(r.season)}` : 'aus der Jugend'} · {r.apps} Spiele · {r.goals} Tore
          {r.caps ? ` · ${r.caps} Länderspiele` : ''}
        </span>
        <span className="block truncate text-xs text-mut">{honorStatus(r)}</span>
      </span>
      <span className="text-right">
        <span className="block font-display text-2xl font-bold leading-none num">{r.peak}</span>
        <span className="block text-[11px] text-mut">Bestwert</span>
      </span>
    </>
  )
  return (
    <li>
      {onOpen ? (
        <button onClick={onOpen} className="flex w-full items-center gap-2 rounded-xl px-1 py-1.5 text-left hover:bg-panel2">
          {body}
        </button>
      ) : (
        <div className="flex items-center gap-2 px-1 py-1.5">{body}</div>
      )}
    </li>
  )
}

function ChronicleCard({ game, team }: { game: GameState; team: Team }) {
  const seasons = clubSeasons(game, team.id)
  return (
    <Card className="grid content-start gap-2">
      <Title>Saisonbilanzen</Title>
      {seasons.length === 0 ? (
        <p className="text-sm text-mut">Die Chronik beginnt mit dem ersten Saisonende.</p>
      ) : (
        <table className="w-full table-fixed border-collapse text-sm num">
          <thead>
            <tr className="text-left text-xs text-mut">
              <th className="w-[4.5rem] py-1 font-medium">Saison</th>
              <th className="py-1 font-medium">Liga</th>
              <th className="w-10 py-1 text-right font-medium">Pl.</th>
              <th className="w-[5.25rem] py-1 text-right font-medium">
                <span className="sr-only">Ergebnis</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {[...seasons].reverse().map((h) => {
              const badge = h.dismissed
                ? { text: 'entlassen', cls: 'bg-loss/20 text-loss' }
                : h.place === 1
                  ? { text: 'Meister', cls: 'bg-draw/20 text-draw' }
                  : h.move === 'auf'
                    ? { text: 'Aufstieg', cls: 'bg-win/20 text-win' }
                    : h.move === 'ab'
                      ? { text: 'Abstieg', cls: 'bg-loss/20 text-loss' }
                      : null
              return (
                <tr key={h.season} className="border-t border-line">
                  <td className="py-1.5">{h.label}</td>
                  <td className="break-words py-1.5 pr-2 leading-snug">{h.league}</td>
                  <td className="py-1.5 text-right">{h.place}.</td>
                  <td className="py-1.5 text-right">{badge && <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>{badge.text}</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </Card>
  )
}

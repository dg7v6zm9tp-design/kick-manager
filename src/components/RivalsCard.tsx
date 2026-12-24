import { derbyRecord, derbyRecords, INTENSITY_LABEL, recordText, rivalsOf, type Derby } from '../engine/rivals'
import { leagueById } from '../engine/query'
import type { GameState } from '../types'
import { Crest } from './Crest'
import { Card, Title } from './ui'

/** Stärke einer Rivalität: Punkte und Text, nicht nur Farbe */
export function DerbyHeat({ derby, light = false }: { derby: Derby; light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${light ? 'text-white/85' : 'text-mut'}`}>
      <span aria-hidden className="tracking-tighter">
        {'●'.repeat(derby.intensity)}
        <span className="opacity-30">{'●'.repeat(3 - derby.intensity)}</span>
      </span>
      {INTENSITY_LABEL[derby.intensity]}
    </span>
  )
}

/** Feste Rivalen des eigenen Vereins mit Derbybilanz */
export function RivalsCard({ game }: { game: GameState }) {
  const rivals = rivalsOf(game, game.userTeamId, 6)
  const known = new Set(rivals.map((r) => r.team.id))
  // frühere Derbygegner, die nicht mehr unter den ersten sechs stehen
  const others = derbyRecords(game).filter((r) => !known.has(r.opponent.id))
  const s = game.stats
  return (
    <Card className="grid content-start gap-3">
      <Title>Rivalen</Title>
      {rivals.length === 0 ? (
        <p className="text-sm text-mut">Kein Verein in der Nähe gilt als Rivale. Lokalderbys gibt es mit Nachbarorten, Stadtderbys mit Vereinen derselben Stadt.</p>
      ) : (
        <ul className="grid gap-2">
          {rivals.map(({ team, derby, sameLeague }) => {
            const r = derbyRecord(game, game.userTeamId, team.id)
            const league = leagueById(game, team.leagueId)
            return (
              <li key={team.id} className="flex items-center gap-3 rounded-xl bg-panel2 p-2.5">
                <Crest team={team} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="truncate font-semibold">{team.shortName}</span>
                    <DerbyHeat derby={derby} />
                  </div>
                  <div className="text-xs text-mut">
                    {derby.name} · {sameLeague ? 'diese Saison in deiner Liga' : (league?.name ?? 'andere Liga')}
                  </div>
                  {r && (
                    <div className="text-xs num">
                      Bilanz {recordText(r)} · Tore {r.goalsFor}:{r.goalsAgainst}
                      {r.last ? ` · zuletzt ${r.last.own}:${r.last.opp}` : ''}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {others.length > 0 && (
        <div>
          <div className="mb-1 text-xs text-mut">Weitere Derbygegner</div>
          <ul className="grid gap-1 text-sm">
            {others.map(({ opponent, record }) => (
              <li key={opponent.id} className="flex justify-between gap-2">
                <span className="truncate">{opponent.shortName}</span>
                <span className="shrink-0 text-xs num">{recordText(record)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-mut">
        Derbys ziehen mehr Zuschauer, die Fans reagieren stärker auf Sieg und Niederlage, und der Vorstand schaut genauer hin.
        {s.derbies ? ` Bisher ${s.derbies} ${s.derbies === 1 ? 'Derby' : 'Derbys'}, ${s.derbyWins ?? 0} gewonnen.` : ''}
      </p>
    </Card>
  )
}

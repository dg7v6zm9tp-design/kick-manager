import { cupStatus, scorerText, seasonCups, winnerOf, youthTicker } from '../engine/youthcups'
import type { GameState, YouthCup, YouthCupMatch } from '../types'
import { Card, Empty, Title } from './ui'

/** Pokale und Endrunden der eigenen Jugend: laufende Saison, dazu Endrunden der Vorsaison */
export function YouthCupsView({ game }: { game: GameState }) {
  // laufende Saison, dazu die Endrunden der Vorsaison
  const shown = [...seasonCups(game), ...seasonCups(game, game.season.number - 1).filter((c) => c.kind === 'endrunde')]
  if (shown.length === 0) {
    return (
      <Card>
        <Empty>Der Junioren-Pokal der U19 beginnt mit der nächsten Saison.</Empty>
      </Card>
    )
  }
  return (
    <>
      {shown.map((c) => (
        <CupCard key={c.id} game={game} cup={c} />
      ))}
      <p className="px-1 text-xs text-mut">
        Die U19 spielt jede Saison den Junioren-Pokal. Die ersten zwei der U19- und der U17-Liga spielen nach dem letzten Spieltag die Endrunde um die
        Meisterschaft. Im Junioren-Meisterpokal spielt die U19, wenn die Profis im Meisterpokal stehen oder die U19 deutscher Meister ist.
      </p>
    </>
  )
}

function CupCard({ game, cup }: { game: GameState; cup: YouthCup }) {
  const st = cupStatus(cup)
  const own = cup.teams.find((t) => t.own)?.id
  const name = (id: string) => cup.teams.find((t) => t.id === id)?.name ?? '–'
  const ownMatches = cup.rounds
    .map((r) => ({ round: r, m: r.matches.find((x) => x.a === own || x.b === own) }))
    .filter((x): x is { round: (typeof cup.rounds)[number]; m: YouthCupMatch } => !!x.m && x.m.ga !== undefined)
  const prev = cup.season !== game.season.number
  return (
    <Card className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <Title>{cup.name}</Title>
        <span className="text-xs text-mut">
          {cup.group}
          {prev ? ' · Vorsaison' : ''}
        </span>
      </div>
      <p className={`text-sm font-semibold ${st.won ? 'text-win' : st.out ? 'text-mut' : ''}`}>
        {st.won ? '🏆 ' : st.out ? '✗ ' : '▶ '}
        {st.text}
        {st.next ? ` – nächster Gegner ${st.next.opponent} (nach dem ${st.next.at}. Spieltag)` : ''}
      </p>
      {ownMatches.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {ownMatches.map(({ round, m }) => {
            const home = m.a === own
            const won = winnerOf(m) === own
            const goals = home ? [m.ga!, m.gb!] : [m.gb!, m.ga!]
            const pens = m.pens ? (home ? m.pens : [m.pens[1], m.pens[0]]) : null
            const scorers = scorerText(game, m.events ?? [], home)
            return (
              <li key={round.name} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-2 rounded-lg bg-panel2 px-2 py-1.5">
                <span className="text-xs text-mut">{round.name}</span>
                <span className="min-w-0">
                  <span className="block truncate">{name(home ? m.b : m.a)}</span>
                  {scorers && <span className="block truncate text-xs text-mut">Tore: {scorers}</span>}
                </span>
                <span className={`font-semibold num ${won ? 'text-win' : 'text-loss'}`}>
                  {won ? 'S' : 'N'} {goals[0]}:{goals[1]}
                  {pens ? ` i. E. ${pens[0]}:${pens[1]}` : ''}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {cup.winnerId && !st.won && <p className="text-xs text-mut">Sieger: {name(cup.winnerId)}</p>}
    </Card>
  )
}

/** Jugendticker für die Übersicht: die neuesten Spiele der eigenen Jahrgänge */
export function YouthTickerCard({ game, onOpen }: { game: GameState; onOpen: () => void }) {
  const lines = youthTicker(game)
  if (lines.length === 0) return null
  const fresh = lines.some((l) => l.fresh)
  const shown = fresh ? lines.filter((l) => l.fresh) : lines
  return (
    <Card className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <Title>{fresh ? 'Jugend an diesem Spieltag' : 'Jugend – letzte Spiele'}</Title>
        <button className="text-sm font-semibold text-club" onClick={onOpen}>
          Zur Jugend
        </button>
      </div>
      <ul className="grid gap-1 text-sm">
        {shown.map((l, i) => {
          const res = l.goalsFor > l.goalsAgainst || (l.pens && l.pens[0] > l.pens[1]) ? 'S' : l.goalsFor < l.goalsAgainst || l.pens ? 'N' : 'U'
          const tone = res === 'S' ? 'text-win' : res === 'N' ? 'text-loss' : 'text-draw'
          return (
            <li key={i} className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-baseline gap-2">
              <span className="text-xs font-semibold text-mut">{l.group}</span>
              <span className="min-w-0">
                <span className="block truncate">
                  {l.home ? 'gegen' : 'bei'} {l.opponent}
                </span>
                <span className="block truncate text-xs text-mut">
                  {l.comp}
                  {l.scorers ? ` · Tore: ${l.scorers}` : ''}
                </span>
              </span>
              <span className={`font-semibold num ${tone}`}>
                {res} {l.goalsFor}:{l.goalsAgainst}
                {l.pens ? ` i. E.` : ''}
              </span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

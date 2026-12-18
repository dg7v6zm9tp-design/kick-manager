import { useState } from 'react'
import { POSITION_ORDER } from '../data/formations'
import { AVERAGE_GRADE } from '../engine/grades'
import type { GameState, Match, Position, Team } from '../types'
import { GradeText, PosBadge, Sheet } from './PlayerBits'
import { Tabs } from './ui'

/** Ein Spieler im Notenbericht; grade null = zu kurz eingesetzt */
export interface GradeEntry {
  id: string
  name: string
  position: Position
  grade: number | null
  /** z. B. "ab 63." oder "bis 70." */
  note?: string
}

export function sortGradeEntries(list: GradeEntry[]): GradeEntry[] {
  return [...list].sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position))
}

/** Noten beider Mannschaften, umschaltbar; die eigene zuerst */
export function MatchGrades({
  home,
  away,
  homeEntries,
  awayEntries,
  userTeamId,
}: {
  home: Team
  away: Team
  homeEntries: GradeEntry[]
  awayEntries: GradeEntry[]
  userTeamId: string
}) {
  const [side, setSide] = useState<'home' | 'away'>(away.id === userTeamId ? 'away' : 'home')
  const entries = side === 'home' ? homeEntries : awayEntries
  const graded = entries.filter((e) => e.grade !== null)
  const avg = graded.length > 0 ? graded.reduce((s, e) => s + e.grade!, 0) / graded.length : null
  return (
    <div className="grid gap-2">
      <Tabs
        value={side}
        onChange={setSide}
        options={[
          { id: 'home', label: home.shortName },
          { id: 'away', label: away.shortName },
        ]}
      />
      <ul className="grid gap-1">
        {entries.map((e) => (
          <li key={e.id} className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-panel2 px-2 py-1.5">
            <PosBadge pos={e.position} />
            <span className="min-w-0 truncate">
              {e.name}
              {e.note && <span className="ml-1 text-xs text-mut num">{e.note}</span>}
            </span>
            {e.grade !== null ? (
              <GradeText grade={e.grade} className="font-display text-xl font-bold" />
            ) : (
              <span className="text-xs text-mut" title="unter 30 Minuten eingesetzt">
                o. B.
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-mut">
        {avg !== null && (
          <>
            Mannschaftsschnitt <GradeText grade={avg} digits={2} />.{' '}
          </>
        )}
        Noten von 1 (sehr gut) bis 6 (ungenügend), Schnitt der Liga {AVERAGE_GRADE.toLocaleString('de-DE')}. „o. B.“: unter 30 Minuten, ohne Bewertung.
      </p>
    </div>
  )
}

/** Notenbericht eines gespeicherten Ligaspiels (Spieler beider Vereine, soweit noch im Spielstand) */
export function MatchReportSheet({ game, match, onClose }: { game: GameState; match: Match; onClose: () => void }) {
  const home = game.teams.find((t) => t.id === match.homeId)!
  const away = game.teams.find((t) => t.id === match.awayId)!
  const r = match.result!
  const goals = new Map<string, number>()
  for (const e of r.events ?? []) if (e.type === 'goal' && e.playerId) goals.set(e.playerId, (goals.get(e.playerId) ?? 0) + 1)
  const entries = (teamId: string): GradeEntry[] =>
    sortGradeEntries(
      Object.entries(r.grades ?? {})
        .map(([id, grade]) => ({ p: game.players[id], grade }))
        .filter(({ p }) => p && p.teamId === teamId)
        .map(({ p, grade }) => {
          const n = goals.get(p.id) ?? 0
          return { id: p.id, name: `${p.firstName[0]}. ${p.lastName}`, position: p.position, grade, note: n === 0 ? undefined : n === 1 ? '1 Tor' : `${n} Tore` }
        }),
    )
  return (
    <Sheet
      onClose={onClose}
      title={
        <>
          <div className="text-sm text-mut">{match.matchday}. Spieltag · Noten</div>
          <h3 className="mt-1 font-display text-2xl font-bold leading-tight num">
            {home.shortName} {r.homeGoals}:{r.awayGoals} {away.shortName}
          </h3>
        </>
      }
    >
      <MatchGrades home={home} away={away} homeEntries={entries(home.id)} awayEntries={entries(away.id)} userTeamId={game.userTeamId} />
    </Sheet>
  )
}

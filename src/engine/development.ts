// Spielerentwicklung: Werte des eigenen Kaders und der U19 nach jedem Ligaspieltag der
// laufenden Saison (Player.dev, Spieltag 0 = Saisonstart nach der Sommerentwicklung).
// Daraus der Verlauf je Spieler, die Übersicht der Saison und die Sommerentwicklung
// (Saisonende laut Player.growth bis zum Saisonstart).
import type { DevPoint, GameState, Player } from '../types'
import { squadOf, userLeague } from './query'
import { matchNote, userMatch, type PlayerTrendKind, type Trend, type TrendPoint } from './trends'
import { youthSquad } from './youth'

export const PLAYER_TREND_LABEL: Record<PlayerTrendKind, string> = {
  staerke: 'Stärke',
  marktwert: 'Marktwert',
  form: 'Form',
  moral: 'Moral',
  note: 'Note',
}

/** Moral, unter der ein Spieler um die Freigabe bittet (src/engine/morale.ts) */
const WANTS_OUT = 25
/** Schnitt der Noten in der Engine */
const GRADE_MEAN = 3.5

function snapshot(p: Player, matchday: number, grade?: number): DevPoint {
  return [matchday, p.strength, p.marketValue, p.form, Math.round(p.morale ?? 60), grade ?? 0]
}

/** Spieler, deren Entwicklung mitgeschrieben wird: eigener Kader und U19 */
export function trackedPlayers(state: GameState): Player[] {
  return [...squadOf(state, state.userTeamId), ...youthSquad(state)]
}

/**
 * Werte nach einem Ligaspieltag festhalten (verändert state). Ein Eintrag für denselben
 * Spieltag wird ersetzt. Ohne Verein (entlassen) wird nichts geschrieben.
 */
export function recordDevelopment(state: GameState, matchday: number, grades?: Record<string, number>): void {
  if (state.gameOver) return
  for (const p of trackedPlayers(state)) {
    const list = (p.dev ??= [])
    const point = snapshot(p, matchday, grades?.[p.id])
    const i = list.findIndex((x) => x[0] === matchday)
    if (i >= 0) {
      // Note eines früheren Eintrags am selben Spieltag behalten
      if (point[5] === 0) point[5] = list[i][5]
      list[i] = point
    } else {
      list.push(point)
      list.sort((a, b) => a[0] - b[0])
    }
  }
}

/** Zum Saisonstart: alte Verläufe löschen, Startwerte festhalten (verändert state) */
export function resetDevelopment(state: GameState): void {
  for (const p of Object.values(state.players)) if (p.dev) delete p.dev
  recordDevelopment(state, 0)
}

/** Verlauf eines Spielers für das Diagramm */
export function playerTrend(state: GameState, p: Player, kind: PlayerTrendKind): Trend {
  const dev = p.dev ?? []
  const rounds = userLeague(state).matchdays.length
  const note = (md: number) => (md === 0 ? 'Saisonstart' : (matchNote(state, userMatch(state, md)) ?? 'spielfrei'))
  const base = { kind, label: PLAYER_TREND_LABEL[kind], rounds }
  const series = (idx: number): TrendPoint[] => dev.map((d) => ({ matchday: d[0], value: d[idx], note: note(d[0]) }))
  const startRef = (pts: TrendPoint[]) => (pts.length > 1 ? { value: pts[0].value, label: pts[0].matchday === 0 ? 'Saisonstart' : `ab Spieltag ${pts[0].matchday}` } : undefined)
  if (kind === 'staerke') {
    const points = series(1)
    const values = points.map((x) => x.value)
    return { ...base, points, reference: startRef(points), domain: [Math.min(...values, p.strength), Math.max(...values, p.strength)] }
  }
  if (kind === 'marktwert') {
    const points = series(2)
    const values = points.map((x) => x.value)
    return { ...base, points, reference: startRef(points), domain: [0, Math.max(...values, p.marketValue)] }
  }
  if (kind === 'form') return { ...base, points: series(3), domain: [1, 10] }
  if (kind === 'moral') return { ...base, points: series(4), reference: { value: WANTS_OUT, label: 'Wechselwunsch' }, domain: [0, 100] }
  const points = dev.filter((d) => d[5] > 0).map((d) => ({ matchday: d[0], value: d[5], note: note(d[0]) }))
  return { ...base, points, reference: { value: GRADE_MEAN, label: 'Schnitt 3,5' }, domain: [1, 6], invert: true }
}

/** Welche Verläufe es für einen Spieler gibt */
export function playerTrendKinds(state: GameState, p: Player): PlayerTrendKind[] {
  const youth = youthSquad(state).some((y) => y.id === p.id)
  const kinds: PlayerTrendKind[] = ['staerke', 'marktwert']
  if (!youth) kinds.push('form', 'moral')
  if ((p.dev ?? []).some((d) => d[5] > 0)) kinds.push('note')
  return kinds
}

export interface DevRow {
  player: Player
  /** Spieltag des Startwerts (0 = Saisonstart, −1 = Ende der Vorsaison) */
  startMd: number
  from: { strength: number; value: number }
  to: { strength: number; value: number }
}

export const devDelta = (r: DevRow, metric: 'staerke' | 'marktwert') =>
  metric === 'staerke' ? r.to.strength - r.from.strength : r.to.value - r.from.value

function sortRows(rows: DevRow[]): DevRow[] {
  return rows.sort(
    (a, b) => devDelta(b, 'staerke') - devDelta(a, 'staerke') || devDelta(b, 'marktwert') - devDelta(a, 'marktwert') || b.to.strength - a.to.strength,
  )
}

/**
 * Entwicklung der laufenden Saison: erster Eintrag der Saison (Saisonstart oder später
 * dazugekommen) bis heute. Sortiert nach Stärkegewinn.
 */
export function seasonDevelopment(state: GameState, group: 'kader' | 'u19' = 'kader'): DevRow[] {
  const players = group === 'kader' ? squadOf(state, state.userTeamId) : youthSquad(state)
  return sortRows(
    players.map((p) => {
      const first = p.dev?.[0]
      return {
        player: p,
        startMd: first ? first[0] : state.season.played,
        from: first ? { strength: first[1], value: first[2] } : { strength: p.strength, value: p.marketValue },
        to: { strength: p.strength, value: p.marketValue },
      }
    }),
  )
}

/**
 * Sommerentwicklung: Stand am Ende der Vorsaison (Player.growth) bis zum Saisonstart.
 * Nur Spieler mit einem Eintrag der Vorsaison; neue Talente fehlen.
 */
export function summerDevelopment(state: GameState, group: 'kader' | 'u19' = 'kader'): DevRow[] {
  const players = group === 'kader' ? squadOf(state, state.userTeamId) : youthSquad(state)
  const prev = state.season.number - 1
  const rows: DevRow[] = []
  for (const p of players) {
    const g = p.growth?.find((x) => x[0] === prev)
    if (!g) continue
    const start = p.dev?.find((d) => d[0] === 0)
    rows.push({
      player: p,
      startMd: -1,
      from: { strength: g[1], value: g[2] },
      to: start ? { strength: start[1], value: start[2] } : { strength: p.strength, value: p.marketValue },
    })
  }
  return sortRows(rows)
}

export interface DevSummary {
  count: number
  avgFrom: number
  avgTo: number
  valueFrom: number
  valueTo: number
  up: number
  down: number
  best?: DevRow
  worst?: DevRow
}

/** Kennzahlen einer Übersicht: Ø Stärke, Marktwert gesamt, Auf- und Absteiger */
export function developmentSummary(rows: DevRow[]): DevSummary {
  const n = rows.length
  const sum = (f: (r: DevRow) => number) => rows.reduce((s, r) => s + f(r), 0)
  const deltas = rows.map((r) => devDelta(r, 'staerke'))
  const best = rows.reduce<DevRow | undefined>((b, r) => (devDelta(r, 'staerke') > 0 && (!b || devDelta(r, 'staerke') > devDelta(b, 'staerke')) ? r : b), undefined)
  const worst = rows.reduce<DevRow | undefined>((w, r) => (devDelta(r, 'staerke') < 0 && (!w || devDelta(r, 'staerke') < devDelta(w, 'staerke')) ? r : w), undefined)
  return {
    count: n,
    avgFrom: n ? sum((r) => r.from.strength) / n : 0,
    avgTo: n ? sum((r) => r.to.strength) / n : 0,
    valueFrom: sum((r) => r.from.value),
    valueTo: sum((r) => r.to.value),
    up: deltas.filter((d) => d > 0).length,
    down: deltas.filter((d) => d < 0).length,
    best,
    worst,
  }
}

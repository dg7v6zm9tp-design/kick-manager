// Verlaufsdiagramme der laufenden Saison: Tabellenplatz, Kontostand, Zuschauer und
// Fanstimmung je Ligaspieltag. Platz, Konto und Zuschauer werden aus Spielplan und
// Buchungen berechnet, nur die Stimmung wird mitgeschrieben (FanState.trend).
import type { GameState, Match } from '../types'
import { fansOf, PROTEST_START } from './fans'
import { teamById, userLeague } from './query'
import { leagueTable } from './table'

export type TrendKind = 'platz' | 'konto' | 'zuschauer' | 'stimmung'
/** Verläufe eines Spielers (src/engine/development.ts) */
export type PlayerTrendKind = 'staerke' | 'marktwert' | 'form' | 'moral' | 'note'

export interface TrendPoint {
  /** Ligaspieltag (0 = Saisonstart) */
  matchday: number
  value: number
  /** kurze Erklärung, z. B. "2:1 gegen Unterhaching" */
  note?: string
}

export interface Trend {
  /** 'kurs': Aktienkurs im Privatleben (src/engine/privatelife.ts) */
  kind: TrendKind | PlayerTrendKind | 'kurs'
  label: string
  points: TrendPoint[]
  /** gestrichelte Bezugslinie */
  reference?: { value: number; label: string }
  /** Wertebereich der Achse (Platz: 1 oben) */
  domain: [number, number]
  /** kleinere Werte sind besser und stehen oben */
  invert?: boolean
  /** Spieltage der Saison */
  rounds: number
}

export const TREND_LABEL: Record<TrendKind, string> = {
  platz: 'Tabellenplatz',
  konto: 'Kontostand',
  zuschauer: 'Zuschauer',
  stimmung: 'Fanstimmung',
}

/** Spiel des eigenen Vereins an einem Ligaspieltag */
export function userMatch(state: GameState, matchday: number): Match | undefined {
  return userLeague(state).matchdays[matchday - 1]?.find((m) => m.homeId === state.userTeamId || m.awayId === state.userTeamId)
}

/** "2:1 gegen X" bzw. "0:0 bei X" aus Sicht des eigenen Vereins */
export function matchNote(state: GameState, m: Match | undefined): string | undefined {
  if (!m?.result) return undefined
  const home = m.homeId === state.userTeamId
  const own = home ? m.result.homeGoals : m.result.awayGoals
  const opp = home ? m.result.awayGoals : m.result.homeGoals
  return `${own}:${opp} ${home ? 'gegen' : 'bei'} ${teamById(state, home ? m.awayId : m.homeId).shortName}`
}

/** Tabellenplatz nach jedem gespielten Ligaspieltag, Bezugslinie = Saisonziel */
export function placeTrend(state: GameState): Trend {
  const league = userLeague(state)
  const points: TrendPoint[] = []
  for (let md = 1; md <= league.played; md++) {
    const place = leagueTable(state, league, md).findIndex((r) => r.teamId === state.userTeamId) + 1
    points.push({ matchday: md, value: place, note: matchNote(state, userMatch(state, md)) ?? 'spielfrei' })
  }
  const target = state.season.objective.targetPlace
  const size = league.teamIds.length
  return {
    kind: 'platz',
    label: TREND_LABEL.platz,
    points,
    reference: target >= 1 && target <= size ? { value: target, label: `Ziel: Platz ${target}` } : undefined,
    domain: [1, size],
    invert: true,
    rounds: league.matchdays.length,
  }
}

/**
 * Kontostand nach jedem Ligaspieltag: aktueller Stand minus alle Buchungen der Saison,
 * die zu späteren Spieltagen gehören. Spieltag 0 = vor der ersten Buchung der Saison.
 */
export function balanceTrend(state: GameState): Trend {
  const league = userLeague(state)
  const season = state.season.number
  const balance = teamById(state, state.userTeamId).balance
  const entries = state.ledger.filter((e) => e.season === season)
  const net = new Map<number, number>()
  for (const e of entries) net.set(e.matchday, (net.get(e.matchday) ?? 0) + e.amount)
  const after = (md: number) => entries.filter((e) => e.matchday > md).reduce((s, e) => s + e.amount, 0)
  const points: TrendPoint[] = []
  for (let md = 0; md <= league.played; md++) {
    const change = net.get(md) ?? 0
    points.push({
      matchday: md,
      value: balance - after(md),
      note: md === 0 ? 'Saisonstart' : change === 0 ? 'keine Buchungen' : `${change > 0 ? '+' : '−'}${Math.abs(Math.round(change)).toLocaleString('de-DE')} € am Spieltag`,
    })
  }
  const values = points.map((p) => p.value)
  return {
    kind: 'konto',
    label: TREND_LABEL.konto,
    points,
    reference: points.length > 0 ? { value: points[0].value, label: 'Saisonstart' } : undefined,
    domain: [Math.min(0, ...values), Math.max(1, ...values)],
    rounds: league.matchdays.length,
  }
}

/** Zuschauer bei jedem Heimspiel der Liga, Bezugslinie = Plätze im Stadion */
export function attendanceTrend(state: GameState): Trend {
  const league = userLeague(state)
  const capacity = teamById(state, state.userTeamId).stadium.capacity
  const points: TrendPoint[] = []
  league.matchdays.forEach((md, i) => {
    const m = md.find((x) => x.homeId === state.userTeamId && x.result?.attendance !== undefined)
    if (m) points.push({ matchday: i + 1, value: m.result!.attendance!, note: matchNote(state, m) })
  })
  return {
    kind: 'zuschauer',
    label: TREND_LABEL.zuschauer,
    points,
    reference: { value: capacity, label: `${capacity.toLocaleString('de-DE')} Plätze` },
    domain: [0, Math.max(capacity, ...points.map((p) => p.value))],
    rounds: league.matchdays.length,
  }
}

/** Fanstimmung nach jedem Ligaspieltag (mitgeschrieben), Bezugslinie = Protestgrenze */
export function moodTrend(state: GameState): Trend {
  const league = userLeague(state)
  const f = fansOf(state)
  const season = state.season.number
  const points: TrendPoint[] = (f.trend ?? [])
    .filter((p) => p.season === season && p.matchday <= league.played)
    .sort((a, b) => a.matchday - b.matchday)
    .map((p) => ({ matchday: p.matchday, value: p.mood, note: p.matchday === 0 ? 'Saisonstart' : matchNote(state, userMatch(state, p.matchday)) }))
  // ältere Spielstände ohne Verlauf: wenigstens der aktuelle Stand
  if (points.length === 0 && state.fans) points.push({ matchday: league.played, value: f.mood })
  return {
    kind: 'stimmung',
    label: TREND_LABEL.stimmung,
    points,
    reference: { value: PROTEST_START, label: `Protest unter ${PROTEST_START}` },
    domain: [0, 100],
    rounds: league.matchdays.length,
  }
}

export function trendOf(state: GameState, kind: TrendKind): Trend {
  if (kind === 'platz') return placeTrend(state)
  if (kind === 'konto') return balanceTrend(state)
  if (kind === 'zuschauer') return attendanceTrend(state)
  return moodTrend(state)
}

/** Kurzfassung für Bildschirmleser und Kopfzeile: erster und letzter Wert, bester Wert */
export function trendSummary(t: Trend): { first: TrendPoint; last: TrendPoint; best: TrendPoint } | null {
  if (t.points.length === 0) return null
  const better = (a: number, b: number) => (t.invert ? a < b : a > b)
  const best = t.points.reduce((b, p) => (better(p.value, b.value) ? p : b), t.points[0])
  return { first: t.points[0], last: t.points[t.points.length - 1], best }
}

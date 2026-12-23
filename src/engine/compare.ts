// Spielervergleich: zwei Spieler Wert für Wert nebeneinander, mit Markierung des
// besseren Werts (wo "besser" eindeutig ist), und die Auswahl der Vergleichsspieler.
import type { GameState, Player, PositionGroup } from '../types'
import { fitnessOf } from './fitness'
import { averageGrade, formatGrade } from './grades'
import { positionGroup } from './lineup'
import { foldText, userLeague } from './query'
import { potentialView } from './scouting'
import { careerRows } from './stats'
import { formatMoney } from './value'
import { groupOf, isYouthPlayer, youthIdsOf } from './youth'

export type Better = 'a' | 'b' | null

export interface CompareRow {
  label: string
  a: string
  b: string
  better: Better
}

export interface CompareSection {
  title: string
  rows: CompareRow[]
}

/** höherer Wert besser (bzw. niedriger, wenn lowerIsBetter); null bei Gleichstand oder fehlendem Wert */
export function better(a: number | null, b: number | null, lowerIsBetter = false): Better {
  if (a === null || b === null || a === b) return null
  return (a > b) !== lowerIsBetter ? 'a' : 'b'
}

const num = (v: number) => v.toLocaleString('de-DE')

function contractText(state: GameState, p: Player): string {
  if (isYouthPlayer(state, p)) return groupOf(state.teams.find((t) => t.id === p.teamId)!)
  if (p.teamId === null) return 'vereinslos'
  return p.contractYears === 0 ? 'endet' : `${p.contractYears} ${p.contractYears === 1 ? 'Saison' : 'Saisons'}`
}

function careerTotals(state: GameState, p: Player): { apps: number; goals: number; assists: number } {
  return careerRows(state, p).reduce((s, r) => ({ apps: s.apps + r.apps, goals: s.goals + r.goals, assists: s.assists + r.assists }), { apps: 0, goals: 0, assists: 0 })
}

/** Scorerpunkte je Spiel ab drei Einsätzen */
export function scorerRate(p: Pick<Player, 'stats'>): number | null {
  return p.stats.apps >= 3 ? (p.stats.goals + p.stats.assists) / p.stats.apps : null
}

/** Vergleich in drei Abschnitten: Werte, laufende Saison, Karriere */
export function comparePlayers(state: GameState, a: Player, b: Player): CompareSection[] {
  const pa = potentialView(state, a)
  const pb = potentialView(state, b)
  const potText = (v: typeof pa) => (v.exact ? String(v.value) : `ca. ${v.lo}–${v.hi}`)
  // geschätzte Spannen nur vergleichen, wenn sie sich nicht überschneiden
  const potBetter = pa.exact && pb.exact ? better(pa.value, pb.value) : pa.hi < pb.lo ? 'b' : pb.hi < pa.lo ? 'a' : null
  const ga = averageGrade(a.stats)
  const gb = averageGrade(b.stats)
  const ra = scorerRate(a)
  const rb = scorerRate(b)
  const ca = careerTotals(state, a)
  const cb = careerTotals(state, b)
  return [
    {
      title: 'Werte',
      rows: [
        { label: 'Stärke', a: String(a.strength), b: String(b.strength), better: better(a.strength, b.strength) },
        { label: 'Potenzial', a: potText(pa), b: potText(pb), better: potBetter },
        { label: 'Alter', a: `${a.age} J.`, b: `${b.age} J.`, better: null },
        { label: 'Form', a: String(a.form), b: String(b.form), better: better(a.form, b.form) },
        { label: 'Frische', a: `${fitnessOf(a)} %`, b: `${fitnessOf(b)} %`, better: better(fitnessOf(a), fitnessOf(b)) },
        { label: 'Marktwert', a: formatMoney(a.marketValue), b: formatMoney(b.marketValue), better: null },
        { label: 'Gehalt', a: isYouthPlayer(state, a) ? '–' : formatMoney(a.salary), b: isYouthPlayer(state, b) ? '–' : formatMoney(b.salary), better: null },
        { label: 'Vertrag', a: contractText(state, a), b: contractText(state, b), better: null },
      ],
    },
    {
      title: `Saison ${state.season.label}`,
      rows: [
        { label: 'Spiele', a: num(a.stats.apps), b: num(b.stats.apps), better: better(a.stats.apps, b.stats.apps) },
        { label: 'Tore', a: num(a.stats.goals), b: num(b.stats.goals), better: better(a.stats.goals, b.stats.goals) },
        { label: 'Vorlagen', a: num(a.stats.assists), b: num(b.stats.assists), better: better(a.stats.assists, b.stats.assists) },
        {
          label: 'Scorer je Spiel',
          a: ra === null ? '–' : ra.toLocaleString('de-DE', { maximumFractionDigits: 2, minimumFractionDigits: 2 }),
          b: rb === null ? '–' : rb.toLocaleString('de-DE', { maximumFractionDigits: 2, minimumFractionDigits: 2 }),
          better: better(ra, rb),
        },
        { label: 'Ø Note', a: ga === null ? '–' : formatGrade(ga, 2), b: gb === null ? '–' : formatGrade(gb, 2), better: better(ga, gb, true) },
        { label: 'Gelb / Rot', a: `${a.stats.yellow} / ${a.stats.red}`, b: `${b.stats.yellow} / ${b.stats.red}`, better: better(a.stats.yellow + 3 * a.stats.red, b.stats.yellow + 3 * b.stats.red, true) },
      ],
    },
    {
      title: 'Karriere',
      rows: [
        { label: 'Einsätze', a: num(ca.apps), b: num(cb.apps), better: better(ca.apps, cb.apps) },
        { label: 'Tore', a: num(ca.goals), b: num(cb.goals), better: better(ca.goals, cb.goals) },
        { label: 'Vorlagen', a: num(ca.assists), b: num(cb.assists), better: better(ca.assists, cb.assists) },
      ],
    },
  ]
}

/** Wie oft jeder vorn liegt */
export function compareScore(sections: CompareSection[]): { a: number; b: number } {
  let a = 0
  let b = 0
  for (const s of sections) for (const r of s.rows) r.better === 'a' ? a++ : r.better === 'b' && b++
  return { a, b }
}

export type CompareScope = 'kader' | 'liga'

/**
 * Spieler für den Vergleich: eigener Kader samt U19 oder alle Spieler der eigenen Liga
 * und Vereinslose; optional nur eine Positionsgruppe und ein Namensfilter. Stärkste zuerst.
 */
export function compareCandidates(
  state: GameState,
  exclude: Player,
  opts: { scope: CompareScope; group?: PositionGroup | null; query?: string; limit?: number },
): Player[] {
  const own = new Set([state.userTeamId, ...youthIdsOf(state.userTeamId)])
  const league = new Set(userLeague(state).teamIds)
  const q = foldText((opts.query ?? '').trim())
  return Object.values(state.players)
    .filter((p) => {
      if (p.id === exclude.id) return false
      if (opts.scope === 'kader' ? !own.has(p.teamId ?? '') : !(p.teamId === null || league.has(p.teamId) || own.has(p.teamId))) return false
      if (opts.group && positionGroup(p.position) !== opts.group) return false
      if (q && !foldText(`${p.firstName} ${p.lastName}`).includes(q)) return false
      return true
    })
    .sort((x, y) => y.strength - x.strength || x.lastName.localeCompare(y.lastName))
    .slice(0, opts.limit ?? 60)
}

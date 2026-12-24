// Vereinschronik: Zeitstrahl aller Meilensteine eines Vereins unter dir.
// Abgeleitet aus Saisonbilanzen (Titel, Auf- und Abstiege, Pokal, Europa),
// Transfers (Rekorde), Erfolgen, Rekordspielen, dem Szenario und den
// Meilensteinen aus state.milestones (Stadion, Anlagen, Akademie, U23, Legenden).
import type { GameState, SeasonSummary } from '../types'
import { ACHIEVEMENTS } from './achievements'
import { clubPromotions, clubSeasons } from './museum'
import { leagueById, teamById } from './query'
import { DIFFICULTY_LABEL, scenarioById } from './scenarios'
import { formatMoney } from './value'

export type ChronicleKind =
  | 'amtsantritt'
  | 'titel'
  | 'aufstieg'
  | 'abstieg'
  | 'pokal'
  | 'europa'
  | 'rekord'
  | 'transfer'
  | 'verein'
  | 'spieler'
  | 'erfolg'
  | 'szenario'
  | 'abschied'

export const CHRONICLE_LABEL: Record<ChronicleKind, string> = {
  amtsantritt: 'Amtsantritt',
  titel: 'Titel',
  aufstieg: 'Aufstieg',
  abstieg: 'Abstieg',
  pokal: 'Pokal',
  europa: 'Europapokal',
  rekord: 'Rekord',
  transfer: 'Transfer',
  verein: 'Verein',
  spieler: 'Spieler',
  erfolg: 'Erfolge',
  szenario: 'Szenario',
  abschied: 'Abschied',
}

/** Zeichen (immer zusammen mit dem Text der Art gezeigt, nie allein) */
export const CHRONICLE_ICON: Record<ChronicleKind, string> = {
  amtsantritt: '✍',
  titel: '🏆',
  aufstieg: '▲',
  abstieg: '▼',
  pokal: '🏆',
  europa: '★',
  rekord: '◆',
  transfer: '⇄',
  verein: '⌂',
  spieler: '⚽',
  erfolg: '✓',
  szenario: '⚑',
  abschied: '✎',
}

export interface ChronicleEntry {
  id: string
  season: number
  label: string
  /** innerhalb der Saison: 0 Sommer, 1 Saisonverlauf, 2 Saisonende */
  order: number
  kind: ChronicleKind
  title: string
  text?: string
  /** 3 = großer Meilenstein, 1 = Randnotiz */
  weight: 1 | 2 | 3
}

/** Saisons, in denen du den Verein trainiert hast (inklusive der laufenden) */
export function tenure(state: Pick<GameState, 'history' | 'userTeamId' | 'season' | 'gameOver'>, teamId: string): Set<number> {
  const out = new Set(clubSeasons(state, teamId).map((h) => h.season))
  if (state.userTeamId === teamId && !state.gameOver) out.add(state.season.number)
  return out
}

const won = (text: string | undefined) => (text?.endsWith(': Sieger') ? text.slice(0, -': Sieger'.length) : null)
const stage = (text: string | undefined) => text?.split(': ')[1] ?? ''

function seasonLabelOf(state: Pick<GameState, 'history' | 'season'>, n: number): string {
  if (n === state.season.number) return state.season.label
  return state.history.find((h) => h.season === n)?.label ?? `Saison ${n}`
}

/** Alle Einträge der Chronik eines Vereins, älteste zuerst */
export function clubChronicle(state: GameState, teamId: string): ChronicleEntry[] {
  const team = teamById(state, teamId)
  const seasons = clubSeasons(state, teamId)
  const years = tenure(state, teamId)
  const out: ChronicleEntry[] = []
  const add = (e: Omit<ChronicleEntry, 'id'>) => out.push({ ...e, id: `${e.season}-${e.kind}-${out.length}` })
  const promos = clubPromotions(state, teamId)

  // Amtsantritt (auch nach einer Rückkehr)
  for (const n of [...years].sort((a, b) => a - b)) {
    if (years.has(n - 1)) continue
    const h = seasons.find((x) => x.season === n)
    const league = h?.league ?? leagueById(state, team.leagueId)?.name ?? ''
    const back = [...years].some((y) => y < n - 1) || state.history.some((x) => x.season < n && x.teamId === teamId)
    add({
      season: n,
      label: seasonLabelOf(state, n),
      order: 0,
      kind: 'amtsantritt',
      title: back ? `${state.managerName} kehrt zurück` : `${state.managerName} übernimmt`,
      text: league ? `${team.name} in der ${league}` : team.name,
      weight: 2,
    })
  }

  let euroBefore = false
  let bestPoints = -1
  seasons.forEach((h: SeasonSummary, i) => {
    const base = { season: h.season, label: h.label }
    if (h.dismissed) {
      add({ ...base, order: 2, kind: 'abschied', title: 'Trennung', text: `Der Vorstand trennt sich von ${state.managerName} (${h.league}, Platz ${h.place}).`, weight: 2 })
      return
    }
    const promo = promos.find((p) => p.season === h.label)
    const to = promo?.to ? `Aufstieg in die ${promo.to}` : 'Aufstieg'
    if (h.place === 1) {
      const top = h.level === 1
      add({ ...base, order: 2, kind: 'titel', title: top ? 'Deutscher Meister' : `Meister der ${h.league}`, text: h.move === 'auf' ? to : `${h.points} Punkte`, weight: 3 })
    } else if (h.move === 'auf') {
      add({ ...base, order: 2, kind: 'aufstieg', title: to, text: `Platz ${h.place} in der ${h.league}`, weight: 3 })
    }
    if (h.move === 'ab') add({ ...base, order: 2, kind: 'abstieg', title: `Abstieg aus der ${h.league}`, text: `Platz ${h.place}`, weight: 2 })
    // Pokal
    const cup = won(h.cup)
    if (cup) add({ ...base, order: 1, kind: 'pokal', title: `${cup}-Sieger`, weight: 3 })
    else if (stage(h.cup) === 'Finale') add({ ...base, order: 1, kind: 'pokal', title: `Im Finale: ${h.cup!.split(': ')[0]}`, weight: 2 })
    else if (stage(h.cup) === 'Halbfinale' && h.cup!.startsWith('DFB')) add({ ...base, order: 1, kind: 'pokal', title: 'Halbfinale im DFB-Pokal', weight: 1 })
    // Europa
    if (h.euro) {
      const comp = h.euro.split(': ')[0]
      const title = won(h.euro) ? `${comp}-Sieger` : !euroBefore ? `Erstmals im Europapokal: ${comp}` : `${comp}: ${stage(h.euro)}`
      const big = won(h.euro) ? 3 : !euroBefore || ['Viertelfinale', 'Halbfinale', 'Finale'].includes(stage(h.euro)) ? 2 : 1
      add({ ...base, order: 1, kind: 'europa', title, text: won(h.euro) || euroBefore ? undefined : `bis ${stage(h.euro).replace(/^Ligaphase.*/, 'zur Ligaphase')}`, weight: big as 1 | 2 | 3 })
      euroBefore = true
    }
    // Torjäger
    if (h.ownTopScorer && h.ownTopScorer.goals >= 20) {
      add({ ...base, order: 2, kind: 'spieler', title: `${h.ownTopScorer.name} trifft ${h.ownTopScorer.goals}-mal`, weight: 1 })
    }
    // Punkterekord (ab der zweiten Saison)
    if (i > 0 && h.points > bestPoints && h.points >= 60) add({ ...base, order: 2, kind: 'rekord', title: `Punkterekord: ${h.points} Punkte`, text: h.league, weight: 1 })
    bestPoints = Math.max(bestPoints, h.points)
    // Abschied zu einem anderen Verein
    const next = state.history.find((x) => x.season === h.season + 1)
    const nowElsewhere = !next && state.season.number === h.season + 1 && state.userTeamId !== teamId
    if ((next && next.teamId !== teamId) || nowElsewhere) {
      const other = next ? teamById(state, next.teamId) : state.gameOver ? null : teamById(state, state.userTeamId)
      add({ ...base, order: 2, kind: 'abschied', title: 'Abschied', text: other ? `${state.managerName} wechselt zu ${other.name}.` : `${state.managerName} verlässt den Verein.`, weight: 2 })
    }
  })

  // Rekordtransfers (während deiner Amtszeit)
  let maxBuy = 0
  let maxSale = 0
  for (const t of state.transferLog ?? []) {
    if (!years.has(t.season) || t.loan || t.fee <= 0) continue
    const when = { season: t.season, label: seasonLabelOf(state, t.season), order: 1 }
    if (t.toId === teamId && t.fee > maxBuy) {
      if (maxBuy > 0 || t.fee >= 100_000) add({ ...when, kind: 'transfer', title: `Rekordeinkauf: ${t.player}`, text: `${t.position}, ${formatMoney(t.fee)}`, weight: 2 })
      maxBuy = t.fee
    }
    if (t.fromId === teamId && t.fee > maxSale) {
      if (maxSale > 0 || t.fee >= 100_000) add({ ...when, kind: 'transfer', title: `Rekordverkauf: ${t.player}`, text: `${t.position}, ${formatMoney(t.fee)}`, weight: 2 })
      maxSale = t.fee
    }
  }

  // Meilensteine (Stadion, Anlagen, Akademie, U23, Legenden)
  for (const m of state.milestones ?? []) {
    if (m.teamId !== teamId) continue
    add({ season: m.season, label: seasonLabelOf(state, m.season), order: 1, kind: m.kind, title: m.title, ...(m.text ? { text: m.text } : {}), weight: m.weight })
  }

  // Rekordspiele der Karriere, wenn sie mit diesem Verein gelangen
  const win = state.stats.biggestWin
  if (win && win.team === team.name) {
    const n = state.history.find((h) => h.label === win.season)?.season ?? (state.season.label === win.season ? state.season.number : null)
    if (n && years.has(n)) add({ season: n, label: win.season, order: 1, kind: 'rekord', title: `Höchster Sieg: ${win.score[0]}:${win.score[1]} gegen ${win.opponent}`, text: win.comp, weight: 1 })
  }
  const crowd = state.stats.recordCrowd
  if (crowd?.attendance && crowd.team === team.name) {
    const n = state.history.find((h) => h.label === crowd.season)?.season ?? (state.season.label === crowd.season ? state.season.number : null)
    if (n && years.has(n))
      add({ season: n, label: crowd.season, order: 1, kind: 'rekord', title: `Zuschauerrekord: ${crowd.attendance.toLocaleString('de-DE')}`, text: `gegen ${crowd.opponent}`, weight: 1 })
  }

  // Erfolge, je Saison zusammengefasst
  const bySeason = new Map<string, string[]>()
  for (const a of ACHIEVEMENTS) {
    const got = state.achievements[a.id]
    if (!got) continue
    const list = bySeason.get(got.season) ?? []
    list.push(a.title)
    bySeason.set(got.season, list)
  }
  for (const [label, titles] of bySeason) {
    const n = label === state.season.label ? state.season.number : state.history.find((h) => h.label === label && h.teamId === teamId)?.season
    if (!n || !years.has(n)) continue
    const h = state.history.find((x) => x.season === n)
    if (h && h.teamId !== teamId) continue
    add({
      season: n,
      label,
      order: 1,
      kind: 'erfolg',
      title: titles.length === 1 ? `Erfolg: ${titles[0]}` : `${titles.length} Erfolge`,
      ...(titles.length > 1 ? { text: titles.slice(0, 4).join(', ') + (titles.length > 4 ? ' …' : '') } : {}),
      weight: 1,
    })
  }

  // Szenario
  const run = state.scenario
  const def = run && scenarioById(run.id)
  if (run && def && run.clubId === teamId) {
    add({ season: run.startSeason, label: seasonLabelOf(state, run.startSeason), order: 0, kind: 'szenario', title: `Szenario: ${def.title}`, text: DIFFICULTY_LABEL[run.difficulty], weight: 1 })
    if (run.status !== 'laeuft') {
      const n = run.startSeason + (run.seasons ?? 1) - 1
      add({
        season: n,
        label: run.ended ?? seasonLabelOf(state, n),
        order: 2,
        kind: 'szenario',
        title: run.status === 'geschafft' ? `Szenario geschafft: ${def.title}` : `Szenario gescheitert: ${def.title}`,
        text: run.status === 'geschafft' ? `${DIFFICULTY_LABEL[run.difficulty]} · ${'★'.repeat({ leicht: 1, normal: 2, schwer: 3 }[run.difficulty])}` : run.reason,
        weight: run.status === 'geschafft' ? 3 : 1,
      })
    }
  }

  return out.sort((a, b) => a.season - b.season || a.order - b.order || b.weight - a.weight)
}

/** Einträge mit mindestens diesem Gewicht */
export function filterChronicle(entries: ChronicleEntry[], minWeight: 1 | 2 | 3): ChronicleEntry[] {
  return entries.filter((e) => e.weight >= minWeight)
}

/**
 * Auswahl fürs Teilen als Bild: die wichtigsten Einträge, chronologisch.
 * Erst alle großen Meilensteine (neueste bevorzugt), dann auffüllen mit mittleren.
 */
export function shareSelection(entries: ChronicleEntry[], max: number): ChronicleEntry[] {
  const picked: ChronicleEntry[] = []
  for (const w of [3, 2, 1] as const) {
    const pool = entries.filter((e) => e.weight === w).reverse()
    for (const e of pool) {
      if (picked.length >= max) break
      picked.push(e)
    }
    if (picked.length >= max) break
  }
  const order = new Map(entries.map((e, i) => [e.id, i]))
  return picked.sort((a, b) => order.get(a.id)! - order.get(b.id)!)
}

/** Saisons zusammengefasst für die Kopfzeile */
export function chronicleSpan(state: GameState, teamId: string): string {
  const years = [...tenure(state, teamId)].sort((a, b) => a - b)
  if (years.length === 0) return ''
  const first = seasonLabelOf(state, years[0])
  const last = seasonLabelOf(state, years[years.length - 1])
  return first === last ? first : `${first.slice(0, 4)}–${last.slice(0, 2)}${last.slice(5, 7)}`
}

/** Dateiname fürs Bild */
export function chronicleFileName(teamName: string, label: string): string {
  const slug = teamName
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `vereinschronik-${slug || 'verein'}-${label.replace('/', '-')}.png`
}

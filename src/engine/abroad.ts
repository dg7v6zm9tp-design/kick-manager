// Scouting im Ausland: Scouts reisen in ein Land und bringen nach einigen
// Spieltagen Berichte über Talente, Schnäppchen oder Verstärkungen mit.
// Die entdeckten Spieler leben nur im Bericht (state.abroad.finds), nicht in
// state.players: Erst mit der Verpflichtung kommen sie in den eigenen Kader.
// Stärke und Potenzial zeigt der Bericht als Spanne; wie genau, hängt vom
// Chefscout und vom Land ab. Bis zum nächsten Transferfenster kann die
// Konkurrenz zuschlagen. Eigener Zufall (`ausland:…`), der Hauptstrom bleibt unberührt.
import { ABROAD_COUNTRIES, abroadCountry, type AbroadCountry } from '../data/abroad'
import { EURO_CLUBS } from '../data/europe'
import { NAME_POOLS } from '../data/names'
import type { AbroadFind, AbroadFocus, AbroadMission, AbroadState, GameState, Position } from '../types'
import { unlockAchievements } from './achievements'
import { planBlocker } from './etat'
import { book } from './finance'
import { generatePlayer, type IdSource } from './generator'
import { changeMorale } from './morale'
import { newsItem, playerName, squadOf, teamById, userLeague, winterBreak } from './query'
import { createRng, type Rng } from './rng'
import { staffLevel } from './staff'
import { MAX_SQUAD, movePlayer, transferWindow, type TransferResult } from './transfers'
import { formatMoney, playerValue, roundMoney, roundSalary, salaryFor } from './value'
import { levelMean } from './world'
import { signingRule } from './scenariorules'

export const FOCUS_LABEL: Record<AbroadFocus, string> = {
  talente: 'Talente',
  schnaeppchen: 'Schnäppchen',
  verstaerkung: 'Verstärkung',
}
export const FOCUS_TEXT: Record<AbroadFocus, string> = {
  talente: '17 bis 20 Jahre, noch nicht so weit, aber mit viel Potenzial',
  schnaeppchen: 'gestandene Spieler auf deinem Niveau, deutlich unter Marktwert',
  verstaerkung: 'stärker als dein Kader im Schnitt, dafür nicht billig',
}
export const ADAPT_LABEL = ['leicht', 'mittel', 'schwer']
/** Moral zum Start je Eingewöhnungsstufe */
export const ADAPT_MORALE = [0, 6, 12]

/** Reisekosten: Anteil der Wirtschaftskraft (mal Länderfaktor) */
export const TRIP_SHARE = 0.004
const MIN_TRIP = 1_500
/** Grundzahl Spieler je Bericht (plus Stufe des Chefscouts) */
export const BASE_FINDS = 3
/** Chance je Spieltag, dass ein anderer Verein zuschlägt */
export const SNAP_CHANCE = 0.05
/** Vertragslaufzeit bei einer Verpflichtung aus dem Ausland */
export const ABROAD_YEARS = 3

const POSITIONS: [Position, number][] = [
  ['TW', 1],
  ['IV', 3],
  ['AV', 2],
  ['ZM', 3],
  ['OM', 2],
  ['FL', 2],
  ['ST', 3],
]

export function abroadOf(state: Pick<GameState, 'abroad'>): AbroadState {
  return state.abroad ?? { missions: [], finds: [], visited: [] }
}

function ensure(state: GameState): AbroadState {
  return (state.abroad ??= { missions: [], finds: [], visited: [] })
}

function scoutLevel(state: GameState): number {
  return state.gameOver ? 0 : staffLevel(state, 'scout')
}

/** Gleichzeitige Reisen: eine plus Stufe des Chefscouts */
export function maxMissions(state: GameState): number {
  return 1 + scoutLevel(state)
}

/** Dauer einer Reise in Spieltagen (ab Chefscout Stufe 2 einen Tag kürzer) */
export function tripDays(state: GameState, c: AbroadCountry): number {
  return Math.max(1, c.days - (scoutLevel(state) >= 2 ? 1 : 0))
}

export function tripCost(state: GameState, c: AbroadCountry): number {
  const team = teamById(state, state.userTeamId)
  return roundMoney(Math.max(MIN_TRIP, team.economy * TRIP_SHARE) * c.cost)
}

/** Breite der Schätzung (Stärke; Potenzial +3) */
export function estimateWidth(state: GameState, c: AbroadCountry): number {
  return Math.max(1, 3 + c.far - scoutLevel(state))
}

export function missionBlocker(state: GameState, countryId: string): string | null {
  if (state.gameOver) return 'Ohne Verein keine Scouts.'
  const c = abroadCountry(countryId)
  if (!c) return 'Unbekanntes Land.'
  const a = abroadOf(state)
  if (a.missions.length >= maxMissions(state)) return `Alle Scouts sind unterwegs (${maxMissions(state)} gleichzeitig; mehr mit einem besseren Chefscout).`
  if (a.missions.some((m) => m.country === c.id)) return `In ${c.name} ist schon ein Scout unterwegs.`
  const cost = tripCost(state, c)
  if (teamById(state, state.userTeamId).balance < cost) return `Für die Reise fehlt das Geld (${formatMoney(cost)}).`
  return null
}

/** Scout in ein Land schicken */
export function sendScout(prev: GameState, countryId: string, focus: AbroadFocus, position?: Position): TransferResult {
  const blocker = missionBlocker(prev, countryId)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const c = abroadCountry(countryId)!
  const state = structuredClone(prev)
  const a = ensure(state)
  const cost = tripCost(state, c)
  book(state, state.userTeamId, -cost, 'scouting', `Scoutreise ${c.name}`)
  const days = tripDays(state, c)
  const mission: AbroadMission = {
    id: `aus${state.nextId++}`,
    country: c.id,
    focus,
    ...(position ? { position } : {}),
    season: state.season.number,
    readyAt: state.season.played + days,
    cost,
  }
  a.missions.push(mission)
  if (!a.visited.includes(c.id)) a.visited.push(c.id)
  const text = `Ein Scout reist nach ${c.name} (${FOCUS_LABEL[focus]}${position ? `, ${position}` : ''}) – Bericht in ${days} ${days === 1 ? 'Spieltag' : 'Spieltagen'}.`
  unlockAchievements(state)
  return { state, outcome: 'angenommen', message: text }
}

/** Reise abbrechen (die Kosten sind weg) */
export function recallScout(prev: GameState, missionId: string): TransferResult {
  if (!abroadOf(prev).missions.some((m) => m.id === missionId)) return { state: prev, outcome: 'fehler', message: 'Keine solche Reise.' }
  const state = structuredClone(prev)
  const a = ensure(state)
  a.missions = a.missions.filter((m) => m.id !== missionId)
  return { state, outcome: 'angenommen', message: 'Der Scout kommt vorzeitig zurück.' }
}

/** Verein im Ausland: ein echter Klub des Landes, wenn er zur Stärke passt, sonst die Liga */
function clubFor(rng: Rng, c: AbroadCountry, strength: number): string {
  const clubs = EURO_CLUBS.filter((x) => x.country === c.id && Math.abs(x.rating - strength) <= 8)
  if (clubs.length > 0 && rng.chance(0.6)) return clubs[rng.int(0, clubs.length - 1)].name
  const tier = strength >= 62 ? '1. Liga' : strength >= 50 ? '2. Liga' : strength >= 38 ? '3. Liga' : 'Amateurliga'
  return `${tier} ${c.name}`
}

/** Spanne der Breite w, die den wahren Wert enthält (an zufälliger Stelle) */
function range(rng: Rng, value: number, w: number, max = 96): [number, number] {
  const lo = Math.max(1, value - rng.int(0, w))
  return [lo, Math.min(max, lo + w)]
}

/** Bericht einer Reise: entdeckte Spieler */
export function createFinds(state: GameState, mission: AbroadMission, ids: IdSource, rng: Rng): AbroadFind[] {
  const c = abroadCountry(mission.country)!
  const mean = levelMean(userLeague(state).level)
  const n = BASE_FINDS + scoutLevel(state)
  const w = estimateWidth(state, c)
  const names = NAME_POOLS[c.id]
  const wb = winterBreak(state)
  const expires = state.season.played < wb && !state.seasonEnded ? { season: state.season.number, played: wb } : { season: state.season.number + 1, played: 0 }
  const out: AbroadFind[] = []
  for (let i = 0; i < n; i++) {
    const position = mission.position ?? rng.weighted(POSITIONS, ([, x]) => x)[0]
    let age: number
    let strength: number
    let potential: number
    let feeFactor: number
    if (mission.focus === 'talente') {
      age = rng.int(17, 20)
      strength = mean - rng.int(5, 12)
      potential = strength + rng.int(8, 18) + c.talent
      feeFactor = 1
    } else if (mission.focus === 'schnaeppchen') {
      age = rng.int(23, 29)
      strength = mean + rng.normal(0, 3) - 1
      potential = strength + (age <= 25 ? rng.int(0, 3) : 0)
      feeFactor = 0.45 + rng.random() * 0.3
    } else {
      age = rng.int(22, 28)
      strength = mean + rng.int(3, 8)
      potential = strength + (age <= 24 ? rng.int(1, 5) : rng.int(0, 2))
      feeFactor = 1.05 + rng.random() * 0.3
    }
    const p = generatePlayer(rng, ids, { position, strength, age, teamId: null, shirt: 0, ...(names ? { country: { code: c.id, names } } : {}) })
    p.teamId = null
    p.potential = Math.max(p.strength, Math.min(96, Math.round(potential)))
    p.marketValue = playerValue(p)
    p.contractYears = 0
    const fee = roundMoney(Math.max(1_000, p.marketValue * c.price * feeFactor * (0.9 + rng.random() * 0.25)))
    const salary = roundSalary(salaryFor(p.strength, p.age) * c.wage * (0.95 + rng.random() * 0.15))
    const str = range(rng, p.strength, w)
    // Potenzial nie unter der Stärke-Spanne (nur verbreitern: der wahre Wert bleibt drin)
    const pot = range(rng, p.potential, w + 3)
    pot[0] = Math.max(pot[0], str[0])
    pot[1] = Math.max(pot[1], str[1])
    out.push({
      id: `fund${state.nextId++}`,
      missionId: mission.id,
      country: c.id,
      focus: mission.focus,
      club: clubFor(rng, c, p.strength),
      player: p,
      fee,
      salary,
      strength: str,
      potential: pot,
      season: state.season.number,
      expires,
    })
  }
  return out
}

function deliver(state: GameState, missions: AbroadMission[], ids: IdSource, rng: Rng): string[] {
  const a = ensure(state)
  const news: string[] = []
  for (const m of missions) {
    const c = abroadCountry(m.country)!
    const finds = createFinds(state, m, ids, rng)
    a.finds.push(...finds)
    const best = [...finds].sort((x, y) => y.potential[1] - x.potential[1])[0]
    news.push(
      `Scoutbericht aus ${c.name}: ${finds.length} Spieler entdeckt (${FOCUS_LABEL[m.focus]})${best ? `, auffällig: ${playerName(best.player)} (${best.player.position}, ${best.player.age} J.)` : ''}.`,
    )
  }
  a.missions = a.missions.filter((m) => !missions.includes(m))
  return news
}

function expired(state: Pick<GameState, 'season'>, f: AbroadFind): boolean {
  return state.season.number > f.expires.season || (state.season.number === f.expires.season && state.season.played > f.expires.played)
}

/** Nach jedem eigenen Ligaspieltag: Berichte, Konkurrenz, Ablauf */
export function abroadMatchday(state: GameState): void {
  const a = state.abroad
  if (!a || state.gameOver) return
  const rng = createRng(`ausland:${state.seed}:${state.season.number}:${state.season.played}`)
  const ids: IdSource = { next: (prefix) => `${prefix}${state.nextId++}` }
  const keep: AbroadFind[] = []
  for (const f of a.finds) {
    if (expired(state, f)) continue
    const great = f.player.potential >= levelMean(userLeague(state).level) + 10
    if (rng.chance(SNAP_CHANCE + (great ? 0.03 : 0))) {
      state.news.push(newsItem(state, `Scout-Info: ${playerName(f.player)} (${abroadCountry(f.country)?.name}) hat woanders unterschrieben.`, 'transfer'))
      continue
    }
    keep.push(f)
  }
  a.finds = keep
  const due = a.missions.filter((m) => m.season < state.season.number || m.readyAt <= state.season.played)
  for (const text of deliver(state, due, ids, rng)) state.news.push(newsItem(state, text, 'info'))
}

/** Neue Saison: offene Reisen liefern (die Sommerpause reicht), Abgelaufenes verschwindet, alle ein Jahr älter */
export function abroadNewSeason(state: GameState, ids: IdSource): string[] {
  const a = state.abroad
  if (!a) return []
  if (state.gameOver) {
    delete state.abroad
    return []
  }
  const rng = createRng(`ausland-sommer:${state.seed}:${state.season.number}`)
  a.finds = a.finds.filter((f) => !expired(state, f))
  for (const f of a.finds) {
    f.player.age++
    if (f.player.age <= 22 && f.player.strength < f.player.potential) f.player.strength += rng.int(0, 2)
    f.player.marketValue = playerValue(f.player)
  }
  return deliver(state, [...a.missions], ids, rng)
}

export function signAbroadBlocker(state: GameState, f: AbroadFind | undefined): string | null {
  if (!f) return 'Der Spieler ist nicht mehr zu haben.'
  const rule = signingRule(state)
  if (rule) return rule
  const w = transferWindow(state)
  if (!w.open) return `Wechsel nur im Transferfenster. ${w.label}`
  if (squadOf(state, state.userTeamId).length >= MAX_SQUAD) return `Dein Kader ist voll (max. ${MAX_SQUAD} Spieler).`
  if (teamById(state, state.userTeamId).balance < f.fee) return 'Dafür reicht dein Kontostand nicht.'
  return planBlocker(state, { pay: f.fee, salaryNow: f.salary, salaryNext: f.salary })
}

/** Entdeckten Spieler verpflichten (Ablöse an den Verein im Ausland) */
export function signAbroad(prev: GameState, findId: string): TransferResult {
  const f = abroadOf(prev).finds.find((x) => x.id === findId)
  const blocker = signAbroadBlocker(prev, f)
  if (blocker || !f) return { state: prev, outcome: 'fehler', message: blocker ?? 'Unbekannt.' }
  const state = structuredClone(prev)
  const a = ensure(state)
  const c = abroadCountry(f.country)!
  const p = structuredClone(f.player)
  state.players[p.id] = p
  movePlayer(state, p.id, state.userTeamId, f.fee, ABROAD_YEARS)
  const rec = state.transferLog?.at(-1)
  if (rec && rec.player === playerName(p)) rec.fromName = `${f.club} (${c.name})`
  p.salary = f.salary
  p.contractYears = ABROAD_YEARS
  changeMorale(state, p, -ADAPT_MORALE[c.adapt])
  a.finds = a.finds.filter((x) => x.id !== findId)
  a.signed = (a.signed ?? 0) + 1
  const text = `Transfer aus ${c.name}: ${playerName(p)} (${p.position}, ${p.age} J.) kommt von ${f.club} für ${formatMoney(f.fee)}. Stärke ${p.strength}, Potenzial ${p.potential}${
    c.adapt > 0 ? ` – die Eingewöhnung wird ${ADAPT_LABEL[c.adapt]}` : ''
  }.`
  state.news.push(newsItem(state, text, 'transfer'))
  unlockAchievements(state)
  return { state, outcome: 'angenommen', message: text }
}

/** Bericht verwerfen */
export function dropFind(prev: GameState, findId: string): TransferResult {
  if (!abroadOf(prev).finds.some((x) => x.id === findId)) return { state: prev, outcome: 'fehler', message: 'Unbekannt.' }
  const state = structuredClone(prev)
  ensure(state).finds = abroadOf(state).finds.filter((x) => x.id !== findId)
  return { state, outcome: 'angenommen', message: 'Bericht abgelegt.' }
}

/** Bis wann ein Fund zu haben ist (Text) */
export function expiresText(state: GameState, f: AbroadFind): string {
  if (f.expires.season > state.season.number || f.expires.played === 0) return 'zu haben bis zum Ende des Sommer-Transferfensters'
  return 'zu haben bis zum Ende des Winter-Transferfensters'
}

export { ABROAD_COUNTRIES }

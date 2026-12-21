// Herkunft und Namen. Je höher die Spielklasse, desto mehr Ausländer: in der
// Bundesliga etwa die Hälfte, in der Kreisliga wenige. Dazu kommen Deutsche,
// deren Familie aus einem anderen Land stammt (türkische, polnische,
// Balkan- oder afrikanische Namen bei deutscher Nationalität).
//
// Zwei Zufallszahlen aus dem Hauptstrom (wie früher Vor- und Nachname)
// bestimmen die ganze Herkunft. So bleibt jeder andere Zufall im Spiel
// unverändert, egal wie oft hier neu gezogen wird.
import { FIRST_NAMES, LAST_NAMES, NAME_POOLS, OLDER_FIRST_NAMES, RESERVED_NAMES, type NamePool } from '../data/names'
import { createRng, type Rng } from './rng'

export interface Identity {
  firstName: string
  lastName: string
  /** Nationalität (Länderkürzel) */
  nation: string
  /** Herkunft der Familie, falls anders als die Nationalität */
  origin?: string
}

/** Anteil ausländischer Spieler je Spielklasse (Index 0 = Bundesliga) */
export const FOREIGN_SHARE = [0.5, 0.35, 0.24, 0.16, 0.11, 0.08, 0.07, 0.06, 0.05, 0.05]

export function foreignShare(level: number): number {
  return FOREIGN_SHARE[Math.max(0, Math.min(FOREIGN_SHARE.length - 1, Math.round(level) - 1))]
}

/** Anteil der deutschen Spieler mit Familie aus einem anderen Land */
export const ROOTS_SHARE = 0.27
/** So oft trägt ein Deutscher mit ausländischen Wurzeln auch einen Vornamen von dort */
export const ROOTS_FIRST_NAME = 0.65

/** Wurzeln deutscher Spieler (Gewichte) */
export const ROOTS_WEIGHTS: Record<string, number> = {
  TUR: 28, POL: 13, KOS: 8, ALB: 2, CRO: 6, SRB: 5, BIH: 5, ITA: 7, GRE: 4, UKR: 3, ROU: 3,
  MAR: 4, GHA: 4, NGA: 3, CMR: 3, SEN: 2, CIV: 2, ESP: 2, POR: 2, FRA: 1, CZE: 1, HUN: 1,
  BRA: 1, KOR: 1, JPN: 1, USA: 1,
}

/** Ausländer in den Profiligen (1–3) */
export const PRO_WEIGHTS: Record<string, number> = {
  AUT: 9, SUI: 6, NED: 5, BEL: 4, FRA: 7, ESP: 3, POR: 3, ITA: 2, ENG: 3, USA: 3, BRA: 4,
  DEN: 5, SWE: 3, NOR: 3, POL: 4, CZE: 3, HUN: 3, CRO: 5, SRB: 3, BIH: 2, KOS: 2, ALB: 1,
  GRE: 2, TUR: 4, UKR: 2, ROU: 1, JPN: 6, KOR: 3, GHA: 3, NGA: 2, SEN: 3, CIV: 3, CMR: 2,
  MAR: 3, LUX: 1,
}

/** Ausländer in den Amateurligen: Nachbarländer und große Gemeinschaften */
export const AMATEUR_WEIGHTS: Record<string, number> = {
  AUT: 10, POL: 12, TUR: 12, CZE: 4, CRO: 8, SRB: 6, BIH: 6, KOS: 7, ALB: 3, ITA: 6, GRE: 4,
  ROU: 6, UKR: 5, HUN: 3, POR: 3, ESP: 2, FRA: 2, NED: 2, SUI: 2, LUX: 1, MAR: 3, GHA: 2,
  NGA: 2, CMR: 2, SEN: 1, CIV: 1, BRA: 1, USA: 1,
}

/** Ausländische Trainer kommen eher aus Europa */
export const COACH_WEIGHTS: Record<string, number> = {
  AUT: 8, SUI: 6, NED: 4, DEN: 3, NOR: 2, SWE: 2, CRO: 4, SRB: 2, BIH: 1, ITA: 3, ESP: 3,
  POR: 2, FRA: 2, ENG: 2, BEL: 2, HUN: 2, CZE: 2, POL: 2, TUR: 2, USA: 1, GRE: 1, UKR: 1,
}

/** Anteil ausländischer Trainer je Spielklasse (ab der 4. Liga gleich) */
export function coachForeignShare(level: number): number {
  return level <= 1 ? 0.3 : level === 2 ? 0.15 : level === 3 ? 0.1 : 0.04
}

/** Neue Spieler ohne bekannte Spielklasse gelten als Oberliga */
export const DEFAULT_LEVEL = 5

const RETRIES = 12

/** Eigener Zufall für die Herkunft aus genau zwei Zahlen des Hauptstroms */
function fork(rng: Rng): Rng {
  const a = rng.random()
  const b = rng.random()
  return createRng(`name:${a}:${b}`)
}

function pickWeighted(rng: Rng, weights: Record<string, number>): string {
  const keys = Object.keys(weights)
  return rng.weighted(keys, (k) => weights[k])
}

/** Vor- und Nachname aus einer Liste, ohne echte Personen */
function nameFrom(rng: Rng, first: readonly string[], last: readonly string[]): [string, string] {
  let pair: [string, string] = [rng.pick(first), rng.pick(last)]
  for (let i = 0; i < RETRIES && RESERVED_NAMES.has(`${pair[0]} ${pair[1]}`); i++) pair = [rng.pick(first), rng.pick(last)]
  return pair
}

function poolOf(nation: string): NamePool {
  return NAME_POOLS[nation] ?? NAME_POOLS.GER
}

/** Deutscher Spieler oder Trainer, eventuell mit Wurzeln in einem anderen Land */
function germanIdentity(rng: Rng, rootsShare: number, older: boolean): Identity {
  const germanFirst = older && rng.chance(0.6) ? OLDER_FIRST_NAMES : FIRST_NAMES
  if (!rng.chance(rootsShare)) {
    const [firstName, lastName] = nameFrom(rng, germanFirst, LAST_NAMES)
    return { firstName, lastName, nation: 'GER' }
  }
  const origin = pickWeighted(rng, ROOTS_WEIGHTS)
  const pool = poolOf(origin)
  const first = rng.chance(ROOTS_FIRST_NAME) ? pool.first : germanFirst
  const [firstName, lastName] = nameFrom(rng, first, pool.last)
  return { firstName, lastName, nation: 'GER', origin }
}

function foreignIdentity(rng: Rng, weights: Record<string, number>): Identity {
  const nation = pickWeighted(rng, weights)
  const pool = poolOf(nation)
  const [firstName, lastName] = nameFrom(rng, pool.first, pool.last)
  return { firstName, lastName, nation }
}

/** Herkunft und Name eines neuen Spielers in dieser Spielklasse */
export function playerIdentity(rng: Rng, level = DEFAULT_LEVEL): Identity {
  const sub = fork(rng)
  if (sub.chance(foreignShare(level))) return foreignIdentity(sub, level <= 3 ? PRO_WEIGHTS : AMATEUR_WEIGHTS)
  return germanIdentity(sub, ROOTS_SHARE, false)
}

/** Name eines Trainers oder Mitarbeiters (meist Deutsche, ältere Vornamen) */
export function coachIdentity(rng: Rng, level = DEFAULT_LEVEL): Identity {
  const sub = fork(rng)
  if (sub.chance(coachForeignShare(level))) return foreignIdentity(sub, COACH_WEIGHTS)
  return germanIdentity(sub, 0.12, true)
}

/** Spieler eines Vereins im Ausland: Namen aus der Liste des Landes */
export function countryIdentity(rng: Rng, country: string, pool: NamePool): Identity {
  const sub = fork(rng)
  const [firstName, lastName] = nameFrom(sub, pool.first, pool.last)
  return { firstName, lastName, nation: country }
}

export function fullName(id: Pick<Identity, 'firstName' | 'lastName'>): string {
  return `${id.firstName} ${id.lastName}`
}

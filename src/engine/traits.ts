// Spielereigenschaften: 0–2 je Spieler, fest aus ID und Position (wie die
// Gesichter, nichts davon im Speicherstand). Sie wirken in der Match-Engine
// (Schütze, Vorlage, Abschluss, Karten, Verletzungen, Kraft, Mannschaftsteile),
// beim Training und im Ticker.
import type { MatchEventType, Player, Position, SetPiece, TraitId } from '../types'
import { createRng } from './rng'

export type { TraitId }

export interface TraitDef {
  label: string
  /** Wirkung in einem Satz */
  text: string
  negative?: boolean
  /** relative Häufigkeit je Position (fehlt = kommt nicht vor) */
  weights: Partial<Record<Position, number>>
}

const ALL = (w: number): Partial<Record<Position, number>> => ({ TW: w, IV: w, AV: w, ZM: w, OM: w, FL: w, ST: w })

export const TRAITS: Record<TraitId, TraitDef> = {
  kopfball: { label: 'Kopfballstark', text: 'Gefährlich bei hohen Bällen: kommt öfter zum Abschluss und hilft hinten.', weights: { IV: 3, ST: 2.5, ZM: 0.5, AV: 0.5 } },
  schnell: { label: 'Schnell', text: 'Stark im Angriff und über die Flügel, trifft etwas öfter.', weights: { FL: 3, AV: 2, ST: 2, OM: 0.5 } },
  techniker: { label: 'Techniker', text: 'Sicher am Ball: stärkt das Mittelfeld.', weights: { OM: 3, ZM: 2, FL: 2, ST: 1 } },
  torjaeger: { label: 'Torjäger', text: 'Kommt oft zum Abschluss und verwandelt besser.', weights: { ST: 3, OM: 1 } },
  spielmacher: { label: 'Spielmacher', text: 'Bereitet viele Tore vor und lenkt das Spiel.', weights: { ZM: 2.5, OM: 2.5 } },
  zweikampf: { label: 'Zweikampfstark', text: 'Stärkt die Abwehr, sieht aber etwas öfter Gelb.', weights: { IV: 2.5, ZM: 2, AV: 1.5 } },
  fuehrung: { label: 'Führungsspieler', text: 'Reißt die Mannschaft mit: +1 % Stärke, solange er spielt (höchstens zwei zählen).', weights: { ...ALL(0.6), TW: 0.8, IV: 0.9 } },
  standard: { label: 'Standardspezialist', text: 'Gefährlich bei direkten Freistößen.', weights: { OM: 1.5, ZM: 1.2, FL: 1, ST: 0.6 } },
  ausdauer: { label: 'Ausdauernd', text: 'Verliert im Spiel weniger Kraft.', weights: { ZM: 1.5, AV: 1.5, FL: 1, OM: 0.5 } },
  robust: { label: 'Robust', text: 'Verletzt sich selten.', weights: ALL(0.6) },
  fleissig: { label: 'Trainingsfleißig', text: 'Entwickelt sich im Training schneller.', weights: ALL(0.6) },
  reflexe: { label: 'Glanzparaden', text: 'Starke Reflexe: der Torwart hält mehr.', weights: { TW: 3 } },
  elfmeterkiller: { label: 'Elfmeterkiller', text: 'Hält Elfmeter öfter als andere Torhüter.', weights: { TW: 2 } },
  anfaellig: { label: 'Verletzungsanfällig', text: 'Verletzt sich mehr als doppelt so oft.', negative: true, weights: ALL(0.7) },
  heissporn: { label: 'Heißsporn', text: 'Sieht deutlich öfter Gelb und Rot.', negative: true, weights: { IV: 1, ZM: 1, AV: 0.8, ST: 0.6, OM: 0.3, FL: 0.3 } },
}

export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[]

const cache = new Map<string, TraitId[]>()

/** Eigenschaften eines Spielers (fest je ID und Position) */
export function traitsOf(p: Pick<Player, 'id' | 'position'>): TraitId[] {
  const key = `${p.id}|${p.position}`
  const hit = cache.get(key)
  if (hit) return hit
  const rng = createRng(`traits:${key}`)
  const r = rng.random()
  const count = r < 0.45 ? 0 : r < 0.85 ? 1 : 2
  const out: TraitId[] = []
  for (let i = 0; i < count; i++) {
    const pool = TRAIT_IDS.filter((t) => !out.includes(t) && (TRAITS[t].weights[p.position] ?? 0) > 0)
    // Robust und verletzungsanfällig schließen sich aus
    const allowed = pool.filter((t) => !(t === 'robust' && out.includes('anfaellig')) && !(t === 'anfaellig' && out.includes('robust')))
    if (allowed.length === 0) break
    out.push(rng.weighted(allowed, (t) => TRAITS[t].weights[p.position] ?? 0))
  }
  if (cache.size > 20_000) cache.clear()
  cache.set(key, out)
  return out
}

const has = (traits: readonly TraitId[] | undefined, t: TraitId) => !!traits && traits.includes(t)

// ---------------------------------------------------------------- Wirkung im Spiel

/** Faktoren auf Angriff, Mittelfeld, Abwehr und Torwart eines Spielers */
export function ratingMods(traits: readonly TraitId[] | undefined): { att: number; mid: number; def: number; gk: number } {
  const m = { att: 1, mid: 1, def: 1, gk: 1 }
  if (!traits || traits.length === 0) return m
  if (has(traits, 'techniker')) m.mid *= 1.06
  if (has(traits, 'spielmacher')) m.mid *= 1.04
  if (has(traits, 'zweikampf')) m.def *= 1.06
  if (has(traits, 'kopfball')) {
    m.att *= 1.02
    m.def *= 1.02
  }
  if (has(traits, 'schnell')) m.att *= 1.04
  if (has(traits, 'torjaeger')) m.att *= 1.03
  if (has(traits, 'reflexe')) m.gk *= 1.05
  return m
}

/** Gewicht bei der Wahl des Schützen */
export function shooterWeight(traits: readonly TraitId[] | undefined): number {
  return (has(traits, 'kopfball') ? 1.3 : 1) * (has(traits, 'torjaeger') ? 1.25 : 1)
}

/** Faktor auf die Torchance aus dem Spiel heraus */
export function finishing(traits: readonly TraitId[] | undefined): number {
  return (has(traits, 'torjaeger') ? 1.12 : 1) * (has(traits, 'kopfball') ? 1.04 : 1) * (has(traits, 'schnell') ? 1.04 : 1)
}

/** Gewicht bei der Wahl des Vorlagengebers */
export function assistWeight(traits: readonly TraitId[] | undefined): number {
  return has(traits, 'spielmacher') ? 1.6 : 1
}

/** Gewicht bei Karten */
export function cardWeight(traits: readonly TraitId[] | undefined): number {
  return (has(traits, 'heissporn') ? 2 : 1) * (has(traits, 'zweikampf') ? 1.2 : 1)
}

/** Faktor auf das Verletzungsrisiko */
export function injuryWeight(traits: readonly TraitId[] | undefined): number {
  return has(traits, 'anfaellig') ? 2.2 : has(traits, 'robust') ? 0.45 : 1
}

/** Faktor auf den Kraftverlust */
export function drainWeight(traits: readonly TraitId[] | undefined): number {
  return has(traits, 'ausdauer') ? 0.8 : 1
}

/** Faktor auf den Flügelanteil */
export function wingWeight(traits: readonly TraitId[] | undefined): number {
  return has(traits, 'schnell') ? 1.1 : 1
}

/** Mannschaftsstärke durch Führungsspieler auf dem Platz (höchstens zwei zählen) */
export function leaderBoost(count: number): number {
  return 1 + 0.01 * Math.min(2, Math.max(0, count))
}

/** Bonus auf das Freistoßgefühl */
export function freekickBonus(traits: readonly TraitId[] | undefined): number {
  return has(traits, 'standard') ? 10 : 0
}

/** Abzug auf die Elfmeter-Trefferquote gegen diesen Torwart */
export function penaltyKeeperMalus(traits: readonly TraitId[] | undefined): number {
  return has(traits, 'elfmeterkiller') ? 0.08 : 0
}

/** Faktor auf die Entwicklung im Training */
export function trainingWeight(traits: readonly TraitId[] | undefined): number {
  return has(traits, 'fleissig') ? 1.5 : 1
}

/**
 * Eigenschaft, die ein Ereignis prägt (für den Ticker). Ohne Zufall: dieselben
 * Eingaben geben immer dasselbe Ergebnis.
 */
export function eventTrait(
  type: MatchEventType,
  traits: readonly TraitId[] | undefined,
  minute: number,
  setPiece?: SetPiece,
  keeperTraits?: readonly TraitId[],
): TraitId | undefined {
  if (type === 'goal') {
    if (setPiece === 'freekick' && has(traits, 'standard')) return 'standard'
    if (setPiece) return undefined
    if (has(traits, 'kopfball') && minute % 3 !== 0) return 'kopfball'
    if (has(traits, 'torjaeger') && minute % 2 === 0) return 'torjaeger'
    if (has(traits, 'schnell') && minute % 3 === 1) return 'schnell'
    if (has(traits, 'techniker') && minute % 4 === 0) return 'techniker'
    return undefined
  }
  if (type === 'save') {
    if (setPiece === 'penalty' && has(keeperTraits, 'elfmeterkiller')) return 'elfmeterkiller'
    if (has(keeperTraits, 'reflexe') && minute % 2 === 0) return 'reflexe'
    return undefined
  }
  if ((type === 'yellow' || type === 'red' || type === 'secondYellow') && has(traits, 'heissporn')) return 'heissporn'
  if (type === 'injury' && has(traits, 'anfaellig')) return 'anfaellig'
  return undefined
}

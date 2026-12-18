// Gegner-KI: Aufstellung und Taktik der computergesteuerten Vereine.
import type { Player, PlayStyle, Pressing, Tactics } from '../types'
import { aiInstruction } from './instructions'
import { autoLineup, bestFormation, chooseBench, isAvailable } from './lineup'
import type { Rng } from './rng'

/** Durchschnittliche Stärke der besten Elf (nur verfügbare Spieler) */
export function squadStrength(squad: Player[]): number {
  const available = squad.filter(isAvailable)
  if (available.length === 0) return 0
  const f = bestFormation(available)
  const ids = autoLineup(available, f).filter((x): x is string => !!x)
  const byId = new Map(available.map((p) => [p.id, p]))
  return ids.reduce((s, id) => s + (byId.get(id)?.strength ?? 0), 0) / Math.max(1, ids.length)
}

/**
 * Taktik der KI: beste Formation für den Kader, Spielstil nach Kräfteverhältnis,
 * Pressing nach Alter, Spielanweisung passend zum Stil und etwas Zufall.
 */
export function aiTactics(squad: Player[], ownStrength: number, oppStrength: number, isHome: boolean, rng: Rng): Tactics {
  const formation = bestFormation(squad.filter(isAvailable))
  const style = aiStyle(ownStrength, oppStrength, isHome)
  const avgAge = squad.reduce((s, p) => s + p.age, 0) / Math.max(1, squad.length)
  const pressingOptions: Pressing[] = avgAge < 25.5 ? ['hoch', 'hoch', 'mittel'] : avgAge > 28 ? ['niedrig', 'mittel', 'mittel'] : ['mittel', 'mittel', 'hoch', 'niedrig']
  const pressing = rng.pick(pressingOptions)
  return { formation, style, pressing, instruction: aiInstruction(style, rng) }
}

/** Spielstil der KI nach Kräfteverhältnis: wer klar stärker ist, greift an */
export function aiStyle(ownStrength: number, oppStrength: number, isHome: boolean): PlayStyle {
  const diff = ownStrength - oppStrength + (isHome ? 2 : -2)
  return diff > 4 ? 'offensiv' : diff < -5 ? 'defensiv' : 'ausgewogen'
}

/** Aufstellung und Bank der KI für eine Taktik */
export function aiLineup(squad: Player[], tactics: Tactics): { lineup: (string | null)[]; bench: string[] } {
  const lineup = autoLineup(squad, tactics.formation)
  return { lineup, bench: chooseBench(squad, lineup) }
}

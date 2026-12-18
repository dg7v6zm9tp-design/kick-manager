// Spielanweisungen und Rollen. Eine Anweisung legt fest, wie die Mannschaft
// angreift; ob sie hilft, hängt vom Gegner ab (Spielstil, Pressing,
// Formation) und vom eigenen Kader. Rollen bestimmen Kapitän, Elfmeter- und
// Freistoßschützen; ohne Vorgabe wählt die Mannschaft selbst.
import { fiveAtBack } from './formations'
import type { Instruction, Player, PlayStyle, Position, Roles, RoleKey, Tactics } from '../types'
import type { Rng } from './rng'

export interface InstructionDef {
  id: Instruction
  label: string
  text: string
  pros: string[]
  cons: string[]
}

export const INSTRUCTIONS: Record<Instruction, InstructionDef> = {
  normal: {
    id: 'normal',
    label: 'Keine Vorgabe',
    text: 'Die Mannschaft spielt ihr gewohntes Spiel.',
    pros: ['Keine Schwäche gegen bestimmte Gegner'],
    cons: ['Kein besonderer Vorteil'],
  },
  konter: {
    id: 'konter',
    label: 'Konter',
    text: 'Ball erobern und schnell umschalten.',
    pros: ['Mehr und bessere Chancen gegen offensive Gegner', 'Stark gegen hohes Pressing'],
    cons: ['Weniger Ballbesitz', 'Gegen defensive Gegner fehlt der Raum'],
  },
  fluegel: {
    id: 'fluegel',
    label: 'Flügelspiel',
    text: 'Über Außenverteidiger und Flügelspieler.',
    pros: ['Mehr Chancen mit Viererkette und Flügelspielern'],
    cons: ['Flanken sind schwerer zu verwerten', 'Schwach gegen eine Fünferkette und ohne Flügelspieler'],
  },
  lang: {
    id: 'lang',
    label: 'Lange Bälle',
    text: 'Das Mittelfeld überspielen, schnell in die Spitze.',
    pros: ['Überspielt hohes Pressing', 'Gefährlich mit starkem Angriff gegen schwache Abwehr'],
    cons: ['Weniger Ballbesitz', 'Gegen starke Innenverteidiger wenig Torgefahr'],
  },
  ballbesitz: {
    id: 'ballbesitz',
    label: 'Ballbesitz',
    text: 'Kurzpässe, Geduld, den Gegner laufen lassen.',
    pros: ['Mehr Ballbesitz', 'Der Gegner kommt seltener zu Chancen'],
    cons: ['Weniger eigene Chancen', 'Fehleranfällig gegen hohes Pressing'],
  },
}

export const INSTRUCTION_LIST: Instruction[] = ['normal', 'konter', 'fluegel', 'lang', 'ballbesitz']

export function instructionOf(t: Pick<Tactics, 'instruction'>): Instruction {
  return t.instruction ?? 'normal'
}

/** Faktoren einer Anweisung im Spiel, 1 = neutral */
export interface InstructionEffect {
  /** Mittelfeld, also Ballbesitz */
  mid: number
  /** Chancen, wenn die eigene Mannschaft den Ball hat */
  chance: number
  /** Torwahrscheinlichkeit je Abschluss */
  goal: number
  /** Chancen des Gegners */
  oppChance: number
}

export const NEUTRAL_EFFECT: InstructionEffect = { mid: 1, chance: 1, goal: 1, oppChance: 1 }

export interface InstructionContext {
  own: Tactics
  opp: Tactics
  /** Flügelstärke: Außenverteidiger und Flügelspieler, gemessen am Mannschaftsschnitt (≈ Anzahl) */
  wings: number
  /** eigener Angriff im Verhältnis zur gegnerischen Abwehr */
  attVsDef: number
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

/** Wirkung der eigenen Anweisung gegen diesen Gegner */
export function instructionEffect(ctx: InstructionContext): InstructionEffect {
  const { opp } = ctx
  switch (instructionOf(ctx.own)) {
    case 'konter': {
      let chance = 1.06
      if (opp.style === 'offensiv') chance += 0.1
      if (opp.style === 'defensiv') chance -= 0.12
      if (opp.pressing === 'hoch') chance += 0.05
      return { mid: 0.94, chance, goal: 1.04, oppChance: 1 }
    }
    case 'fluegel': {
      let chance = 0.9 + 0.045 * ctx.wings
      if (fiveAtBack(opp.formation)) chance -= 0.08
      return { mid: 1, chance, goal: 0.97, oppChance: 1 }
    }
    case 'lang': {
      const chance = 1.07 + (opp.pressing === 'hoch' ? 0.1 : 0)
      const goal = 0.97 * clamp(Math.sqrt(ctx.attVsDef), 0.85, 1.15)
      return { mid: 0.95, chance, goal, oppChance: 1 }
    }
    case 'ballbesitz':
      if (opp.pressing === 'hoch') return { mid: 1, chance: 0.93, goal: 1, oppChance: 1.06 }
      return { mid: 1.04, chance: 0.94, goal: 1, oppChance: 0.97 }
    default:
      return NEUTRAL_EFFECT
  }
}

/** Anweisung der KI: passend zum Spielstil, mit etwas Zufall */
export function aiInstruction(style: PlayStyle, rng: Rng): Instruction {
  const options: Record<PlayStyle, Instruction[]> = {
    defensiv: ['konter', 'konter', 'lang', 'normal'],
    ausgewogen: ['normal', 'normal', 'fluegel', 'ballbesitz', 'konter'],
    offensiv: ['ballbesitz', 'fluegel', 'fluegel', 'normal'],
  }
  return rng.pick(options[style])
}

// ---------------------------------------------------------------- Rollen

export const ROLE_LABEL: Record<RoleKey, string> = {
  captain: 'Kapitän',
  penalty: 'Elfmeterschütze',
  freekick: 'Freistoßschütze',
}
export const ROLE_KEYS: RoleKey[] = ['captain', 'penalty', 'freekick']

type Skilled = Pick<Player, 'position' | 'strength' | 'form'>

const PENALTY_BONUS: Record<Position, number> = { ST: 12, OM: 10, FL: 8, ZM: 6, AV: 2, IV: 0, TW: -40 }
const FREEKICK_BONUS: Record<Position, number> = { OM: 12, ZM: 9, FL: 9, ST: 6, AV: 5, IV: 0, TW: -40 }

/** Sicherheit vom Punkt: Abschluss zählt am meisten, Torhüter schießen zuletzt */
export function penaltySkill(p: Skilled): number {
  return p.strength + PENALTY_BONUS[p.position] + p.form
}

/** Gefühl für direkte Freistöße: offensive Mittelfeldspieler vorn */
export function freekickSkill(p: Skilled): number {
  return p.strength + FREEKICK_BONUS[p.position] + p.form
}

/** Führungsstärke: Erfahrung (Alter) und Stärke */
export function captainSkill(p: Pick<Player, 'strength' | 'age'>): number {
  return p.strength + Math.min(12, Math.max(0, p.age - 21)) * 1.5
}

/** Bonus auf die Mannschaftsstärke, solange der Kapitän auf dem Platz steht (1,01 bis 1,02) */
export function captainBonus(age: number): number {
  return 1.01 + 0.01 * clamp((age - 22) / 10, 0, 1)
}

const SKILL: Record<RoleKey, (p: Player) => number> = {
  captain: captainSkill,
  penalty: penaltySkill,
  freekick: freekickSkill,
}

/** Bester Kandidat für eine Rolle */
export function bestFor(role: RoleKey, players: Player[]): Player | undefined {
  let best: Player | undefined
  for (const p of players) if (!best || SKILL[role](p) > SKILL[role](best) || (SKILL[role](p) === SKILL[role](best) && p.id < best.id)) best = p
  return best
}

/**
 * Rollen für ein Spiel: die Vorgabe, wenn der Spieler im Aufgebot ist,
 * sonst der Beste der Startelf.
 */
export function resolveRoles(roles: Roles | undefined, starters: Player[], squad: Player[]): Roles {
  const inSquad = new Set(squad.map((p) => p.id))
  const out: Roles = {}
  for (const key of ROLE_KEYS) {
    const chosen = roles?.[key]
    const id = chosen && inSquad.has(chosen) ? chosen : bestFor(key, starters)?.id
    if (id) out[key] = id
  }
  return out
}

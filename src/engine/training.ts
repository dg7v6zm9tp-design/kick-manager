// Training: Der Wochenschwerpunkt des eigenen Vereins wirkt auf Form,
// Entwicklung, Verletzungsrisiko und Spielstärke. Jeder Schwerpunkt außer
// „Ausgewogen“ hat Vor- und Nachteile. Die KI-Vereine trainieren ausgewogen.
import type { GameState, Player, TrainingFocus } from '../types'
import type { SideMods } from './match'
import { playerName, squadOf } from './query'
import type { Rng } from './rng'
import { coTraining, staffLevel } from './staff'
import { trainingStage } from './facilities'
import { trainingWeight, traitsOf } from './traits'
import { playerValue } from './value'
import { youthSquad } from './youth'

/** Bis zu diesem Alter wirkt die Talentförderung */
export const YOUNG_MAX_AGE = 23
/** Ab diesem Alter zählt ein Spieler als Routinier */
export const VETERAN_AGE = 28
/** Bei diesem Abstand zum Potenzial wirkt die Talentförderung voll */
const FULL_GAP = 10

export interface TrainingDef {
  id: TrainingFocus
  label: string
  /** ein Satz zur Idee */
  text: string
  pros: string[]
  cons: string[]
  /** Faktoren im Spiel */
  mods: Required<SideMods>
  /** Formtendenz je Spieltag: Wahrscheinlichkeit für +1 (negativ: für −1) */
  form: number
  /** zusätzliche Formtendenz für Routiniers */
  veteranForm: number
  /** Chance je Spieltag auf +1 Stärke für junge Spieler und die U19 (bei vollem Abstand zum Potenzial) */
  growth: number
  /** Chance je Spieltag, dass ein Verletzter ein Spiel früher zurückkommt */
  healing: number
  /** Faktor für die Erholung zwischen den Spielen */
  recovery: number
}

const NEUTRAL: Required<SideMods> = { injury: 1, drain: 1, cohesion: 1, setPieces: 1, keeper: 1 }

export const TRAINING: Record<TrainingFocus, TrainingDef> = {
  ausgewogen: {
    id: 'ausgewogen',
    label: 'Ausgewogen',
    text: 'Von allem etwas.',
    pros: ['Keine Nachteile'],
    cons: ['Keine Vorteile'],
    mods: NEUTRAL,
    form: 0,
    veteranForm: 0,
    growth: 0,
    healing: 0,
    recovery: 1,
  },
  kondition: {
    id: 'kondition',
    label: 'Kondition',
    text: 'Läufe, Kraft und Ausdauer.',
    pros: ['40 % weniger Verletzungen', 'Verletzte sind schneller fit', 'Mehr Kraft in der Schlussphase', 'Schnellere Erholung zwischen den Spielen'],
    cons: ['Schwere Beine: Die Form sinkt leicht'],
    mods: { injury: 0.6, drain: 0.8, cohesion: 1, setPieces: 1, keeper: 1 },
    form: -0.06,
    veteranForm: 0,
    growth: 0,
    healing: 0.35,
    recovery: 1.25,
  },
  taktik: {
    id: 'taktik',
    label: 'Taktik',
    text: 'Laufwege, Pressing und Standards.',
    pros: ['Eingespielte Abläufe: Die Mannschaft spielt 2 % stärker', 'Einstudierte Standards: mehr Tore nach Freistößen und Elfmetern'],
    cons: ['Weniger Ausdauer: Die Spieler werden im Spiel schneller müde'],
    mods: { injury: 1, drain: 1.15, cohesion: 1.02, setPieces: 1.2, keeper: 1 },
    form: 0,
    veteranForm: 0,
    growth: 0,
    healing: 0,
    recovery: 1,
  },
  spielvorbereitung: {
    id: 'spielvorbereitung',
    label: 'Spielvorbereitung',
    text: 'Intensive Einheiten unter Wettkampfbedingungen.',
    pros: ['Die Form steigt'],
    cons: ['30 % mehr Verletzungen', 'Weniger Erholung zwischen den Spielen'],
    mods: { injury: 1.3, drain: 1, cohesion: 1, setPieces: 1, keeper: 1 },
    form: 0.12,
    veteranForm: 0,
    growth: 0,
    healing: 0,
    recovery: 0.85,
  },
  talente: {
    id: 'talente',
    label: 'Talentförderung',
    text: 'Einzeltraining für junge Spieler.',
    pros: [`Spieler bis ${YOUNG_MAX_AGE} und die U19 werden schon während der Saison stärker`],
    cons: [`Routiniers ab ${VETERAN_AGE} fühlen sich vernachlässigt: Ihre Form sinkt`],
    mods: NEUTRAL,
    form: 0,
    veteranForm: -0.12,
    growth: 0.1,
    healing: 0,
    recovery: 1,
  },
}

export const TRAINING_LIST = Object.keys(TRAINING) as TrainingFocus[]

export function isTrainingFocus(x: unknown): x is TrainingFocus {
  return typeof x === 'string' && x in TRAINING
}

/** Faktoren für das Spiel des eigenen Vereins */
export function trainingMods(focus: TrainingFocus): SideMods {
  return { ...TRAINING[focus].mods }
}

/** Chance auf +1 Stärke an einem Spieltag */
export function growthChance(focus: TrainingFocus, p: Player): number {
  const gap = p.potential - p.strength
  if (gap <= 0 || p.age > YOUNG_MAX_AGE) return 0
  return TRAINING[focus].growth * Math.min(1, gap / FULL_GAP)
}

/** Formtendenz eines Spielers an einem Spieltag */
export function formChance(focus: TrainingFocus, p: Player): number {
  const def = TRAINING[focus]
  return def.form + (p.age >= VETERAN_AGE ? def.veteranForm : 0)
}

/** Zusätzliche Entwicklung durch das Trainingsgelände: nur bis 21 Jahre und mit Luft nach oben */
export function groundGrowth(chance: number, p: Player): number {
  const gap = p.potential - p.strength
  if (chance <= 0 || gap <= 0 || p.age > 21) return 0
  return chance * Math.min(1, gap / FULL_GAP)
}

/**
 * Eine Trainingswoche des eigenen Vereins (vor dem Ligaspieltag): Form,
 * Heilung und Entwicklung. Gibt die Spieler zurück, die stärker geworden sind.
 * Bei „Ausgewogen“ wird kein Zufall verbraucht.
 */
export function applyTraining(state: GameState, rng: Rng): Player[] {
  const focus = state.training
  const def = TRAINING[focus]
  const ground = trainingStage(state)
  const boost = coTraining(staffLevel(state, 'co')) * ground.training
  const improved: Player[] = []
  for (const p of squadOf(state, state.userTeamId)) {
    const f = formChance(focus, p) * boost
    if (f !== 0 && rng.chance(Math.abs(f))) p.form = Math.max(1, Math.min(10, p.form + Math.sign(f)))
    if (def.healing > 0 && p.injuredMatches > 0 && rng.chance(def.healing)) p.injuredMatches--
  }
  for (const p of [...squadOf(state, state.userTeamId), ...youthSquad(state)]) {
    const g = (growthChance(focus, p) * boost + groundGrowth(ground.growth, p)) * trainingWeight(traitsOf(p))
    if (g > 0 && rng.chance(g)) {
      p.strength++
      p.marketValue = playerValue(p)
      improved.push(p)
    }
  }
  return improved
}

/** Meldung zur Talentförderung: Profis mit Namen, die U19 zusammengefasst */
export function trainingNews(improved: Player[], youthTeamIds: string[] = []): string | null {
  if (improved.length === 0) return null
  const pros = improved.filter((p) => p.teamId === null || !youthTeamIds.includes(p.teamId))
  const youth = improved.length - pros.length
  const parts = pros.map((p) => `${playerName(p)} (jetzt Stärke ${p.strength})`)
  if (youth > 0) parts.push(youth === 1 ? 'ein Talent der Akademie' : `${youth} Talente der Akademie`)
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}` : parts[0]
  return `Talentförderung: ${list} ${improved.length === 1 ? 'hat' : 'haben'} sich verbessert.`
}

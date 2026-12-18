// Erfundene Gesichter: jeder Spieler bekommt aus seiner ID und seinem Namen ein
// festes Gesicht. Nichts davon wird gespeichert – dieselben Eingaben ergeben immer
// dasselbe Gesicht. Mit dem Alter kommen Bart, graue Haare, Geheimratsecken und Falten.
import type { Player } from '../types'
import { createRng, type Rng } from './rng'

export type HairStyle =
  | 'glatze'
  | 'stoppel'
  | 'kurz'
  | 'seitenscheitel'
  | 'tolle'
  | 'pony'
  | 'locken'
  | 'afro'
  | 'lang'
  | 'dutt'
  | 'zoepfe'

export type BeardStyle = 'kein' | 'stoppeln' | 'kurz' | 'voll' | 'kinnbart' | 'schnurrbart'

export interface Face {
  skin: string
  /** Kopfform 0–4 */
  head: number
  hair: HairStyle
  /** Haarfarbe mit Grauanteil bereits eingemischt */
  hairColor: string
  /** 0 = kein Grau … 1 = stark ergraut */
  grey: number
  /** Geheimratsecken: 0 keine, 1 leicht, 2 stark (Haare nur noch an den Seiten) */
  recede: 0 | 1 | 2
  eyes: number
  eyeColor: string
  brows: number
  nose: number
  mouth: number
  ears: number
  beard: BeardStyle
  /** Falten: 0 keine, 1 leicht, 2 deutlich */
  wrinkles: 0 | 1 | 2
  freckles: boolean
}

/** Hauttöne von hell bis dunkel */
export const SKIN_TONES = ['#f6d7c3', '#eec2a2', '#e0ab88', '#c98f68', '#ad7550', '#8c593a', '#6a4129', '#4a2d1c'] as const
const SKIN_WEIGHTS = [12, 18, 18, 13, 10, 8, 7, 5]

const HAIR = {
  schwarz: '#1c1714',
  dunkelbraun: '#3b2a20',
  braun: '#5e4130',
  hellbraun: '#8a6443',
  dunkelblond: '#a98455',
  blond: '#d3b06f',
  rot: '#a24a24',
  kupfer: '#7a3420',
} as const
type HairColorName = keyof typeof HAIR
const GREY = '#b4b4b4'

const EYE = {
  dunkelbraun: '#3b2417',
  braun: '#6b4423',
  haselnuss: '#7d6a3a',
  gruen: '#5f7f4f',
  blau: '#4f7fb0',
  grau: '#7c8a96',
} as const
type EyeColorName = keyof typeof EYE

/** Haarfarben je nach Hautton (helle Haut: auch blond und rot) */
function hairWeights(skin: number): Record<HairColorName, number> {
  if (skin >= 4) return { schwarz: 60, dunkelbraun: 35, braun: 5, hellbraun: 0, dunkelblond: 0, blond: 0, rot: 0, kupfer: 0 }
  if (skin >= 2) return { schwarz: 25, dunkelbraun: 35, braun: 25, hellbraun: 10, dunkelblond: 5, blond: 0, rot: 0, kupfer: 0 }
  return { schwarz: 8, dunkelbraun: 22, braun: 25, hellbraun: 15, dunkelblond: 14, blond: 11, rot: 3, kupfer: 2 }
}

function eyeWeights(skin: number): Record<EyeColorName, number> {
  if (skin >= 3) return { dunkelbraun: 70, braun: 30, haselnuss: 0, gruen: 0, blau: 0, grau: 0 }
  return { dunkelbraun: 20, braun: 25, haselnuss: 12, gruen: 10, blau: 25, grau: 8 }
}

/** Frisuren; Afro und Zöpfe häufiger bei krausem Haar (dunklere Hauttöne) */
function hairStyleWeights(skin: number): Record<HairStyle, number> {
  const textured = skin >= 5
  return {
    glatze: 5,
    stoppel: 12,
    kurz: 22,
    seitenscheitel: 12,
    tolle: 10,
    pony: 8,
    locken: textured ? 14 : 7,
    afro: textured ? 14 : 1,
    lang: 4,
    dutt: 3,
    zoepfe: textured ? 9 : 0,
  }
}

const BEARD_WEIGHTS: Record<BeardStyle, number> = { kein: 40, stoppeln: 22, kurz: 14, voll: 8, kinnbart: 11, schnurrbart: 5 }

function pickWeighted<K extends string>(rng: Rng, weights: Record<K, number>): K {
  const keys = (Object.keys(weights) as K[]).filter((k) => weights[k] > 0)
  return rng.weighted(keys, (k) => weights[k])
}

/** Mischt zwei Hex-Farben (t = 0 → a, t = 1 → b) */
export function mixColor(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16))
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

/** Frisuren mit Haaransatz über der Stirn – nur diese bekommen Geheimratsecken */
const RECEDING_STYLES: readonly HairStyle[] = ['stoppel', 'kurz', 'seitenscheitel', 'tolle', 'pony', 'locken']

/**
 * Gesicht eines Spielers. Hängt nur von ID, Name und Alter ab; die Grundzüge
 * bleiben ein Leben lang gleich, auch nach einem Vereinswechsel.
 */
export function faceOf(p: Pick<Player, 'id' | 'firstName' | 'lastName' | 'age'>): Face {
  const rng = createRng(`face:${p.id}|${p.firstName} ${p.lastName}`)
  // Feste Reihenfolge der Ziehungen: neue Merkmale immer hinten anhängen
  const skinIdx = rng.weighted([0, 1, 2, 3, 4, 5, 6, 7], (i) => SKIN_WEIGHTS[i])
  const head = rng.int(0, 4)
  let hair = pickWeighted(rng, hairStyleWeights(skinIdx))
  const baseHair = HAIR[pickWeighted(rng, hairWeights(skinIdx))]
  const eyeColor = EYE[pickWeighted(rng, eyeWeights(skinIdx))]
  const eyes = rng.int(0, 3)
  const brows = rng.int(0, 2)
  const nose = rng.int(0, 3)
  const mouth = rng.int(0, 3)
  const ears = rng.int(0, 1)
  const beardTrait = pickWeighted(rng, BEARD_WEIGHTS)
  const greyAge = rng.int(30, 42)
  const recedeAge = rng.int(25, 48)
  const freckles = skinIdx <= 1 && rng.chance(0.18)

  const age = p.age
  // Bart: unter 18 keiner, mit 18 höchstens Stoppeln
  const beard: BeardStyle = age < 18 || beardTrait === 'kein' ? 'kein' : age === 18 ? 'stoppeln' : beardTrait
  // Kahl rasiert erst als Erwachsener
  if (hair === 'glatze' && age < 19) hair = 'stoppel'
  const grey = Math.max(0, Math.min(1, (age - greyAge + 1) / 5))
  const hairColor = grey > 0 ? mixColor(baseHair, GREY, grey * 0.7) : baseHair
  const recede: 0 | 1 | 2 = !RECEDING_STYLES.includes(hair) || age < recedeAge ? 0 : age < recedeAge + 5 ? 1 : 2
  const wrinkles: 0 | 1 | 2 = age >= 34 ? 2 : age >= 30 ? 1 : 0

  return {
    skin: SKIN_TONES[skinIdx],
    head,
    hair,
    hairColor,
    grey,
    recede,
    eyes,
    eyeColor,
    brows,
    nose,
    mouth,
    ears,
    beard,
    wrinkles,
    freckles,
  }
}

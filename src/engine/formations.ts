// Formationen: Standard aus src/data/formations.ts, dazu eigene Formationen.
// Eine eigene Formation trägt ihre zehn Feldspieler-Positionen im Code
// ("eigen:x-y.x-y…"), die Rolle jedes Slots folgt aus seiner Lage auf dem Feld.
// So braucht die Engine keinen zusätzlichen Zustand, um sie zu spielen.
import { FORMATION_LIST, FORMATIONS, type Slot } from '../data/formations'
import type { CustomFormation, Formation, GameState, Position, SavedFormation, StandardFormation } from '../types'
import type { TransferResult } from './transfers'

export const CUSTOM_PREFIX = 'eigen:'
export const MAX_CUSTOM = 6
export const MAX_NAME = 24
/** Torwart steht fest */
export const KEEPER: Slot = { pos: 'TW', x: 50, y: 92 }
/** erlaubter Bereich der Feldspieler (Prozent der Feldbreite bzw. -länge, y = 0 gegnerisches Tor) */
export const FIELD = { minX: 6, maxX: 94, minY: 12, maxY: 84 } as const

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function isCustom(f: Formation): f is CustomFormation {
  return f.startsWith(CUSTOM_PREFIX)
}

/**
 * Rolle nach Lage: außen (x < 22 oder > 78) hinten Außenverteidiger, vorne Flügelspieler;
 * zentral von hinten nach vorn Innenverteidiger, zentrales und offensives Mittelfeld, Sturm.
 * Passt zu allen Standardformationen.
 */
export function slotRole(x: number, y: number): Position {
  const wide = x < 22 || x > 78
  if (y >= 62) return wide ? 'AV' : 'IV'
  if (y >= 50) return wide ? 'AV' : 'ZM'
  if (y >= 30) return wide ? 'FL' : 'OM'
  return wide ? 'FL' : 'ST'
}

/** Feldspieler sortiert: hinten zuerst, dann von links nach rechts */
function canonical(points: { x: number; y: number }[]): { x: number; y: number }[] {
  return points
    .map((p) => ({ x: Math.round(clamp(p.x, FIELD.minX, FIELD.maxX)), y: Math.round(clamp(p.y, FIELD.minY, FIELD.maxY)) }))
    .sort((a, b) => b.y - a.y || a.x - b.x)
}

/** Code einer eigenen Formation aus zehn Feldspieler-Positionen */
export function encodeFormation(points: { x: number; y: number }[]): CustomFormation {
  return `${CUSTOM_PREFIX}${canonical(points)
    .map((p) => `${p.x}-${p.y}`)
    .join('.')}`
}

const CODE = /^eigen:(\d{1,2}-\d{1,2}\.){9}\d{1,2}-\d{1,2}$/

/** Slots einer eigenen Formation (Torwart zuerst) oder null bei ungültigem Code */
export function decodeFormation(code: string): Slot[] | null {
  if (!CODE.test(code)) return null
  const points = code
    .slice(CUSTOM_PREFIX.length)
    .split('.')
    .map((pair) => {
      const [x, y] = pair.split('-').map(Number)
      return { x, y }
    })
  if (points.some((p) => p.x < FIELD.minX || p.x > FIELD.maxX || p.y < FIELD.minY || p.y > FIELD.maxY)) return null
  return [KEEPER, ...canonical(points).map((p) => ({ pos: slotRole(p.x, p.y), x: p.x, y: p.y }))]
}

/** Slots jeder Formation; ein kaputter Code fällt auf 4-4-2 zurück */
export function formationSlots(f: Formation): Slot[] {
  if (!isCustom(f)) return FORMATIONS[f as StandardFormation] ?? FORMATIONS['4-4-2']
  return decodeFormation(f) ?? FORMATIONS['4-4-2']
}

/**
 * Reihen von hinten nach vorn, z. B. "4-2-3-1": die Abwehrreihe sind alle ab Höhe 62, davor
 * beginnt eine neue Reihe, wo die Lücke zum Hintermann mehr als 12 beträgt oder die Reihe
 * sonst tiefer als 20 würde.
 */
export function shapeOf(slots: Slot[]): string {
  const field = slots.filter((s) => s.pos !== 'TW')
  const back = field.filter((s) => s.y >= 62).length
  const ys = field
    .filter((s) => s.y < 62)
    .map((s) => s.y)
    .sort((a, b) => b - a)
  const rows: number[] = back > 0 ? [back] : []
  let top = -Infinity
  let last = -Infinity
  for (const y of ys) {
    if (top === -Infinity || last - y > 12 || top - y > 20) {
      rows.push(0)
      top = y
    }
    rows[rows.length - 1]++
    last = y
  }
  return rows.join('-')
}

/** Anzeigename: Standard wie er heißt, eigene nach gespeichertem Namen oder Form */
export function formationLabel(f: Formation, saved: SavedFormation[] = []): string {
  if (!isCustom(f)) return f
  return saved.find((s) => s.code === f)?.name ?? `Eigene ${shapeOf(formationSlots(f))}`
}

const STANDARD_MOD: Record<StandardFormation, { att: number; mid: number; def: number }> = {
  '4-4-2': { att: 1, mid: 1, def: 1 },
  '4-3-3': { att: 1.05, mid: 0.99, def: 0.97 },
  '3-5-2': { att: 1.01, mid: 1.05, def: 0.96 },
  '4-2-3-1': { att: 1.02, mid: 1.03, def: 0.99 },
  '5-3-2': { att: 0.94, mid: 0.98, def: 1.07 },
}
/** mittlere Höhe der Feldspieler im 4-4-2 */
const BASE_DEPTH = 53.6

/**
 * Zusatzfaktoren der Formation. Eigene Formationen: die Besetzung wirkt schon über die Rollen,
 * dazu je Prozentpunkt höherer Aufstellung +0,5 % Angriff und −0,5 % Abwehr (höchstens ±5 %).
 */
export function formationMod(f: Formation): { att: number; mid: number; def: number } {
  if (!isCustom(f)) return STANDARD_MOD[f as StandardFormation] ?? STANDARD_MOD['4-4-2']
  const outfield = formationSlots(f).filter((s) => s.pos !== 'TW')
  const depth = outfield.reduce((s, x) => s + x.y, 0) / outfield.length
  const shift = clamp((BASE_DEPTH - depth) * 0.005, -0.05, 0.05)
  return { att: 1 + shift, mid: 1, def: 1 - shift }
}

/** Abwehrspieler (IV und AV) */
export function defenders(f: Formation): number {
  return formationSlots(f).filter((s) => s.pos === 'IV' || s.pos === 'AV').length
}

/** Fünferkette: schwächt das Flügelspiel des Gegners */
export function fiveAtBack(f: Formation): boolean {
  return defenders(f) >= 5
}

/** Was gegen eine eigene Formation spricht (leer = spielbar) */
export function customIssues(slots: Slot[]): string[] {
  const out: string[] = []
  const field = slots.filter((s) => s.pos !== 'TW')
  if (field.length !== 10) out.push('Es braucht genau zehn Feldspieler.')
  const count = (...pos: Position[]) => field.filter((s) => pos.includes(s.pos)).length
  const def = count('IV', 'AV')
  if (def < 3) out.push('Mindestens drei Abwehrspieler (IV oder AV).')
  if (def > 5) out.push('Höchstens fünf Abwehrspieler.')
  if (count('ZM', 'OM') < 1) out.push('Mindestens ein zentraler Mittelfeldspieler (ZM oder OM).')
  if (count('ST', 'FL') < 1) out.push('Mindestens ein Stürmer oder Flügelspieler.')
  // Feld ist 68 × 100: x-Prozente sind schmaler
  const close = field.some((a, i) => field.some((b, k) => k > i && Math.hypot((a.x - b.x) * 0.68, a.y - b.y) < 7))
  if (close) out.push('Zwei Spieler stehen zu eng beieinander.')
  return out
}

/** gespeicherte eigene Formationen */
export function savedFormations(state: Pick<GameState, 'formations'>): SavedFormation[] {
  return state.formations ?? []
}

/** Auswahl für die Formationsknöpfe: Standard, gespeicherte eigene und die gerade gespielte */
export function formationChoices(state: Pick<GameState, 'formations'>, current?: Formation): { value: Formation; label: string; custom: boolean }[] {
  const saved = savedFormations(state)
  const out: { value: Formation; label: string; custom: boolean }[] = FORMATION_LIST.map((f) => ({ value: f, label: f, custom: false }))
  for (const f of saved) out.push({ value: f.code, label: f.name, custom: true })
  if (current && isCustom(current) && !saved.some((f) => f.code === current) && decodeFormation(current)) {
    out.push({ value: current, label: formationLabel(current, saved), custom: true })
  }
  return out
}

/** Eigene Formation speichern (gleicher Name oder gleiche Aufstellung wird ersetzt) */
export function saveFormation(prev: GameState, name: string, code: CustomFormation): TransferResult {
  const slots = decodeFormation(code)
  if (!slots) return { state: prev, outcome: 'fehler', message: 'Die Formation ist ungültig.' }
  const issues = customIssues(slots)
  if (issues.length > 0) return { state: prev, outcome: 'fehler', message: issues[0] }
  const label = name.trim().slice(0, MAX_NAME) || `Eigene ${shapeOf(slots)}`
  const list = savedFormations(prev).filter((f) => f.name !== label && f.code !== code)
  if (list.length >= MAX_CUSTOM) return { state: prev, outcome: 'fehler', message: `Höchstens ${MAX_CUSTOM} eigene Formationen – lösche erst eine.` }
  const state = structuredClone(prev)
  state.formations = [...list, { name: label, code }]
  return { state, outcome: 'angenommen', message: `Formation „${label}“ gespeichert.` }
}

/** Eigene Formation löschen; wer sie gerade spielt, behält sie bis zum nächsten Wechsel */
export function deleteFormation(prev: GameState, code: CustomFormation): GameState {
  if (!savedFormations(prev).some((f) => f.code === code)) return prev
  const state = structuredClone(prev)
  state.formations = savedFormations(prev).filter((f) => f.code !== code)
  return state
}

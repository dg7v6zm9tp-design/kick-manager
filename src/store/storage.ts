// Speicherplätze im localStorage. Jeder Zugriff ist abgesichert: Ohne
// localStorage (privater Modus, eingebettete Seite) läuft das Spiel weiter,
// nur ohne automatisches Speichern.
import { parseSave, saveMeta, SaveError, serializeSave, type SaveMeta } from '../engine/save'
import { emptyProgress, parseProgress, type ScenarioProgress } from '../engine/scenarioprogress'
import type { GameState } from '../types'

export const SLOTS = [1, 2, 3] as const
export type SlotId = (typeof SLOTS)[number]

const PREFIX = 'kick-manager:'
const dataKey = (slot: number) => `${PREFIX}slot${slot}`
const metaKey = (slot: number) => `${PREFIX}meta${slot}`
const ACTIVE_KEY = `${PREFIX}active`

let cached: Storage | null | undefined

function ls(): Storage | null {
  if (cached !== undefined) return cached
  try {
    const s = window.localStorage
    const probe = `${PREFIX}probe`
    s.setItem(probe, '1')
    s.removeItem(probe)
    cached = s
  } catch {
    cached = null
  }
  return cached
}

export function storageAvailable(): boolean {
  return ls() !== null
}

export interface SlotInfo {
  slot: SlotId
  meta: SaveMeta | null
}

/** Kurzinfos aller Speicherplätze (liest nur die kleinen Meta-Einträge) */
export function listSlots(): SlotInfo[] {
  const s = ls()
  return SLOTS.map((slot) => {
    if (!s) return { slot, meta: null }
    try {
      const raw = s.getItem(metaKey(slot))
      return { slot, meta: raw ? (JSON.parse(raw) as SaveMeta) : null }
    } catch {
      return { slot, meta: null }
    }
  })
}

export function firstFreeSlot(): SlotId | null {
  return listSlots().find((x) => !x.meta)?.slot ?? null
}

/** Schreibt einen Spielstand. Gibt eine Fehlermeldung zurück oder null. */
export function writeSlot(slot: SlotId, state: GameState): string | null {
  const s = ls()
  if (!s) return 'Speichern ist in diesem Browser nicht möglich. Nutze den Export.'
  try {
    const savedAt = new Date().toISOString()
    s.setItem(dataKey(slot), serializeSave(state, savedAt))
    s.setItem(metaKey(slot), JSON.stringify(saveMeta(state, savedAt)))
    s.setItem(ACTIVE_KEY, String(slot))
    return null
  } catch {
    return 'Speichern fehlgeschlagen – der Browserspeicher ist voll. Lösche einen Spielstand oder exportiere ihn.'
  }
}

/** Lädt einen Spielstand. Wirft SaveError bei kaputten Daten. */
export function readSlot(slot: SlotId): GameState | null {
  const s = ls()
  if (!s) return null
  let raw: string | null
  try {
    raw = s.getItem(dataKey(slot))
  } catch {
    return null
  }
  if (!raw) return null
  return parseSave(raw).state
}

export function deleteSlot(slot: SlotId): void {
  const s = ls()
  if (!s) return
  try {
    s.removeItem(dataKey(slot))
    s.removeItem(metaKey(slot))
    if (s.getItem(ACTIVE_KEY) === String(slot)) s.removeItem(ACTIVE_KEY)
  } catch {
    // nichts zu tun
  }
}

export function activeSlot(): SlotId | null {
  const s = ls()
  if (!s) return null
  try {
    const n = Number(s.getItem(ACTIVE_KEY))
    return (SLOTS as readonly number[]).includes(n) ? (n as SlotId) : null
  } catch {
    return null
  }
}

/** Beim Start: zuletzt benutzten Spielstand laden (Fehler werden verschluckt) */
export function loadActive(): { slot: SlotId; state: GameState } | null {
  const slot = activeSlot()
  if (!slot) return null
  try {
    const state = readSlot(slot)
    return state ? { slot, state } : null
  } catch (e) {
    if (e instanceof SaveError) return null
    return null
  }
}

// ------------------------------------------------ Szenarien (spielstandübergreifend)

const SCENARIO_KEY = `${PREFIX}szenarien`

/** Fortschritt der Szenarien über alle Spielstände (eigener Schlüssel, nicht im Spielstand) */
export function readScenarioProgress(): ScenarioProgress {
  const s = ls()
  if (!s) return emptyProgress()
  try {
    const raw = s.getItem(SCENARIO_KEY)
    return raw ? parseProgress(JSON.parse(raw)) : emptyProgress()
  } catch {
    return emptyProgress()
  }
}

export function writeScenarioProgress(progress: ScenarioProgress): void {
  const s = ls()
  if (!s) return
  try {
    s.setItem(SCENARIO_KEY, JSON.stringify(progress))
  } catch {
    // voller Speicher: Fortschritt bleibt im Speicher der Sitzung
  }
}

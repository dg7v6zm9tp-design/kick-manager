// Formationen mit 11 Slots. x: 0 (links) – 100 (rechts),
// y: 0 (gegnerisches Tor) – 100 (eigenes Tor).
import type { Position, StandardFormation } from '../types'

export interface Slot {
  pos: Position
  x: number
  y: number
}

export const FORMATIONS: Record<StandardFormation, Slot[]> = {
  '4-4-2': [
    { pos: 'TW', x: 50, y: 92 },
    { pos: 'AV', x: 14, y: 72 },
    { pos: 'IV', x: 38, y: 76 },
    { pos: 'IV', x: 62, y: 76 },
    { pos: 'AV', x: 86, y: 72 },
    { pos: 'FL', x: 14, y: 46 },
    { pos: 'ZM', x: 38, y: 52 },
    { pos: 'ZM', x: 62, y: 52 },
    { pos: 'FL', x: 86, y: 46 },
    { pos: 'ST', x: 38, y: 22 },
    { pos: 'ST', x: 62, y: 22 },
  ],
  '4-3-3': [
    { pos: 'TW', x: 50, y: 92 },
    { pos: 'AV', x: 14, y: 72 },
    { pos: 'IV', x: 38, y: 76 },
    { pos: 'IV', x: 62, y: 76 },
    { pos: 'AV', x: 86, y: 72 },
    { pos: 'ZM', x: 30, y: 52 },
    { pos: 'ZM', x: 70, y: 52 },
    { pos: 'OM', x: 50, y: 40 },
    { pos: 'FL', x: 16, y: 22 },
    { pos: 'ST', x: 50, y: 16 },
    { pos: 'FL', x: 84, y: 22 },
  ],
  '3-5-2': [
    { pos: 'TW', x: 50, y: 92 },
    { pos: 'IV', x: 26, y: 76 },
    { pos: 'IV', x: 50, y: 78 },
    { pos: 'IV', x: 74, y: 76 },
    { pos: 'AV', x: 10, y: 50 },
    { pos: 'ZM', x: 34, y: 54 },
    { pos: 'OM', x: 50, y: 40 },
    { pos: 'ZM', x: 66, y: 54 },
    { pos: 'AV', x: 90, y: 50 },
    { pos: 'ST', x: 38, y: 20 },
    { pos: 'ST', x: 62, y: 20 },
  ],
  '4-2-3-1': [
    { pos: 'TW', x: 50, y: 92 },
    { pos: 'AV', x: 14, y: 72 },
    { pos: 'IV', x: 38, y: 76 },
    { pos: 'IV', x: 62, y: 76 },
    { pos: 'AV', x: 86, y: 72 },
    { pos: 'ZM', x: 36, y: 56 },
    { pos: 'ZM', x: 64, y: 56 },
    { pos: 'FL', x: 16, y: 34 },
    { pos: 'OM', x: 50, y: 36 },
    { pos: 'FL', x: 84, y: 34 },
    { pos: 'ST', x: 50, y: 16 },
  ],
  '5-3-2': [
    { pos: 'TW', x: 50, y: 92 },
    { pos: 'AV', x: 10, y: 66 },
    { pos: 'IV', x: 30, y: 76 },
    { pos: 'IV', x: 50, y: 78 },
    { pos: 'IV', x: 70, y: 76 },
    { pos: 'AV', x: 90, y: 66 },
    { pos: 'ZM', x: 30, y: 50 },
    { pos: 'OM', x: 50, y: 42 },
    { pos: 'ZM', x: 70, y: 50 },
    { pos: 'ST', x: 38, y: 20 },
    { pos: 'ST', x: 62, y: 20 },
  ],
}

export const FORMATION_LIST = Object.keys(FORMATIONS) as StandardFormation[]

export const POSITION_LABEL: Record<Position, string> = {
  TW: 'Torwart',
  IV: 'Innenverteidiger',
  AV: 'Außenverteidiger',
  ZM: 'Zentrales Mittelfeld',
  OM: 'Offensives Mittelfeld',
  FL: 'Flügel',
  ST: 'Sturm',
}

export const POSITION_ORDER: Position[] = ['TW', 'IV', 'AV', 'ZM', 'OM', 'FL', 'ST']

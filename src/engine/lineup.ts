// Positionen, effektive Stärke und automatische Aufstellung.
import { FORMATION_LIST } from '../data/formations'
import { formationSlots } from './formations'
import type { Formation, Player, Position, PositionGroup } from '../types'

export function positionGroup(pos: Position): PositionGroup {
  switch (pos) {
    case 'TW':
      return 'Tor'
    case 'IV':
    case 'AV':
      return 'Abwehr'
    case 'ZM':
    case 'OM':
      return 'Mittelfeld'
    default:
      return 'Sturm'
  }
}

const RELATED: Partial<Record<Position, Partial<Record<Position, number>>>> = {
  IV: { AV: 0.88, ZM: 0.8 },
  AV: { IV: 0.88, FL: 0.84, ZM: 0.78 },
  ZM: { OM: 0.9, IV: 0.8, AV: 0.78 },
  OM: { ZM: 0.9, FL: 0.86, ST: 0.84 },
  FL: { OM: 0.86, ST: 0.86, AV: 0.8 },
  ST: { FL: 0.86, OM: 0.82 },
}

/**
 * Faktor für einen Spieler (natürliche Position) auf einem Slot.
 * 1 = passt, < 1 = Stärkeabzug für falsche Position.
 */
export function positionFit(playerPos: Position, slotPos: Position): number {
  if (playerPos === slotPos) return 1
  if (playerPos === 'TW' || slotPos === 'TW') return 0.35
  return RELATED[playerPos]?.[slotPos] ?? 0.68
}

/** Formfaktor: Form 5–6 neutral, Form 1 ≈ −7 %, Form 10 ≈ +7 % */
export function formFactor(form: number): number {
  return 1 + (form - 5.5) * 0.016
}

/** Kraft (0–100) als Stärkefaktor: frisch 1, völlig erschöpft 0,8 */
export function fitnessFactor(fitness: number): number {
  return 0.8 + (0.2 * Math.max(0, Math.min(100, fitness))) / 100
}

/** Moral (0–100) als Stärkefaktor: 60 neutral, frustriert bis −3 %, begeistert bis +2 % */
export function moraleFactor(morale: number): number {
  return 1 + (Math.max(0, Math.min(100, morale)) - 60) / 2000
}

/** Stärke auf einer Position mit Form, Frische und Moral vor dem Spiel */
export function effectiveStrength(player: Player, slotPos: Position): number {
  return (
    player.strength *
    positionFit(player.position, slotPos) *
    formFactor(player.form) *
    fitnessFactor(player.fitness ?? 100) *
    moraleFactor(player.morale ?? 60)
  )
}

export function isAvailable(player: Player): boolean {
  return player.injuredMatches === 0 && player.suspendedMatches === 0
}

/**
 * Beste Elf für eine Formation: gierige Zuordnung der stärksten Paare
 * (Spieler, Slot), danach Tausch-Verbesserungen.
 */
export function autoLineup(players: Player[], formation: Formation): (string | null)[] {
  const slots = formationSlots(formation)
  const pool = players.filter(isAvailable)
  const lineup: (Player | null)[] = slots.map(() => null)
  const used = new Set<string>()

  for (let round = 0; round < slots.length; round++) {
    let best: { si: number; p: Player; v: number } | null = null
    for (let si = 0; si < slots.length; si++) {
      if (lineup[si]) continue
      for (const p of pool) {
        if (used.has(p.id)) continue
        const v = effectiveStrength(p, slots[si].pos)
        if (!best || v > best.v) best = { si, p, v }
      }
    }
    if (!best) break
    lineup[best.si] = best.p
    used.add(best.p.id)
  }

  // Verbesserung: Slots tauschen oder Bankspieler einwechseln
  const value = (p: Player | null, si: number) => (p ? effectiveStrength(p, slots[si].pos) : 0)
  let improved = true
  let guard = 0
  while (improved && guard++ < 50) {
    improved = false
    for (let a = 0; a < slots.length; a++) {
      for (let b = a + 1; b < slots.length; b++) {
        const before = value(lineup[a], a) + value(lineup[b], b)
        const after = value(lineup[b], a) + value(lineup[a], b)
        if (after > before + 0.01) {
          ;[lineup[a], lineup[b]] = [lineup[b], lineup[a]]
          improved = true
        }
      }
      for (const p of pool) {
        if (used.has(p.id)) continue
        if (value(p, a) > value(lineup[a], a) + 0.01) {
          if (lineup[a]) used.delete(lineup[a]!.id)
          lineup[a] = p
          used.add(p.id)
          improved = true
        }
      }
    }
  }
  return lineup.map((p) => (p ? p.id : null))
}

/** Summe der effektiven Stärken einer Aufstellung */
export function lineupRating(lineup: (string | null)[], formation: Formation, players: Record<string, Player>): number {
  const slots = formationSlots(formation)
  let sum = 0
  lineup.forEach((id, i) => {
    const p = id ? players[id] : undefined
    if (p && slots[i]) sum += effectiveStrength(p, slots[i].pos)
  })
  return sum
}

/** Formation, mit der der Kader die höchste Gesamtstärke erreicht */
export function bestFormation(players: Player[]): Formation {
  const byId: Record<string, Player> = Object.fromEntries(players.map((p) => [p.id, p]))
  let best: Formation = '4-4-2'
  let bestValue = -1
  for (const f of FORMATION_LIST) {
    const v = lineupRating(autoLineup(players, f), f, byId)
    if (v > bestValue) {
      bestValue = v
      best = f
    }
  }
  return best
}

/**
 * Bereinigt eine Aufstellung: fremde, verletzte und gesperrte Spieler raus,
 * leere Slots mit den besten verfügbaren Spielern füllen.
 */
export function repairLineup(
  lineup: (string | null)[],
  formation: Formation,
  squad: Player[],
): (string | null)[] {
  const slots = formationSlots(formation)
  const valid = new Map(squad.filter(isAvailable).map((p) => [p.id, p]))
  const out: (string | null)[] = slots.map((_, i) => {
    const id = lineup[i] ?? null
    return id && valid.has(id) ? id : null
  })
  // doppelte entfernen
  const seen = new Set<string>()
  for (let i = 0; i < out.length; i++) {
    const id = out[i]
    if (id && seen.has(id)) out[i] = null
    else if (id) seen.add(id)
  }
  for (let i = 0; i < out.length; i++) {
    if (out[i]) continue
    let best: Player | null = null
    let bv = -1
    for (const p of valid.values()) {
      if (seen.has(p.id)) continue
      const v = effectiveStrength(p, slots[i].pos)
      if (v > bv) {
        bv = v
        best = p
      }
    }
    if (best) {
      out[i] = best.id
      seen.add(best.id)
    }
  }
  return out
}

/** Überträgt eine Aufstellung auf eine neue Formation (passende Positionen zuerst). */
export function remapLineup(
  lineup: (string | null)[],
  from: Formation,
  to: Formation,
  squad: Player[],
): (string | null)[] {
  const fromSlots = formationSlots(from)
  const toSlots = formationSlots(to)
  const pool = lineup
    .map((id, i) => ({ id, pos: fromSlots[i]?.pos }))
    .filter((x): x is { id: string; pos: Position } => !!x.id && !!x.pos)
  const out: (string | null)[] = toSlots.map(() => null)
  // gleiche Slot-Position zuerst
  toSlots.forEach((s, i) => {
    const idx = pool.findIndex((x) => x.pos === s.pos)
    if (idx >= 0) {
      out[i] = pool[idx].id
      pool.splice(idx, 1)
    }
  })
  // Rest nach Passung
  toSlots.forEach((s, i) => {
    if (out[i] || pool.length === 0) return
    const byId = new Map(squad.map((p) => [p.id, p]))
    let bestIdx = 0
    let bv = -1
    pool.forEach((x, k) => {
      const p = byId.get(x.id)
      const v = p ? effectiveStrength(p, s.pos) : 0
      if (v > bv) {
        bv = v
        bestIdx = k
      }
    })
    out[i] = pool[bestIdx].id
    pool.splice(bestIdx, 1)
  })
  return repairLineup(out, to, squad)
}

/**
 * Ersatzbank: ein Ersatztorwart, danach je Mannschaftsteil der beste
 * verfügbare Spieler, der Rest nach Stärke.
 */
export function chooseBench(squad: Player[], lineup: (string | null)[], size = 9): string[] {
  const inXI = new Set(lineup.filter((x): x is string => !!x))
  const pool = squad.filter((p) => isAvailable(p) && !inXI.has(p.id)).sort((a, b) => b.strength - a.strength)
  const bench: Player[] = []
  const take = (p: Player | undefined) => {
    if (p && !bench.includes(p) && bench.length < size) bench.push(p)
  }
  take(pool.find((p) => p.position === 'TW'))
  for (const g of ['Abwehr', 'Mittelfeld', 'Sturm'] as const) take(pool.find((p) => positionGroup(p.position) === g))
  for (const pos of ['IV', 'AV', 'ZM', 'OM', 'FL', 'ST'] as const) take(pool.find((p) => p.position === pos && !bench.includes(p)))
  for (const p of pool) if (p.position !== 'TW') take(p)
  return bench.map((p) => p.id)
}

/**
 * Setzt einen Spieler auf einen Slot. Steht er schon auf einem anderen Slot,
 * tauschen die beiden Spieler die Plätze.
 */
export function assignSlot(lineup: (string | null)[], slot: number, playerId: string): (string | null)[] {
  const out = lineup.slice()
  const from = out.indexOf(playerId)
  const previous = out[slot] ?? null
  out[slot] = playerId
  if (from >= 0 && from !== slot) out[from] = previous
  return out
}

/** Tauscht zwei Slots */
export function swapSlots(lineup: (string | null)[], a: number, b: number): (string | null)[] {
  const out = lineup.slice()
  ;[out[a], out[b]] = [out[b] ?? null, out[a] ?? null]
  return out
}

export interface LineupIssue {
  slot: number
  kind: 'leer' | 'position' | 'nicht verfügbar'
  /** Stärkeabzug in Prozent bei falscher Position */
  penalty?: number
}

/** Probleme einer Aufstellung: leere Slots, falsche Positionen, Verletzte/Gesperrte */
export function lineupIssues(lineup: (string | null)[], formation: Formation, players: Record<string, Player>): LineupIssue[] {
  const slots = formationSlots(formation)
  const issues: LineupIssue[] = []
  slots.forEach((s, i) => {
    const id = lineup[i]
    const p = id ? players[id] : undefined
    if (!p) issues.push({ slot: i, kind: 'leer' })
    else if (!isAvailable(p)) issues.push({ slot: i, kind: 'nicht verfügbar' })
    else {
      const fit = positionFit(p.position, s.pos)
      if (fit < 1) issues.push({ slot: i, kind: 'position', penalty: Math.round((1 - fit) * 100) })
    }
  })
  return issues
}

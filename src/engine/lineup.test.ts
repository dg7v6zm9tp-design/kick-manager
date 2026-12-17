import { describe, expect, it } from 'vitest'
import { FORMATIONS, FORMATION_LIST } from '../data/formations'
import type { Player, Position } from '../types'
import { createIdSource, generateSquad, setupTeam } from './generator'
import {
  assignSlot,
  autoLineup,
  bestFormation,
  chooseBench,
  effectiveStrength,
  formFactor,
  isAvailable,
  lineupIssues,
  positionFit,
  remapLineup,
  repairLineup,
  swapSlots,
} from './lineup'
import { createRng } from './rng'

function squad(seed = 1) {
  const list = generateSquad(createRng(seed), createIdSource(), 't0', 60)
  const team = { id: 't0', ...setupTeam(list) }
  const players: Record<string, Player> = Object.fromEntries(list.map((p) => [p.id, p]))
  return { team, players, list }
}

const mk = (id: string, position: Position, strength: number, extra: Partial<Player> = {}): Player => ({
  id,
  firstName: 'A',
  lastName: id,
  position,
  strength,
  potential: strength,
  age: 25,
  form: 5.5,
  marketValue: 1,
  salary: 1,
  contractYears: 1,
  teamId: 't',
  shirt: 1,
  injuredMatches: 0,
  suspendedMatches: 0,
  yellowCount: 0,
  stats: { apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 },
  ...extra,
})

describe('Positionen und Stärke', () => {
  it('voller Wert auf eigener Position, Abzug auf fremder', () => {
    expect(positionFit('ST', 'ST')).toBe(1)
    expect(positionFit('IV', 'AV')).toBeLessThan(1)
    expect(positionFit('IV', 'ST')).toBeLessThan(positionFit('IV', 'AV'))
    expect(positionFit('ST', 'TW')).toBeLessThan(0.5)
  })

  it('Form wirkt auf die effektive Stärke', () => {
    expect(formFactor(10)).toBeGreaterThan(formFactor(5))
    const good = mk('a', 'ST', 70, { form: 9 })
    const bad = mk('b', 'ST', 70, { form: 2 })
    expect(effectiveStrength(good, 'ST')).toBeGreaterThan(effectiveStrength(bad, 'ST'))
  })

  it('verletzte und gesperrte Spieler sind nicht verfügbar', () => {
    expect(isAvailable(mk('a', 'ST', 70))).toBe(true)
    expect(isAvailable(mk('a', 'ST', 70, { injuredMatches: 2 }))).toBe(false)
    expect(isAvailable(mk('a', 'ST', 70, { suspendedMatches: 1 }))).toBe(false)
  })
})

describe('autoLineup', () => {
  it('stellt in jeder Formation 11 verschiedene Spieler auf', () => {
    const { list } = squad()
    for (const f of FORMATION_LIST) {
      const lineup = autoLineup(list, f)
      expect(lineup.filter(Boolean)).toHaveLength(11)
      expect(new Set(lineup).size).toBe(11)
    }
  })

  it('stellt einen echten Torwart ins Tor', () => {
    const { list, players } = squad(2)
    const lineup = autoLineup(list, '4-4-2')
    expect(players[lineup[0]!].position).toBe('TW')
  })

  it('lässt verletzte und gesperrte Spieler draußen', () => {
    const { list } = squad(3)
    const best = autoLineup(list, '4-3-3')
    const hurt = list.map((p) => (p.id === best[9] ? { ...p, injuredMatches: 3 } : p.id === best[1] ? { ...p, suspendedMatches: 1 } : p))
    const lineup = autoLineup(hurt, '4-3-3')
    expect(lineup).not.toContain(best[9])
    expect(lineup).not.toContain(best[1])
  })

  it('wählt den stärkeren Spieler für eine Position', () => {
    const players = [
      mk('tw', 'TW', 60),
      ...['a', 'b'].map((x) => mk(x, 'IV', 60)),
      ...['c', 'd'].map((x) => mk(x, 'AV', 60)),
      ...['e', 'f'].map((x) => mk(x, 'ZM', 60)),
      ...['g', 'h'].map((x) => mk(x, 'FL', 60)),
      mk('st-weak', 'ST', 50),
      mk('st-strong', 'ST', 80),
      mk('st-mid', 'ST', 65),
    ]
    const lineup = autoLineup(players, '4-4-2')
    expect(lineup).toContain('st-strong')
    expect(lineup).toContain('st-mid')
    expect(lineup).not.toContain('st-weak')
  })

  it('bestFormation liefert eine gültige Formation', () => {
    const { list } = squad(4)
    expect(FORMATION_LIST).toContain(bestFormation(list))
  })
})

describe('chooseBench', () => {
  it('wählt 9 verfügbare Bankspieler inkl. Ersatztorwart', () => {
    const { team, list, players } = squad(7)
    const bench = chooseBench(list, team.lineup)
    expect(bench).toHaveLength(9)
    expect(bench.some((id) => players[id].position === 'TW')).toBe(true)
    for (const id of bench) expect(team.lineup).not.toContain(id)
  })
})

describe('repairLineup und remapLineup', () => {
  it('ersetzt verletzte Spieler und füllt Lücken', () => {
    const { team, list } = squad(5)
    const injuredId = team.lineup[5]!
    const squadNow = list.map((p) => (p.id === injuredId ? { ...p, injuredMatches: 2 } : p))
    const fixed = repairLineup(team.lineup, team.tactics.formation, squadNow)
    expect(fixed).not.toContain(injuredId)
    expect(fixed.filter(Boolean)).toHaveLength(11)
  })

  it('überträgt die Elf auf eine neue Formation', () => {
    const { team, list } = squad(6)
    const to = team.tactics.formation === '3-5-2' ? '4-4-2' : '3-5-2'
    const out = remapLineup(team.lineup, team.tactics.formation, to, list)
    expect(out.filter(Boolean)).toHaveLength(FORMATIONS[to].length)
    expect(new Set(out).size).toBe(11)
  })
})

describe('assignSlot, swapSlots und lineupIssues', () => {
  it('setzt Spieler auf Slots und tauscht bei Doppelbelegung', () => {
    const l = ['a', 'b', 'c', null]
    expect(assignSlot(l, 3, 'x')).toEqual(['a', 'b', 'c', 'x'])
    expect(assignSlot(l, 0, 'c')).toEqual(['c', 'b', 'a', null])
    expect(swapSlots(l, 1, 3)).toEqual(['a', null, 'c', 'b'])
  })

  it('meldet leere Slots, falsche Positionen und nicht verfügbare Spieler', () => {
    const { team, players } = squad(8)
    expect(lineupIssues(team.lineup, team.tactics.formation, players).filter((i) => i.kind !== 'position')).toHaveLength(0)
    const keeperSlot = 0
    const striker = Object.values(players).find((p) => p.teamId === team.id && p.position === 'ST')!
    const withStrikerInGoal = assignSlot(team.lineup, keeperSlot, striker.id)
    const issues = lineupIssues(withStrikerInGoal, team.tactics.formation, players)
    expect(issues.find((i) => i.slot === keeperSlot)?.kind).toBe('position')
    expect(issues.find((i) => i.slot === keeperSlot)?.penalty).toBeGreaterThan(50)
    const hurt = { ...players, [team.lineup[3]!]: { ...players[team.lineup[3]!], injuredMatches: 1 } }
    expect(lineupIssues(team.lineup, team.tactics.formation, hurt).some((i) => i.slot === 3 && i.kind === 'nicht verfügbar')).toBe(true)
    const empty = team.lineup.slice()
    empty[5] = null
    expect(lineupIssues(empty, team.tactics.formation, players).some((i) => i.slot === 5 && i.kind === 'leer')).toBe(true)
  })
})

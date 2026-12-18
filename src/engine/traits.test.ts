import { describe, expect, it } from 'vitest'
import { buildTicker } from './commentary'
import { createMatch, runToEnd, setPieceChance, type MatchState } from './match'
import { makePlayer, makeSide, makeSquad } from './testkit'
import {
  assistWeight,
  cardWeight,
  drainWeight,
  eventTrait,
  finishing,
  freekickBonus,
  injuryWeight,
  leaderBoost,
  penaltyKeeperMalus,
  ratingMods,
  shooterWeight,
  trainingWeight,
  TRAIT_IDS,
  TRAITS,
  traitsOf,
  wingWeight,
  type TraitId,
} from './traits'
import type { Position } from '../types'

const POSITIONS: Position[] = ['TW', 'IV', 'AV', 'ZM', 'OM', 'FL', 'ST']

describe('Verteilung', () => {
  it('fest je ID und Position, höchstens zwei, keine doppelten', () => {
    const p = { id: 'p123', position: 'ST' as Position }
    expect(traitsOf(p)).toEqual(traitsOf({ ...p }))
    for (let i = 0; i < 300; i++) {
      const t = traitsOf({ id: `x${i}`, position: POSITIONS[i % 7] })
      expect(t.length).toBeLessThanOrEqual(2)
      expect(new Set(t).size).toBe(t.length)
      expect(t.includes('robust') && t.includes('anfaellig')).toBe(false)
    }
  })

  it('etwa die Hälfte hat eine Eigenschaft, alle passen zur Position', () => {
    let some = 0
    const seen = new Set<TraitId>()
    for (let i = 0; i < 2000; i++) {
      const pos = POSITIONS[i % 7]
      const t = traitsOf({ id: `y${i}`, position: pos })
      if (t.length > 0) some++
      for (const x of t) {
        seen.add(x)
        expect(TRAITS[x].weights[pos]).toBeGreaterThan(0)
      }
    }
    expect(some / 2000).toBeGreaterThan(0.48)
    expect(some / 2000).toBeLessThan(0.62)
    expect(seen.size).toBe(TRAIT_IDS.length)
    // Torhüter-Eigenschaften nur bei Torhütern
    for (let i = 0; i < 500; i++) expect(traitsOf({ id: `z${i}`, position: 'ST' })).not.toContain('reflexe')
  })
})

describe('Wirkung', () => {
  it('Faktoren: neutral ohne Eigenschaft, gezielt mit', () => {
    expect(ratingMods(undefined)).toEqual({ att: 1, mid: 1, def: 1, gk: 1 })
    expect(ratingMods(['techniker']).mid).toBeCloseTo(1.06)
    expect(ratingMods(['zweikampf']).def).toBeCloseTo(1.06)
    expect(ratingMods(['reflexe']).gk).toBeCloseTo(1.05)
    expect(shooterWeight(['kopfball', 'torjaeger'])).toBeCloseTo(1.3 * 1.25)
    expect(finishing(['torjaeger'])).toBeCloseTo(1.12)
    expect(assistWeight(['spielmacher'])).toBe(1.6)
    expect(cardWeight(['heissporn'])).toBe(2)
    expect(injuryWeight(['anfaellig'])).toBe(2.2)
    expect(injuryWeight(['robust'])).toBe(0.45)
    expect(drainWeight(['ausdauer'])).toBe(0.8)
    expect(wingWeight(['schnell'])).toBe(1.1)
    expect(freekickBonus(['standard'])).toBe(10)
    expect(penaltyKeeperMalus(['elfmeterkiller'])).toBe(0.08)
    expect(trainingWeight(['fleissig'])).toBe(1.5)
    expect(leaderBoost(0)).toBe(1)
    expect(leaderBoost(5)).toBeCloseTo(1.02)
  })

  it('Elfmeterkiller und Standardspezialist verändern die Trefferchance', () => {
    const shooter = makePlayer('OM', 60, 'a')
    const keeper = makePlayer('TW', 60, 'b')
    const roster = { [shooter.id]: { ...shooter }, [keeper.id]: { ...keeper } }
    const plain = setPieceChance({ roster }, 'penalty', shooter.id, keeper.id)
    const killer = setPieceChance({ roster: { ...roster, [keeper.id]: { ...keeper, traits: ['elfmeterkiller'] as TraitId[] } } }, 'penalty', shooter.id, keeper.id)
    expect(killer).toBeCloseTo(plain - 0.08)
    const fk = setPieceChance({ roster }, 'freekick', shooter.id, keeper.id)
    const special = setPieceChance({ roster: { ...roster, [shooter.id]: { ...shooter, traits: ['standard'] as TraitId[] } } }, 'freekick', shooter.id, keeper.id)
    expect(special).toBeGreaterThan(fk)
  })

  it('eventTrait: ohne Zufall, nur passende Ereignisse', () => {
    expect(eventTrait('goal', ['kopfball'], 10)).toBe('kopfball')
    expect(eventTrait('goal', ['kopfball'], 9)).toBeUndefined()
    expect(eventTrait('goal', ['standard'], 9, 'freekick')).toBe('standard')
    expect(eventTrait('goal', ['torjaeger'], 9, 'penalty')).toBeUndefined()
    expect(eventTrait('save', [], 7, 'penalty', ['elfmeterkiller'])).toBe('elfmeterkiller')
    expect(eventTrait('yellow', ['heissporn'], 3)).toBe('heissporn')
    expect(eventTrait('injury', ['anfaellig'], 3)).toBe('anfaellig')
    expect(eventTrait('miss', ['torjaeger'], 2)).toBeUndefined()
  })
})

describe('im Spiel', () => {
  const play = (seed: number, setup?: (s: MatchState) => void) => {
    const home = makeSquad('h', 60)
    const away = makeSquad('a', 60)
    const m = createMatch(makeSide('h', home), makeSide('a', away), seed)
    setup?.(m)
    return runToEnd(m)
  }

  it('Eigenschaften stehen im Kader der Partie', () => {
    const m = play(1)
    const withTraits = Object.values(m.roster).filter((p) => p.traits && p.traits.length > 0)
    expect(withTraits.length).toBeGreaterThan(10)
    for (const p of withTraits) expect(p.traits).toEqual(traitsOf(p))
  })

  it('Heißsporne sehen öfter Karten, Anfällige verletzen sich öfter', () => {
    let hotCards = 0
    let calmCards = 0
    let fragile = 0
    let solid = 0
    for (let seed = 1; seed <= 300; seed++) {
      const hot = new Set<string>()
      const calm = new Set<string>()
      const m = play(seed, (s) => {
        const ids = s.home.onPitch.filter((o) => o.pos !== 'TW').map((o) => o.playerId)
        ids.forEach((id, i) => {
          ;(i % 2 === 0 ? hot : calm).add(id)
          s.roster[id] = { ...s.roster[id], traits: i % 2 === 0 ? ['heissporn', 'anfaellig'] : [] }
        })
      })
      for (const e of m.events) {
        if (e.side !== 'home' || !e.playerId) continue
        if (e.type === 'yellow') hot.has(e.playerId) ? hotCards++ : calm.has(e.playerId) && calmCards++
        if (e.type === 'injury') hot.has(e.playerId) ? fragile++ : calm.has(e.playerId) && solid++
      }
    }
    expect(hotCards).toBeGreaterThan(calmCards * 1.4)
    expect(fragile).toBeGreaterThan(solid * 1.4)
  })

  it('der Ticker erzählt von der Eigenschaft', () => {
    const lines = buildTicker(
      [{ minute: 10, type: 'goal', side: 'home', playerId: 'p1', score: [1, 0], trait: 'kopfball' }],
      { home: 'A', away: 'B', stadium: 'S', round: 'R', name: (id) => (id === 'p1' ? 'Krause' : '?') },
      1,
    )
    expect(lines[0]).toMatch(/Kopf|nickt/)
    expect(lines[0]).toContain('Krause')
  })
})

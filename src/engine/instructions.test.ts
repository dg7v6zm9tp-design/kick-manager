import { describe, expect, it } from 'vitest'
import { aiStyle, aiTactics } from './ai'
import { buildTicker } from './commentary'
import {
  bestFor,
  captainBonus,
  freekickSkill,
  INSTRUCTION_LIST,
  INSTRUCTIONS,
  instructionEffect,
  NEUTRAL_EFFECT,
  penaltySkill,
  resolveRoles,
} from './instructions'
import { windows } from './grades'
import { createMatch, runToEnd, setPieceChance, type MatchSide } from './match'
import { createRng } from './rng'
import { expectedStyle } from './season'
import { BALANCED, makeCareer, makePlayer, makeSide, makeSquad, testTeams } from './testkit'
import { teamRating } from './world'
import type { MatchEvent, Tactics } from '../types'

const base: Tactics = { ...BALANCED }

describe('Wirkung der Anweisungen', () => {
  const eff = (own: Partial<Tactics>, opp: Partial<Tactics> = {}, wings = 4, attVsDef = 1) =>
    instructionEffect({ own: { ...base, ...own }, opp: { ...base, ...opp }, wings, attVsDef })
  const value = (e: ReturnType<typeof eff>) => e.mid * e.chance * e.goal

  it('jede Anweisung ist beschrieben, „Keine Vorgabe“ ist neutral', () => {
    for (const id of INSTRUCTION_LIST) {
      expect(INSTRUCTIONS[id].label.length).toBeGreaterThan(0)
      expect(INSTRUCTIONS[id].pros.length).toBeGreaterThan(0)
      expect(INSTRUCTIONS[id].cons.length).toBeGreaterThan(0)
    }
    expect(eff({})).toEqual(NEUTRAL_EFFECT)
    expect(eff({ instruction: 'normal' }, { style: 'offensiv', pressing: 'hoch' })).toEqual(NEUTRAL_EFFECT)
  })

  it('Konter lohnt gegen offensive Gegner und hohes Pressing, nicht gegen defensive', () => {
    const k = (opp: Partial<Tactics>) => value(eff({ instruction: 'konter' }, opp))
    expect(k({ style: 'offensiv' })).toBeGreaterThan(k({}))
    expect(k({ pressing: 'hoch' })).toBeGreaterThan(k({}))
    expect(k({ style: 'defensiv' })).toBeLessThan(k({}))
    expect(eff({ instruction: 'konter' }).mid).toBeLessThan(1)
  })

  it('Flügelspiel braucht Flügel und leidet gegen die Fünferkette', () => {
    const f = (wings: number, opp: Partial<Tactics> = {}) => eff({ instruction: 'fluegel' }, opp, wings).chance
    expect(f(4)).toBeGreaterThan(1)
    expect(f(2)).toBeLessThan(1)
    expect(f(4, { formation: '5-3-2' })).toBeLessThan(f(4))
  })

  it('Lange Bälle überspielen hohes Pressing, Torgefahr hängt vom Angriff ab', () => {
    expect(eff({ instruction: 'lang' }, { pressing: 'hoch' }).chance).toBeGreaterThan(eff({ instruction: 'lang' }).chance)
    expect(eff({ instruction: 'lang' }, {}, 4, 1.3).goal).toBeGreaterThan(eff({ instruction: 'lang' }, {}, 4, 0.75).goal)
  })

  it('Ballbesitz bringt Mittelfeld, ist aber anfällig gegen hohes Pressing', () => {
    const calm = eff({ instruction: 'ballbesitz' })
    const pressed = eff({ instruction: 'ballbesitz' }, { pressing: 'hoch' })
    expect(calm.mid).toBeGreaterThan(1)
    expect(calm.oppChance).toBeLessThan(1)
    expect(pressed.oppChance).toBeGreaterThan(1)
    expect(pressed.mid).toBeLessThan(calm.mid)
  })
})

describe('Anweisungen im Spiel', () => {
  const teams = testTeams(77, [62, 62, 62, 62, 62, 62, 62, 62, 62, 62])
  function points(own: Tactics, opp: Tactics, n = 2000) {
    const rng = createRng(5)
    let pts = 0
    for (let k = 0; k < n; k++) {
      const a = teams[k % 10]
      const b = teams[(k + 3) % 10]
      const A = makeSide(a.id, a.players, own)
      const B = makeSide(b.id, b.players, opp)
      const home = k % 2 === 0
      const st = runToEnd(createMatch(home ? A : B, home ? B : A, rng.int(0, 1e9)))
      const [x, y] = home ? st.score : [st.score[1], st.score[0]]
      pts += x > y ? 3 : x === y ? 1 : 0
    }
    return pts / n
  }

  it('Konter gegen einen offensiven Gegner bringt mehr Punkte als keine Vorgabe', () => {
    const opp = { ...base, style: 'offensiv' as const }
    expect(points({ ...base, instruction: 'konter' }, opp)).toBeGreaterThan(points(base, opp) + 0.05)
  })

  it('Ballbesitz gegen hohes Pressing kostet Punkte', () => {
    const opp = { ...base, pressing: 'hoch' as const }
    expect(points({ ...base, instruction: 'ballbesitz' }, opp)).toBeLessThan(points(base, opp) - 0.05)
  })

  it('Spielstil der KI nach Kräfteverhältnis, für den nächsten Gegner vorhersagbar', () => {
    expect(aiStyle(70, 62, true)).toBe('offensiv')
    expect(aiStyle(55, 62, false)).toBe('defensiv')
    expect(aiStyle(60, 60, true)).toBe('ausgewogen')
    const g = makeCareer(2)
    const opp = g.teams.find((t) => t.leagueId === g.teams.find((x) => x.id === g.userTeamId)!.leagueId && t.id !== g.userTeamId)!
    expect(expectedStyle(g, opp.id, true)).toBe(aiStyle(teamRating(g, opp.id), teamRating(g, g.userTeamId), true))
  })

  it('die KI wählt eine Anweisung passend zum Stil', () => {
    const rng = createRng(3)
    const squad = makeSquad('k', 60)
    const seen = new Set<string>()
    for (let i = 0; i < 40; i++) {
      const t = aiTactics(squad, 50, 70, false, rng)
      expect(t.style).toBe('defensiv')
      seen.add(t.instruction ?? 'normal')
    }
    expect(seen.has('konter')).toBe(true)
    expect(seen.has('ballbesitz')).toBe(false)
  })
})

describe('Rollen', () => {
  it('Fähigkeiten: Stürmer vom Punkt, Spielmacher beim Freistoß, Erfahrung als Kapitän', () => {
    const st = makePlayer('ST', 60, 'r')
    const om = makePlayer('OM', 60, 'r')
    const tw = makePlayer('TW', 70, 'r')
    expect(penaltySkill(st)).toBeGreaterThan(penaltySkill(om))
    expect(penaltySkill(tw)).toBeLessThan(penaltySkill(om))
    expect(freekickSkill(om)).toBeGreaterThan(freekickSkill(st))
    const young = makePlayer('IV', 60, 'r', { age: 20 })
    const old = makePlayer('IV', 60, 'r', { age: 31 })
    expect(bestFor('captain', [young, old])).toBe(old)
    expect(captainBonus(20)).toBeCloseTo(1.01)
    expect(captainBonus(34)).toBeCloseTo(1.02)
  })

  it('die Vorgabe gilt, solange der Spieler im Aufgebot ist', () => {
    const squad = makeSquad('r', 60)
    const starters = squad.slice(0, 11)
    const benchIV = squad.slice(11).find((p) => p.position !== 'TW')!
    const auto = resolveRoles(undefined, starters, squad)
    expect(starters.map((p) => p.id)).toContain(auto.captain)
    expect(starters.map((p) => p.id)).toContain(auto.penalty)
    const chosen = resolveRoles({ penalty: benchIV.id, captain: 'weg' }, starters, squad)
    expect(chosen.penalty).toBe(benchIV.id)
    expect(chosen.captain).toBe(auto.captain)
  })
})

describe('Standards im Spiel', () => {
  function games(n: number, home: (k: number) => MatchSide, away: (k: number) => MatchSide) {
    const rng = createRng(21)
    return Array.from({ length: n }, (_, k) => runToEnd(createMatch(home(k), away(k), rng.int(0, 1e9))))
  }
  const shot = (e: MatchEvent) => e.type === 'goal' || e.type === 'save' || e.type === 'miss' || e.type === 'post'

  it('Elfmeter und Freistöße kommen vor, der bestimmte Schütze tritt an', () => {
    const hs = makeSquad('h', 62)
    const as = makeSquad('a', 62)
    const homeSide = makeSide('h', hs)
    const taker = hs.find((p) => homeSide.lineup.includes(p.id) && p.position === 'IV')!
    const fk = hs.find((p) => homeSide.lineup.includes(p.id) && p.position === 'AV')!
    const list = games(800, () => ({ ...homeSide, roles: { penalty: taker.id, freekick: fk.id } }), () => makeSide('a', as))
    let pens = 0
    let penGoals = 0
    let freekicks = 0
    for (const st of list) {
      const win = windows(st, 'home')
      const onPitch = (id: string, minute: number) => !!win[id] && minute > win[id][0] && minute <= win[id][1]
      for (const e of st.events) {
        if (!e.setPiece || !shot(e)) continue
        if (e.type === 'goal') expect(e.assistId).toBeUndefined()
        if (e.setPiece === 'penalty') {
          pens++
          if (e.type === 'goal') penGoals++
        } else freekicks++
        // solange der bestimmte Schütze auf dem Platz steht, schießt er
        if (e.side === 'home' && e.setPiece === 'penalty' && onPitch(taker.id, e.minute)) expect(e.playerId).toBe(taker.id)
        if (e.side === 'home' && e.setPiece === 'freekick' && onPitch(fk.id, e.minute)) expect(e.playerId).toBe(fk.id)
      }
    }
    expect(pens / list.length).toBeGreaterThan(0.15)
    expect(pens / list.length).toBeLessThan(0.45)
    expect(penGoals / pens).toBeGreaterThan(0.6)
    expect(penGoals / pens).toBeLessThan(0.92)
    expect(freekicks / list.length).toBeGreaterThan(0.6)
  })

  it('Trefferchance: guter Schütze besser, Standardtraining hilft', () => {
    const roster = {
      st: { id: 'st', position: 'ST' as const, strength: 75, form: 7 },
      iv: { id: 'iv', position: 'IV' as const, strength: 55, form: 4 },
      gk: { id: 'gk', position: 'TW' as const, strength: 65, form: 5 },
    }
    const st = { roster }
    expect(setPieceChance(st, 'penalty', 'st', 'gk')).toBeGreaterThan(setPieceChance(st, 'penalty', 'iv', 'gk'))
    expect(setPieceChance(st, 'freekick', 'st', 'gk', 1.2)).toBeGreaterThan(setPieceChance(st, 'freekick', 'st', 'gk'))
    expect(setPieceChance(st, 'penalty', 'st', 'gk')).toBeLessThanOrEqual(0.92)
  })

  it('im Elfmeterschießen tritt der Elfmeterschütze zuerst an', () => {
    const hs = makeSquad('h', 60)
    const side = makeSide('h', hs)
    const keeper = hs.find((p) => side.lineup.includes(p.id) && p.position === 'TW')!
    const rng = createRng(4)
    for (let i = 0; i < 30; i++) {
      const st = runToEnd(createMatch({ ...side, roles: { penalty: keeper.id } }, makeSide('a', makeSquad('a', 60)), rng.int(0, 1e9), { knockout: true }))
      if (!st.shootout) continue
      if (st.home.onPitch.some((o) => o.playerId === keeper.id)) expect(st.shootout.order[0][0]).toBe(keeper.id)
    }
  })

  it('Tickertexte nennen Elfmeter und Freistoß', () => {
    const ctx = { home: 'Heim', away: 'Gast', stadium: 'Stadion', round: 'Spieltag 1', name: (id: string | undefined) => id ?? '' }
    const events: MatchEvent[] = [
      { minute: 10, type: 'goal', side: 'home', playerId: 'X', score: [1, 0], setPiece: 'penalty' },
      { minute: 20, type: 'save', side: 'away', playerId: 'Y', assistId: 'T', score: [1, 0], setPiece: 'freekick' },
    ]
    const [a, b] = buildTicker(events, ctx, 1)
    expect(a).toMatch(/Elfmeter|Strafstoß|Punkt/)
    expect(b).toMatch(/Freistoß/)
  })
})

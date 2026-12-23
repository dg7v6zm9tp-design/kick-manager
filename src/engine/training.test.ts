import { describe, expect, it } from 'vitest'
import type { GameState, TrainingFocus } from '../types'
import { createMatch, runToEnd, sideRatings } from './match'
import { createRng } from './rng'
import { parseSave, serializeSave } from './save'
import { advance, buildMatchSide, squadOf } from './season'
import { makeCareer, makeSide, makeSquad, playRound } from './testkit'
import { applyTraining, formChance, growthChance, TRAINING, TRAINING_LIST, trainingMods, trainingNews, VETERAN_AGE, YOUNG_MAX_AGE } from './training'
import { youthIdsOf, youthSquad } from './youth'

const withFocus = (g: GameState, training: TrainingFocus): GameState => ({ ...structuredClone(g), training })

/** wendet n Trainingswochen an */
function weeks(g: GameState, n: number, seed = 1): GameState {
  const s = structuredClone(g)
  const rng = createRng(seed)
  for (let i = 0; i < n; i++) applyTraining(s, rng)
  return s
}

const avgForm = (g: GameState, filter: (age: number) => boolean = () => true) => {
  const squad = squadOf(g, g.userTeamId).filter((p) => filter(p.age))
  return squad.reduce((s, p) => s + p.form, 0) / squad.length
}

describe('Trainingsschwerpunkte', () => {
  it('jeder Schwerpunkt ist beschrieben, nur „Ausgewogen“ ist neutral', () => {
    expect(TRAINING_LIST).toEqual(['ausgewogen', 'kondition', 'taktik', 'spielvorbereitung', 'talente'])
    for (const id of TRAINING_LIST) {
      const d = TRAINING[id]
      expect(d.label.length).toBeGreaterThan(0)
      expect(d.pros.length).toBeGreaterThan(0)
      expect(d.cons.length).toBeGreaterThan(0)
    }
    expect(trainingMods('ausgewogen')).toEqual({ injury: 1, drain: 1, cohesion: 1, setPieces: 1, keeper: 1 })
    expect(trainingMods('kondition').injury).toBeLessThan(1)
    expect(trainingMods('taktik').cohesion).toBeGreaterThan(1)
    expect(trainingMods('taktik').setPieces).toBeGreaterThan(1)
    expect(trainingMods('spielvorbereitung').injury).toBeGreaterThan(1)
  })

  it('ein neues Spiel trainiert ausgewogen', () => {
    expect(makeCareer(1).training).toBe('ausgewogen')
  })

  it('„Ausgewogen“ verändert nichts und verbraucht keinen Zufall', () => {
    const g = makeCareer(2)
    const rng = createRng(9)
    const s = structuredClone(g)
    expect(applyTraining(s, rng)).toEqual([])
    expect(rng.getState()).toBe(createRng(9).getState())
    expect(s.players).toEqual(g.players)
  })

  it('Talentförderung: junge Spieler und die U19 wachsen, höchstens bis zum Potenzial', () => {
    const g = withFocus(makeCareer(3), 'talente')
    const after = weeks(g, 30)
    const young = [...squadOf(g, g.userTeamId), ...youthSquad(g)].filter((p) => p.age <= YOUNG_MAX_AGE && p.potential - p.strength >= 5)
    expect(young.length).toBeGreaterThan(5)
    let grown = 0
    for (const p of young) {
      const q = after.players[p.id]
      expect(q.strength).toBeGreaterThanOrEqual(p.strength)
      expect(q.strength).toBeLessThanOrEqual(p.potential)
      if (q.strength > p.strength) grown++
    }
    expect(grown).toBeGreaterThan(young.length / 2)
    // ältere Spieler wachsen nicht
    for (const p of squadOf(g, g.userTeamId).filter((p) => p.age > YOUNG_MAX_AGE)) expect(after.players[p.id].strength).toBe(p.strength)
    // die Routiniers verlieren Form
    expect(avgForm(after, (a) => a >= VETERAN_AGE)).toBeLessThan(avgForm(g, (a) => a >= VETERAN_AGE))
  })

  it('Wachstumschance hängt vom Abstand zum Potenzial ab', () => {
    const g = makeCareer(4)
    const p = squadOf(g, g.userTeamId)[0]
    expect(growthChance('talente', { ...p, age: 20, strength: 40, potential: 60 })).toBeCloseTo(TRAINING.talente.growth)
    expect(growthChance('talente', { ...p, age: 20, strength: 40, potential: 45 })).toBeCloseTo(TRAINING.talente.growth / 2)
    expect(growthChance('talente', { ...p, age: 20, strength: 45, potential: 45 })).toBe(0)
    expect(growthChance('talente', { ...p, age: YOUNG_MAX_AGE + 1, strength: 40, potential: 60 })).toBe(0)
    expect(growthChance('ausgewogen', { ...p, age: 20, strength: 40, potential: 60 })).toBe(0)
    expect(formChance('talente', { ...p, age: VETERAN_AGE })).toBeLessThan(0)
    expect(formChance('talente', { ...p, age: VETERAN_AGE - 1 })).toBe(0)
  })

  it('Spielvorbereitung hebt die Form, Kondition senkt sie leicht', () => {
    const base = makeCareer(5)
    for (const p of squadOf(base, base.userTeamId)) p.form = 5
    const prep = weeks(withFocus(base, 'spielvorbereitung'), 15)
    const kond = weeks(withFocus(base, 'kondition'), 15)
    expect(avgForm(prep)).toBeGreaterThan(5.8)
    expect(avgForm(kond)).toBeLessThan(5)
    for (const p of Object.values(prep.players)) {
      expect(p.form).toBeGreaterThanOrEqual(1)
      expect(p.form).toBeLessThanOrEqual(10)
    }
  })

  it('Kondition: Verletzte sind schneller fit', () => {
    const base = makeCareer(6)
    const hurt = squadOf(base, base.userTeamId).slice(0, 8)
    for (const p of hurt) p.injuredMatches = 6
    const kond = weeks(withFocus(base, 'kondition'), 4)
    const plain = weeks(base, 4)
    const left = (g: GameState) => hurt.reduce((s, p) => s + g.players[p.id].injuredMatches, 0)
    expect(left(plain)).toBe(8 * 6)
    expect(left(kond)).toBeLessThan(8 * 6)
  })

  it('Meldung nennt die verbesserten Profis und fasst die Akademie zusammen', () => {
    const g = makeCareer(7)
    const [a, b] = squadOf(g, g.userTeamId)
    const y1 = youthSquad(g, 'U19')[0]
    const y2 = youthSquad(g, 'U15')[0]
    const yid = youthIdsOf(g.userTeamId)
    expect(trainingNews([], yid)).toBeNull()
    expect(trainingNews([a], yid)).toBe(`Talentförderung: ${a.firstName} ${a.lastName} (jetzt Stärke ${a.strength}) hat sich verbessert.`)
    expect(trainingNews([a, b], yid)).toContain(' und ')
    expect(trainingNews([a, b], yid)).toContain('haben sich verbessert')
    expect(trainingNews([y1], yid)).toBe('Talentförderung: ein Talent der Akademie hat sich verbessert.')
    expect(trainingNews([a, y1, y2], yid)).toContain('und 2 Talente der Akademie haben')
  })
})

describe('Training im Spiel', () => {
  it('nur der eigene Verein bekommt Trainingseinflüsse', () => {
    const g = withFocus(makeCareer(8), 'taktik')
    const own = buildMatchSide(g, g.userTeamId, g.teams[1].id, true, createRng(1))
    expect(own.mods).toEqual(trainingMods('taktik'))
    const opp = g.leagues.find((l) => l.id === g.teams.find((t) => t.id === g.userTeamId)!.leagueId)!.teamIds.find((id) => id !== g.userTeamId)!
    expect(buildMatchSide(g, opp, g.userTeamId, false, createRng(1)).mods).toBeUndefined()
  })

  it('Taktik macht die Mannschaft stärker', () => {
    const squad = makeSquad('h', 60)
    const plain = createMatch(makeSide('h', squad), makeSide('a', makeSquad('a', 60)), 1)
    const tuned = createMatch({ ...makeSide('h', squad), mods: trainingMods('taktik') }, makeSide('a', makeSquad('a', 60)), 1)
    const r0 = sideRatings(plain, 'home')
    const r1 = sideRatings(tuned, 'home')
    expect(r1.mid / r0.mid).toBeCloseTo(TRAINING.taktik.mods.cohesion)
    expect(r1.att).toBeGreaterThan(r0.att)
  })

  it('Verletzungsrisiko und Kraftverlust wirken im Spiel', () => {
    const injuries = (mods: { injury?: number; drain?: number }) => {
      let n = 0
      let condition = 0
      for (let s = 0; s < 120; s++) {
        const end = runToEnd(createMatch({ ...makeSide('h', makeSquad('h', 60)), mods }, makeSide('a', makeSquad('a', 60)), s))
        n += end.events.filter((e) => e.type === 'injury' && e.side === 'home').length
        const vals = end.home.onPitch.map((o) => end.home.condition[o.playerId])
        condition += vals.reduce((a, b) => a + b, 0) / vals.length
      }
      return { n, condition: condition / 120 }
    }
    const none = injuries({ injury: 0 })
    expect(none.n).toBe(0)
    const high = injuries({ injury: 3, drain: 1.5 })
    const normal = injuries({})
    expect(high.n).toBeGreaterThan(normal.n)
    expect(high.condition).toBeLessThan(normal.condition)
  })

  it('Talentförderung meldet sich im Saisonverlauf mit der Nummer des Spieltags', () => {
    let g = withFocus(makeCareer(9, 6), 'talente')
    let seen = 0
    for (let i = 0; i < 8; i++) {
      const before = new Set(g.news.map((n) => n.id))
      g = playRound(g)
      for (const n of g.news.filter((n) => !before.has(n.id) && n.text.startsWith('Talentförderung:'))) {
        expect(n.matchday).toBe(g.season.played)
        seen++
      }
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('nach der Entlassung trainiert niemand mehr', () => {
    const g = withFocus(makeCareer(10), 'talente')
    g.gameOver = true
    const rng = createRng(4)
    for (let i = 0; i < 10; i++) advance(g, {}, rng)
    const before = makeCareer(10)
    for (const p of squadOf(before, before.userTeamId)) expect(g.players[p.id].strength).toBe(p.strength)
    expect(g.news.some((n) => n.text.startsWith('Talentförderung:'))).toBe(false)
  })
})

describe('Speicherstand', () => {
  it('Training wird gespeichert, alte Stände trainieren ausgewogen', () => {
    const g = withFocus(makeCareer(11), 'kondition')
    expect(parseSave(serializeSave(g)).state.training).toBe('kondition')
    const old = structuredClone(g) as Partial<GameState>
    delete old.training
    expect(parseSave(serializeSave(old as GameState)).state.training).toBe('ausgewogen')
    expect(() => parseSave(serializeSave({ ...g, training: 'quatsch' as TrainingFocus }))).toThrow()
  })
})

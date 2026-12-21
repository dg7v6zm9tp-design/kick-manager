import { describe, expect, it } from 'vitest'
import { FIRST_NAMES, LAST_NAMES, NAME_POOLS, OLDER_FIRST_NAMES, RESERVED_NAMES } from '../data/names'
import { namePool } from '../data/europe'
import { faceOf, SKIN_PROFILES, SKIN_TONES, skinProfile } from './face'
import { createIdSource, generatePlayer, generateSquad } from './generator'
import { updateLegends } from './museum'
import { callUps, EM_MIN, nationById, nationOf, NATIONS, qualified, WM_MIN } from './nations'
import {
  AMATEUR_WEIGHTS,
  coachIdentity,
  COACH_WEIGHTS,
  countryIdentity,
  foreignShare,
  playerIdentity,
  PRO_WEIGHTS,
  ROOTS_SHARE,
  ROOTS_WEIGHTS,
} from './origin'
import { foldText, userLeague } from './query'
import { createRng } from './rng'
import { compareCandidates } from './compare'
import { makeCareer } from './testkit'

const sample = (n: number, f: (i: number) => ReturnType<typeof playerIdentity>) => Array.from({ length: n }, (_, i) => f(i))

describe('Namenslisten', () => {
  it('jedes Land hat eine Liste ohne doppelte Einträge', () => {
    for (const n of NATIONS) {
      const pool = NAME_POOLS[n.id]
      expect(pool, n.id).toBeDefined()
      expect(pool.first.length, n.id).toBeGreaterThanOrEqual(25)
      expect(pool.last.length, n.id).toBeGreaterThanOrEqual(30)
    }
    for (const [id, pool] of Object.entries(NAME_POOLS)) {
      expect(new Set(pool.first).size, `${id} Vornamen`).toBe(pool.first.length)
      expect(new Set(pool.last).size, `${id} Nachnamen`).toBe(pool.last.length)
    }
    expect(new Set(OLDER_FIRST_NAMES).size).toBe(OLDER_FIRST_NAMES.length)
    expect(FIRST_NAMES.length).toBeGreaterThan(150)
    expect(LAST_NAMES.length).toBeGreaterThan(250)
  })

  it('alle Gewichte zeigen auf Länder mit Nationalmannschaft und Namensliste', () => {
    for (const weights of [ROOTS_WEIGHTS, PRO_WEIGHTS, AMATEUR_WEIGHTS, COACH_WEIGHTS]) {
      for (const id of Object.keys(weights)) {
        expect(nationById(id), id).toBeDefined()
        expect(NAME_POOLS[id], id).toBeDefined()
      }
    }
  })

  it('erzeugt keine echten Personen', () => {
    const rng = createRng('echt')
    for (let i = 0; i < 30_000; i++) {
      const who = i % 3 === 2 ? coachIdentity(rng, 1 + (i % 10)) : playerIdentity(rng, 1 + (i % 10))
      expect(RESERVED_NAMES.has(`${who.firstName} ${who.lastName}`)).toBe(false)
    }
  })
})

describe('Herkunft', () => {
  it('nimmt genau zwei Zufallszahlen aus dem Hauptstrom', () => {
    const a = createRng(7)
    const b = createRng(7)
    playerIdentity(a, 1)
    b.random()
    b.random()
    expect(a.getState()).toBe(b.getState())
    const c = createRng(7)
    coachIdentity(c, 3)
    expect(c.getState()).toBe(b.getState())
  })

  it('ist reproduzierbar', () => {
    expect(playerIdentity(createRng('x'), 2)).toEqual(playerIdentity(createRng('x'), 2))
  })

  it('Ausländeranteil sinkt mit der Spielklasse', () => {
    const share = (level: number) => {
      const rng = createRng(`anteil${level}`)
      const list = sample(4000, () => playerIdentity(rng, level))
      return list.filter((x) => x.nation !== 'GER').length / list.length
    }
    expect(share(1)).toBeCloseTo(foreignShare(1), 1)
    expect(share(1)).toBeGreaterThan(0.44)
    expect(share(3)).toBeCloseTo(foreignShare(3), 1)
    expect(share(9)).toBeLessThan(0.09)
    expect(foreignShare(1)).toBeGreaterThan(foreignShare(4))
    expect(foreignShare(99)).toBe(foreignShare(10))
  })

  it('Deutsche mit Wurzeln tragen Namen ihrer Familie', () => {
    const rng = createRng('wurzeln')
    const germans = sample(6000, () => playerIdentity(rng, 8)).filter((x) => x.nation === 'GER')
    const roots = germans.filter((x) => x.origin)
    expect(roots.length / germans.length).toBeCloseTo(ROOTS_SHARE, 1)
    for (const x of roots) {
      expect(x.origin).not.toBe('GER')
      expect(NAME_POOLS[x.origin!].last).toContain(x.lastName)
    }
    // die meisten Wurzeln: Türkei
    const turks = roots.filter((x) => x.origin === 'TUR').length
    expect(turks / roots.length).toBeGreaterThan(0.18)
    for (const x of germans.filter((y) => !y.origin)) expect(LAST_NAMES).toContain(x.lastName)
  })

  it('Ausländer heißen wie in ihrem Land; Profis kommen aus aller Welt, Amateure eher aus Nachbarländern', () => {
    const rng = createRng('ausland')
    const pro = sample(5000, () => playerIdentity(rng, 1)).filter((x) => x.nation !== 'GER')
    for (const x of pro) {
      expect(x.origin).toBeUndefined()
      expect(NAME_POOLS[x.nation].first).toContain(x.firstName)
      expect(NAME_POOLS[x.nation].last).toContain(x.lastName)
    }
    const far = (list: typeof pro) => list.filter((x) => ['JPN', 'KOR', 'BRA', 'USA', 'SEN', 'CIV'].includes(x.nation)).length / list.length
    const amateur = sample(20_000, () => playerIdentity(rng, 7)).filter((x) => x.nation !== 'GER')
    expect(far(pro)).toBeGreaterThan(far(amateur) * 2)
    expect(new Set(pro.map((x) => x.nation)).size).toBeGreaterThan(25)
  })

  it('Trainer sind meist Deutsche, in der Bundesliga öfter Ausländer', () => {
    const rng = createRng('trainer')
    const foreign = (level: number) => sample(3000, () => coachIdentity(rng, level)).filter((x) => x.nation !== 'GER').length / 3000
    expect(foreign(1)).toBeGreaterThan(0.2)
    expect(foreign(7)).toBeLessThan(0.08)
  })

  it('Vereine im Ausland: Namen und Nationalität des Landes', () => {
    const who = countryIdentity(createRng(1), 'ESP', namePool('ESP')!)
    expect(who.nation).toBe('ESP')
    expect(NAME_POOLS.ESP.first).toContain(who.firstName)
    // Länder ohne eigene Liste nutzen ihren Sprachraum
    expect(namePool('SCO')).toBeDefined()
    expect(namePool('GER')).toBe(NAME_POOLS.GER)
  })
})

describe('Spieler', () => {
  it('neue Spieler tragen Nationalität und Herkunft', () => {
    const rng = createRng(3)
    const ids = createIdSource()
    const list = Array.from({ length: 400 }, () => generatePlayer(rng, ids, { position: 'ZM', strength: 60, age: 24, teamId: 't', shirt: 8, level: 1 }))
    expect(list.every((p) => p.nation)).toBe(true)
    expect(list.some((p) => p.nation !== 'GER')).toBe(true)
    expect(list.some((p) => p.nation === 'GER' && p.origin)).toBe(true)
    expect(list.filter((p) => p.origin === p.nation)).toEqual([])
  })

  it('Kader im Ausland bekommen Namen des Landes', () => {
    const squad = generateSquad(createRng(5), createIdSource(), 'x', 70, { country: { code: 'POR', names: namePool('POR')! } })
    expect(squad.every((p) => p.nation === 'POR' && NAME_POOLS.POR.last.includes(p.lastName))).toBe(true)
  })

  it('die Bundesliga ist bunt gemischt, die Kreisliga kaum', () => {
    const top = makeCareer(4, 1, 0)
    const low = makeCareer(4, 8, 0)
    const foreign = (g: typeof top) => {
      const ids = new Set(userLeague(g).teamIds)
      const list = Object.values(g.players).filter((p) => p.teamId && ids.has(p.teamId))
      return list.filter((p) => p.nation !== 'GER').length / list.length
    }
    expect(foreign(top)).toBeGreaterThan(0.35)
    expect(foreign(low)).toBeLessThan(0.15)
  })

  it('Nationalität: gespeichert, sonst aus der ID; Unbekanntes zählt als deutsch', () => {
    expect(nationOf({ id: 'p1', nation: 'JPN' }).name).toBe('Japan')
    expect(nationOf({ id: 'p1', nation: 'XYZ' }).id).toBe('GER')
    expect(nationOf({ id: 'p1' })).toBe(nationOf({ id: 'p1', nation: undefined }))
  })

  it('ausländische Nationalspieler fahren zu ihrem Land', () => {
    const g = makeCareer(4, 1, 0)
    const own = Object.values(g.players).filter((p) => p.teamId === g.userTeamId)
    const p = own[0]
    p.nation = 'JPN'
    delete p.origin
    p.strength = nationById('JPN')!.a + 1
    p.injuredMatches = 0
    const call = callUps(g).find((c) => c.playerId === p.id)
    expect(call).toEqual({ playerId: p.id, nation: 'JPN', level: 'A' })
  })

  it('WM für alle starken Länder, EM nur für Europa', () => {
    const n = (id: string) => nationById(id)!
    expect(qualified(n('BRA'), 'WM 2026')).toBe(true)
    expect(qualified(n('JPN'), 'WM 2026')).toBe(true)
    expect(qualified(n('BRA'), 'EM 2028')).toBe(false)
    expect(qualified(n('ALB'), 'EM 2028')).toBe(n('ALB').a >= EM_MIN)
    expect(qualified(n('KOS'), 'WM 2026')).toBe(n('KOS').a >= WM_MIN)
    expect(qualified(n('LIE'), 'EM 2028')).toBe(false)
    expect(qualified(n('GER'), 'EM 2028')).toBe(true)
  })

  it('Vereinslegenden behalten die Herkunft (für das Gesicht)', () => {
    const g = makeCareer(4, 8, 0)
    const p = Object.values(g.players).find((x) => x.teamId === g.userTeamId)!
    p.nation = 'GER'
    p.origin = 'GHA'
    p.career = [[1, g.userTeamId, 30, 5, 2]]
    updateLegends(g)
    const legend = g.legends![g.userTeamId].find((l) => l.id === p.id)!
    expect(legend.nation).toBe('GER')
    expect(legend.origin).toBe('GHA')
  })
})

describe('Gesichter nach Herkunft', () => {
  const tone = (nation: string | undefined, origin?: string) =>
    Array.from({ length: 1500 }, (_, i) => SKIN_TONES.indexOf(faceOf({ id: `f${i}`, firstName: 'A', lastName: 'B', age: 25, nation, origin }).skin as (typeof SKIN_TONES)[number]))
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

  it('alte Spielstände ohne Nationalität behalten ihr Gesicht', () => {
    const p = { id: 'p9', firstName: 'Lukas', lastName: 'Huber', age: 27 }
    expect(faceOf(p)).toEqual(faceOf({ ...p, nation: undefined }))
    expect(skinProfile({ ...p, nation: undefined })).toBe('gemischt')
  })

  it('Herkunft der Familie geht vor Nationalität', () => {
    expect(skinProfile({ nation: 'GER', origin: 'NGA' })).toBe('afrika')
    expect(skinProfile({ nation: 'GER' })).toBe('deutsch')
    expect(skinProfile({ nation: 'XYZ' })).toBe('gemischt')
  })

  it('Hauttöne passen im Schnitt zur Herkunft, alle bleiben möglich', () => {
    expect(mean(tone('GHA'))).toBeGreaterThan(5)
    expect(mean(tone('NOR'))).toBeLessThan(2)
    expect(mean(tone('GER', 'SEN'))).toBeGreaterThan(5)
    for (const profile of Object.values(SKIN_PROFILES)) expect(profile.weights).toHaveLength(SKIN_TONES.length)
    expect(new Set(tone('GER')).size).toBe(SKIN_TONES.length)
  })

  it('aus Ostasien: dunkles Haar und dunkle Augen', () => {
    for (let i = 0; i < 300; i++) {
      const f = faceOf({ id: `j${i}`, firstName: 'Kenta', lastName: 'Sato', age: 24, nation: 'JPN' })
      expect(['#1c1714', '#3b2a20', '#5e4130']).toContain(f.hairColor)
      expect(['#3b2417', '#6b4423']).toContain(f.eyeColor)
      expect(f.freckles).toBe(false)
    }
  })
})

describe('Namenssuche', () => {
  it('findet Namen auch ohne Sonderzeichen', () => {
    expect(foldText('Yılmaz')).toBe('yilmaz')
    expect(foldText('Łukasz Wójcik')).toBe('lukasz wojcik')
    expect(foldText('Søren Østergaard')).toBe('soren ostergaard')
    expect(foldText('Đorđević')).toBe('dordevic')
    expect(foldText('İbrahim Çelik')).toBe('ibrahim celik')
    expect(foldText('Müller')).toBe('muller')
  })

  it('Spielervergleich: Suche ohne Akzente', () => {
    const g = makeCareer(4, 1, 0)
    const own = Object.values(g.players).filter((p) => p.teamId === g.userTeamId)
    const [a, b] = own
    b.firstName = 'Emre'
    b.lastName = 'Yılmaz'
    const found = compareCandidates(g, a, { scope: 'kader', query: 'yilmaz' })
    expect(found.map((p) => p.id)).toContain(b.id)
  })
})

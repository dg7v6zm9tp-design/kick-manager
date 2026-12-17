import { describe, expect, it } from 'vitest'
import { createIdSource, generateLeague } from './generator'
import { advance, changeTactics, createMatch, MAX_SUBS, profileOf, runToEnd, sideRatings, simulateMatch, stepMinute, substitute, toResult } from './match'
import { createRng } from './rng'
import { BALANCED, makeSide, makeSquad } from './testkit'

function playMany(n: number, make: (k: number) => { home: ReturnType<typeof makeSide>; away: ReturnType<typeof makeSide> }, seed = 1) {
  const rng = createRng(seed)
  return Array.from({ length: n }, (_, k) => {
    const { home, away } = make(k)
    return runToEnd(createMatch(home, away, rng.int(0, 0xffffffff)))
  })
}

describe('simulateMatch', () => {
  it('ist mit gleichem Seed reproduzierbar', () => {
    const h = makeSide('h', makeSquad('h', 70))
    const a = makeSide('a', makeSquad('a', 68))
    const r1 = simulateMatch(h, a, BALANCED, BALANCED, createRng(5))
    const r2 = simulateMatch(h, a, BALANCED, BALANCED, createRng(5))
    expect(r1.score).toEqual(r2.score)
    expect(r1.events).toEqual(r2.events)
  })

  it('liefert konsistente Ereignisse und Statistiken', () => {
    const h = makeSide('h', makeSquad('h', 70))
    const a = makeSide('a', makeSquad('a', 70))
    for (let s = 0; s < 50; s++) {
      const st = simulateMatch(h, a, BALANCED, BALANCED, createRng(s))
      const goals = st.events.filter((e) => e.type === 'goal')
      expect(goals.filter((e) => e.side === 'home')).toHaveLength(st.score[0])
      expect(goals.filter((e) => e.side === 'away')).toHaveLength(st.score[1])
      for (const e of st.events) {
        expect(e.minute).toBeGreaterThanOrEqual(0)
        expect(e.minute).toBeLessThanOrEqual(90)
      }
      const res = toResult(st)
      expect(res.stats.possession[0] + res.stats.possession[1]).toBe(100)
      expect(res.stats.onTarget[0]).toBeLessThanOrEqual(res.stats.shots[0])
      expect(res.stats.onTarget[0]).toBeGreaterThanOrEqual(res.homeGoals)
      expect(st.events.at(-1)?.type).toBe('fulltime')
      expect(st.frames).toHaveLength(90)
    }
  })

  it('Liga-Statistik über 1000 Spiele ist realistisch', () => {
    const { teams, players } = generateLeague(createRng(2026), createIdSource())
    const squads = teams.map((t) => Object.values(players).filter((p) => p.teamId === t.id))
    const results = playMany(1000, (k) => {
      const i = k % 10
      const j = (i + 1 + Math.floor(k / 10) % 9) % 10
      return {
        home: makeSide(teams[i].id, squads[i], teams[i].tactics),
        away: makeSide(teams[j].id, squads[j], teams[j].tactics),
      }
    })
    const n = results.length
    const goals = results.reduce((s, r) => s + r.score[0] + r.score[1], 0) / n
    const draws = results.filter((r) => r.score[0] === r.score[1]).length / n
    const homeWins = results.filter((r) => r.score[0] > r.score[1]).length / n
    const yellow = results.reduce((s, r) => s + r.yellow[0] + r.yellow[1], 0) / n
    const red = results.reduce((s, r) => s + r.red[0] + r.red[1], 0) / n
    const shots = results.reduce((s, r) => s + r.shots[0] + r.shots[1], 0) / n
    const injuries = results.reduce((s, r) => s + r.events.filter((e) => e.type === 'injury').length, 0) / n
    process.stdout.write(
      `\nStatistik 1000 Spiele: ${goals.toFixed(2)} Tore/Spiel · ${(draws * 100).toFixed(1)} % Remis · ` +
        `${(homeWins * 100).toFixed(1)} % Heimsiege · ${shots.toFixed(1)} Schüsse · ${yellow.toFixed(2)} Gelb · ` +
        `${red.toFixed(2)} Rot · ${injuries.toFixed(2)} Verletzungen\n`,
    )
    expect(goals).toBeGreaterThanOrEqual(2.5)
    expect(goals).toBeLessThanOrEqual(3.2)
    expect(draws).toBeGreaterThan(0.18)
    expect(draws).toBeLessThan(0.32)
    expect(homeWins).toBeGreaterThan(draws)
  })

  it('das stärkere Team gewinnt spürbar öfter, aber nicht immer', () => {
    const results = playMany(1000, (k) => {
      const strong = makeSide('s', makeSquad('s', 80))
      const weak = makeSide('w', makeSquad('w', 65))
      return k % 2 === 0 ? { home: strong, away: weak } : { home: weak, away: strong }
    })
    let win = 0
    let loss = 0
    results.forEach((r, k) => {
      const [s, w] = k % 2 === 0 ? r.score : [r.score[1], r.score[0]]
      if (s > w) win++
      else if (s < w) loss++
    })
    process.stdout.write(`\n+15 Stärke: ${(win / 10).toFixed(1)} % Siege, ${(loss / 10).toFixed(1)} % Niederlagen\n`)
    expect(win / 1000).toBeGreaterThan(0.5)
    expect(win / 1000).toBeLessThan(0.75)
    expect(loss / 1000).toBeGreaterThan(0.05)
  })

  it('Heimvorteil wirkt', () => {
    const results = playMany(1000, () => ({ home: makeSide('h', makeSquad('h', 70)), away: makeSide('a', makeSquad('a', 70)) }))
    const home = results.filter((r) => r.score[0] > r.score[1]).length
    const away = results.filter((r) => r.score[0] < r.score[1]).length
    expect(home).toBeGreaterThan(away)
  })

  it('offensiver Stil bringt mehr Tore als defensiver', () => {
    const goalsWith = (style: 'defensiv' | 'offensiv') =>
      playMany(600, () => ({
        home: makeSide('h', makeSquad('h', 70), { ...BALANCED, style }),
        away: makeSide('a', makeSquad('a', 70), { ...BALANCED, style }),
      })).reduce((s, r) => s + r.score[0] + r.score[1], 0)
    expect(goalsWith('offensiv')).toBeGreaterThan(goalsWith('defensiv') * 1.1)
  })

  it('hohes Pressing kostet mehr Kondition', () => {
    const run = (pressing: 'niedrig' | 'hoch') => {
      const st = runToEnd(
        createMatch(
          makeSide('h', makeSquad('h', 70), { ...BALANCED, pressing }),
          { ...makeSide('a', makeSquad('a', 70)), bench: [] },
          9,
          { autoSubsHome: false, autoSubsAway: false },
        ),
      )
      const ids = st.home.onPitch.map((o) => o.playerId)
      return ids.reduce((s, id) => s + st.home.condition[id], 0) / ids.length
    }
    expect(run('hoch')).toBeLessThan(run('niedrig') - 5)
  })

  it('hohes Pressing erhöht den Ballbesitz', () => {
    const h = makeSide('h', makeSquad('h', 70), { ...BALANCED, pressing: 'hoch' })
    const a = makeSide('a', makeSquad('a', 70))
    const st = createMatch(h, a, 1)
    const st2 = createMatch(makeSide('h', makeSquad('h', 70)), a, 1)
    st.home.dayForm = st2.home.dayForm = 1
    expect(sideRatings(st, 'home').mid).toBeGreaterThan(sideRatings(st2, 'home').mid)
  })
})

describe('Live-Steuerung', () => {
  const homeSide = makeSide('h', makeSquad('h', 72))
  const awaySide = makeSide('a', makeSquad('a', 70))
  const setup = (seed = 3) => createMatch(homeSide, awaySide, seed, { autoSubsHome: false })

  it('Schrittweise Simulation ergibt dasselbe wie am Stück', () => {
    let a = setup()
    while (!a.finished) a = stepMinute(a)
    const b = runToEnd(setup())
    expect(a.score).toEqual(b.score)
    expect(a.events).toEqual(b.events)
  })

  it('erlaubt höchstens 5 Wechsel und nur Bankspieler', () => {
    const st = setup()
    for (let m = 0; m < 45; m++) advance(st)
    const live = structuredClone(st)
    let done = 0
    for (let i = 0; i < 8; i++) {
      const out = live.home.onPitch.find((o) => o.pos !== 'TW')!.playerId
      const inn = live.home.bench[0]
      if (inn && substitute(live, 'home', out, inn)) done++
    }
    expect(done).toBe(MAX_SUBS)
    expect(live.home.subsUsed).toBe(MAX_SUBS)
    const outsider = 'gibt-es-nicht'
    expect(substitute(live, 'home', live.home.onPitch[1].playerId, outsider)).toBe(false)
  })

  it('ein Wechsel in der Pause verändert den weiteren Spielverlauf', () => {
    const st = setup(11)
    while (st.minute < 45) advance(st)
    const without = runToEnd(structuredClone(st))
    const withSub = structuredClone(st)
    const striker = withSub.home.onPitch.find((o) => o.pos === 'ST')!.playerId
    const benchSt = withSub.home.bench.find((id) => withSub.roster[id].position === 'ST')!
    withSub.roster[benchSt] = { ...withSub.roster[benchSt], strength: 95 }
    expect(substitute(withSub, 'home', striker, benchSt)).toBe(true)
    runToEnd(withSub)
    expect(withSub.events).not.toEqual(without.events)
    expect(withSub.home.played).toContain(benchSt)
  })

  it('Taktikänderung in der Pause wirkt auf die Stärkewerte', () => {
    const st = setup()
    while (st.minute < 45) advance(st)
    const before = sideRatings(st, 'home')
    const count = st.home.onPitch.length
    changeTactics(st, 'home', { formation: '4-3-3', style: 'offensiv', pressing: 'hoch' })
    const after = sideRatings(st, 'home')
    expect(after.att).toBeGreaterThan(before.att)
    expect(after.def).toBeLessThan(before.def)
    expect(st.home.onPitch).toHaveLength(count)
    expect(new Set(st.home.onPitch.map((o) => o.slot)).size).toBe(count)
  })

  it('Platzverweise reduzieren die Spielerzahl', () => {
    for (let seed = 0; seed < 400; seed++) {
      const st = runToEnd(setup(seed))
      if (st.red[0] > 0) {
        expect(st.home.onPitch.length).toBeLessThan(11)
        expect(st.home.sentOff.length).toBe(st.red[0])
        return
      }
    }
    throw new Error('kein Platzverweis in 400 Spielen')
  })

  it('verletzte Spieler werden ausgewechselt', () => {
    for (let seed = 0; seed < 400; seed++) {
      const st = runToEnd(setup(seed))
      const inj = st.events.find((e) => e.type === 'injury' && e.side === 'away')
      if (inj) {
        expect(st.away.injured).toContain(inj.playerId)
        expect(st.away.onPitch.map((o) => o.playerId)).not.toContain(inj.playerId)
        return
      }
    }
    throw new Error('keine Verletzung in 400 Spielen')
  })
})

describe('profileOf', () => {
  it('zeigt die Wirkung der Taktik auf Angriff und Abwehr', () => {
    const squad = makeSquad('p', 70)
    const balanced = profileOf(makeSide('p', squad))
    const attacking = profileOf(makeSide('p', squad, { formation: '4-3-3', style: 'offensiv', pressing: 'mittel' }))
    expect(attacking.att).toBeGreaterThan(balanced.att)
    expect(attacking.def).toBeLessThan(balanced.def)
  })
})

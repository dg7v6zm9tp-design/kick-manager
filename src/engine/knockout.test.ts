import { describe, expect, it } from 'vitest'
import { buildTicker, standText } from './commentary'
import { createMatch, EXTRA_TIME_END, MATCH_MINUTES, runToEnd, shootoutDecided, stepMinute, toResult } from './match'
import { makeSide, makeSquad } from './testkit'

const side = (id: string, strength = 60) => makeSide(id, makeSquad(id, strength))

/** Seed eines Spiels gleich starker Teams, das die Bedingung erfüllt */
function findSeed(pred: (st: ReturnType<typeof runToEnd>) => boolean, knockout = true): number {
  for (let seed = 1; seed < 400; seed++) {
    if (pred(runToEnd(createMatch(side('h'), side('a'), seed, { knockout })))) return seed
  }
  throw new Error('kein passendes Spiel gefunden')
}

function findMatch(pred: (st: ReturnType<typeof runToEnd>) => boolean, knockout = true) {
  return runToEnd(createMatch(side('h'), side('a'), findSeed(pred, knockout), { knockout }))
}

describe('K.-o.-Spiele', () => {
  it('ohne K.-o. endet ein Unentschieden nach 90 Minuten', () => {
    const st = findMatch((s) => s.score[0] === s.score[1], false)
    expect(st.minute).toBe(MATCH_MINUTES)
    expect(st.extraTime).toBe(false)
    expect(st.shootout).toBeUndefined()
    expect(toResult(st).winnerId).toBeUndefined()
  })

  it('bei Gleichstand gibt es Verlängerung bis zur 120. Minute', () => {
    const st = findMatch((s) => s.extraTime && !s.shootout)
    expect(st.minute).toBe(EXTRA_TIME_END)
    expect(st.score[0]).not.toBe(st.score[1])
    expect(st.events.some((e) => e.type === 'extratime' && e.minute === 90)).toBe(true)
    const res = toResult(st)
    expect(res.extraTime).toBe(true)
    expect(res.winnerId).toBe(st.score[0] > st.score[1] ? 'h' : 'a')
  })

  it('ein Sieg in der regulären Spielzeit braucht keine Verlängerung', () => {
    const st = findMatch((s) => !s.extraTime)
    expect(st.minute).toBe(MATCH_MINUTES)
    expect(toResult(st).extraTime).toBeUndefined()
    expect(toResult(st).winnerId).toBeDefined()
  })

  it('das Elfmeterschießen hat immer einen Sieger', () => {
    const st = findMatch((s) => !!s.shootout)
    const so = st.shootout!
    expect(st.finished).toBe(true)
    expect(so.score[0]).not.toBe(so.score[1])
    const kicks = st.events.filter((e) => e.type === 'penScored' || e.type === 'penMissed')
    expect(kicks).toHaveLength(so.kicks)
    // abwechselnd, Heim beginnt
    kicks.forEach((e, i) => expect(e.side).toBe(i % 2 === 0 ? 'home' : 'away'))
    const res = toResult(st)
    expect(res.penalties).toEqual(so.score)
    expect(res.winnerId).toBe(so.score[0] > so.score[1] ? 'h' : 'a')
    const last = st.events[st.events.length - 1]
    expect(last.type).toBe('fulltime')
    expect(last.pens).toEqual(so.score)
  })

  it('im Elfmeterschießen kommt pro Schritt genau ein Schuss', () => {
    const seed = findSeed((s) => !!s.shootout)
    let st = createMatch(side('h'), side('a'), seed, { knockout: true })
    while (!st.shootout) st = stepMinute(st)
    expect(st.shootout.kicks).toBe(0)
    expect(st.events[st.events.length - 1].type).toBe('shootout')
    st = stepMinute(st)
    expect(st.shootout!.kicks).toBe(1)
    expect(st.minute).toBe(EXTRA_TIME_END)
  })

  it('erkennt, wann das Elfmeterschießen entschieden ist', () => {
    expect(shootoutDecided(6, [3, 0])).toBe(true) // 3:0 nach je drei Schüssen
    expect(shootoutDecided(5, [3, 0])).toBe(false) // Gast hat noch drei Schüsse
    expect(shootoutDecided(7, [1, 4])).toBe(true) // Heim kann höchstens noch 2 erreichen
    expect(shootoutDecided(6, [3, 1])).toBe(false)
    expect(shootoutDecided(10, [4, 4])).toBe(false)
    expect(shootoutDecided(10, [5, 4])).toBe(true)
    expect(shootoutDecided(11, [6, 5])).toBe(false) // Gast hat noch einen Schuss
    expect(shootoutDecided(12, [6, 5])).toBe(true)
    expect(shootoutDecided(9, [5, 4])).toBe(false) // Gast kann noch ausgleichen
  })

  it('neutraler Ort hebt den Heimvorteil auf', () => {
    let home = 0
    let away = 0
    for (let seed = 1; seed <= 150; seed++) {
      const st = runToEnd(createMatch(side('h'), side('a'), seed, { neutral: true }))
      home += st.score[0]
      away += st.score[1]
    }
    expect(Math.abs(home - away) / (home + away)).toBeLessThan(0.15)
  })

  it('der Ticker zeigt den Stand im Elfmeterschießen und am Ende den Zusatz', () => {
    const st = findMatch((s) => !!s.shootout)
    const lines = buildTicker(st.events, { home: 'Heim', away: 'Gast', stadium: 'Arena', round: 'Finale', name: () => 'Müller' }, 1)
    const pens = st.events.map((e, i) => ({ e, text: lines[i] })).filter(({ e }) => e.type === 'penScored' || e.type === 'penMissed')
    for (const { e, text } of pens) expect(text).toContain(`${e.pens![0]}:${e.pens![1]}`)
    const end = st.events[st.events.length - 1]
    expect(standText(end)).toMatch(/n\. V\., \d+:\d+ i\. E\.$/)
  })
})

import { describe, expect, it } from 'vitest'
import { FORMATION_LIST, FORMATIONS } from '../data/formations'
import type { CustomFormation, GameState } from '../types'
import {
  customIssues,
  decodeFormation,
  deleteFormation,
  encodeFormation,
  fiveAtBack,
  formationChoices,
  formationLabel,
  formationMod,
  formationSlots,
  isCustom,
  KEEPER,
  MAX_CUSTOM,
  MAX_NAME,
  saveFormation,
  shapeOf,
  slotRole,
} from './formations'
import { autoLineup, remapLineup } from './lineup'
import { changeTactics, createMatch, runToEnd, stepMinute } from './match'
import { BALANCED, makeSide, makeSquad } from './testkit'

const outfield = (f: keyof typeof FORMATIONS) => FORMATIONS[f].filter((s) => s.pos !== 'TW').map(({ x, y }) => ({ x, y }))
const stub = (formations: GameState['formations'] = []) => ({ formations }) as unknown as GameState
/** hoch stehendes 3-4-3 */
const HIGH = encodeFormation([
  { x: 26, y: 66 }, { x: 50, y: 68 }, { x: 74, y: 66 },
  { x: 12, y: 44 }, { x: 38, y: 48 }, { x: 62, y: 48 }, { x: 88, y: 44 },
  { x: 16, y: 20 }, { x: 50, y: 14 }, { x: 84, y: 20 },
])

describe('Rollen nach Lage', () => {
  it('passen zu allen Standardformationen', () => {
    for (const f of FORMATION_LIST) {
      for (const s of FORMATIONS[f]) if (s.pos !== 'TW') expect(slotRole(s.x, s.y), `${f} ${s.x}/${s.y}`).toBe(s.pos)
    }
  })

  it('außen hinten AV, außen vorn FL, zentral von hinten IV, ZM, OM, ST', () => {
    expect(slotRole(10, 70)).toBe('AV')
    expect(slotRole(90, 20)).toBe('FL')
    expect(slotRole(50, 80)).toBe('IV')
    expect(slotRole(50, 55)).toBe('ZM')
    expect(slotRole(50, 40)).toBe('OM')
    expect(slotRole(50, 15)).toBe('ST')
  })
})

describe('Code einer eigenen Formation', () => {
  it('überträgt eine Standardformation verlustfrei', () => {
    for (const f of FORMATION_LIST) {
      const code = encodeFormation(outfield(f))
      expect(isCustom(code)).toBe(true)
      const slots = decodeFormation(code)!
      expect(slots[0]).toEqual(KEEPER)
      expect(slots).toHaveLength(11)
      const sorted = (list: typeof slots) => list.map((s) => `${s.pos}${s.x}-${s.y}`).sort()
      expect(sorted(slots)).toEqual(sorted(FORMATIONS[f]))
    }
  })

  it('hängt nicht von der Reihenfolge ab, rundet und hält das Feld ein', () => {
    const pts = outfield('4-3-3')
    expect(encodeFormation([...pts].reverse())).toBe(encodeFormation(pts))
    const odd = encodeFormation([{ x: -5, y: 3.4 }, ...pts.slice(1)])
    const slots = decodeFormation(odd)!
    expect(slots.some((s) => s.x === 6 && s.y === 12)).toBe(true)
  })

  it('lehnt ungültige Codes ab und fällt auf 4-4-2 zurück', () => {
    expect(decodeFormation('eigen:10-10')).toBeNull()
    expect(decodeFormation('4-4-2')).toBeNull()
    expect(decodeFormation(`${encodeFormation(outfield('4-4-2'))}.50-50`)).toBeNull()
    expect(decodeFormation(encodeFormation(outfield('4-4-2')).replace(/\d+-\d+$/, '99-50'))).toBeNull()
    expect(formationSlots('eigen:kaputt' as CustomFormation)).toBe(FORMATIONS['4-4-2'])
    expect(formationSlots('4-3-3')).toBe(FORMATIONS['4-3-3'])
  })
})

describe('Form, Stärke und Bewertung', () => {
  it('Form der Standardformationen stimmt mit ihrem Namen überein', () => {
    for (const f of FORMATION_LIST) {
      expect(shapeOf(FORMATIONS[f])).toBe(f)
      expect(shapeOf(formationSlots(encodeFormation(outfield(f))))).toBe(f)
    }
    expect(shapeOf(formationSlots(HIGH))).toBe('3-4-3')
  })

  it('hohe Aufstellung stärkt den Angriff und schwächt die Abwehr, höchstens 5 %', () => {
    expect(formationMod(encodeFormation(outfield('4-4-2')))).toEqual({ att: 1, mid: 1, def: 1 })
    const high = formationMod(HIGH)
    expect(high.att).toBeGreaterThan(1)
    expect(high.def).toBeLessThan(1)
    const deep = formationMod(encodeFormation(outfield('5-3-2').map((p) => ({ x: p.x, y: Math.min(84, p.y + 25) }))))
    expect(deep.def).toBeGreaterThan(1)
    expect(deep.att).toBeGreaterThanOrEqual(0.95)
    expect(formationMod('4-3-3')).toEqual({ att: 1.05, mid: 0.99, def: 0.97 })
  })

  it('erkennt die Fünferkette auch in eigenen Formationen', () => {
    expect(fiveAtBack('5-3-2')).toBe(true)
    expect(fiveAtBack('4-4-2')).toBe(false)
    expect(fiveAtBack(encodeFormation(outfield('5-3-2')))).toBe(true)
    expect(fiveAtBack(HIGH)).toBe(false)
  })

  it('prüft Abwehr, Mittelfeld, Angriff und Abstände', () => {
    for (const f of FORMATION_LIST) expect(customIssues(FORMATIONS[f])).toEqual([])
    const two = decodeFormation(encodeFormation(outfield('4-4-2').map((p, i) => (i < 2 ? { x: p.x, y: 40 + i * 10 } : p))))!
    expect(customIssues(two).join(' ')).toMatch(/drei Abwehrspieler|zu eng/)
    const six = decodeFormation(
      encodeFormation([
        { x: 10, y: 70 }, { x: 26, y: 78 }, { x: 42, y: 78 }, { x: 58, y: 78 }, { x: 74, y: 78 }, { x: 90, y: 70 },
        { x: 30, y: 52 }, { x: 70, y: 52 }, { x: 38, y: 20 }, { x: 62, y: 20 },
      ]),
    )!
    expect(customIssues(six)).toContain('Höchstens fünf Abwehrspieler.')
    const noAttack = decodeFormation(encodeFormation(outfield('4-4-2').map((p) => ({ x: p.x, y: Math.max(p.y, 50) }))))!
    expect(customIssues(noAttack)).toContain('Mindestens ein Stürmer oder Flügelspieler.')
    const close = decodeFormation(encodeFormation(outfield('4-4-2').map((p, i) => (i === 9 ? { x: 40, y: 24 } : p))))!
    expect(customIssues(close)).toContain('Zwei Spieler stehen zu eng beieinander.')
    expect(customIssues([KEEPER])).toContain('Es braucht genau zehn Feldspieler.')
  })
})

describe('Speichern und Auswahl', () => {
  it('speichert mit Namen oder Form, ersetzt gleiche, begrenzt auf sechs', () => {
    let g = stub()
    const r = saveFormation(g, '  ', HIGH)
    expect(r.outcome).toBe('angenommen')
    expect(r.state.formations).toEqual([{ name: 'Eigene 3-4-3', code: HIGH }])
    expect(g.formations).toEqual([])
    g = r.state
    // gleiche Aufstellung unter neuem Namen ersetzt
    g = saveFormation(g, 'Vollgas', HIGH).state
    expect(g.formations).toEqual([{ name: 'Vollgas', code: HIGH }])
    expect(formationLabel(HIGH, g.formations)).toBe('Vollgas')
    expect(formationLabel(encodeFormation(outfield('4-2-3-1')))).toBe('Eigene 4-2-3-1')
    expect(formationLabel('5-3-2')).toBe('5-3-2')
    const long = saveFormation(g, 'x'.repeat(40), encodeFormation(outfield('4-4-2'))).state
    expect(long.formations!.at(-1)!.name).toHaveLength(MAX_NAME)
    for (let i = 0; i < MAX_CUSTOM; i++) {
      const code = encodeFormation(outfield('4-4-2').map((p, k) => (k === 9 ? { x: p.x, y: 12 + i } : p)))
      const res = saveFormation(g, `F${i}`, code)
      if (i < MAX_CUSTOM - 1) {
        expect(res.outcome).toBe('angenommen')
        g = res.state
      } else expect(res.outcome).toBe('fehler')
    }
    expect(g.formations).toHaveLength(MAX_CUSTOM)
    // gleicher Name ersetzt auch bei voller Liste
    expect(saveFormation(g, 'F0', HIGH).outcome).toBe('angenommen')
  })

  it('lehnt ungültige und unspielbare Formationen ab', () => {
    expect(saveFormation(stub(), 'A', 'eigen:1-1' as CustomFormation).outcome).toBe('fehler')
    const six = encodeFormation([
      { x: 10, y: 70 }, { x: 26, y: 78 }, { x: 42, y: 78 }, { x: 58, y: 78 }, { x: 74, y: 78 }, { x: 90, y: 70 },
      { x: 30, y: 52 }, { x: 70, y: 52 }, { x: 38, y: 20 }, { x: 62, y: 20 },
    ])
    expect(saveFormation(stub(), 'A', six)).toMatchObject({ outcome: 'fehler', message: 'Höchstens fünf Abwehrspieler.' })
  })

  it('löscht, Auswahl zeigt Standard, gespeicherte und die gespielte', () => {
    const g = saveFormation(stub(), 'Vollgas', HIGH).state
    const other = encodeFormation(outfield('4-2-3-1'))
    const choices = formationChoices(g, other)
    expect(choices.map((c) => c.label)).toEqual([...FORMATION_LIST, 'Vollgas', 'Eigene 4-2-3-1'])
    expect(formationChoices(g, '4-4-2')).toHaveLength(6)
    expect(formationChoices(g, 'eigen:kaputt' as CustomFormation)).toHaveLength(6)
    const d = deleteFormation(g, HIGH)
    expect(d.formations).toEqual([])
    expect(deleteFormation(d, HIGH)).toBe(d)
    expect(formationChoices(stub(undefined), HIGH).at(-1)).toEqual({ value: HIGH, label: 'Eigene 3-4-3', custom: true })
  })
})

describe('Eigene Formation im Spiel', () => {
  const squad = makeSquad('a', 65)
  const opp = makeSquad('b', 65)

  it('Aufstellung und Umstellung funktionieren', () => {
    const lineup = autoLineup(squad, HIGH)
    expect(lineup).toHaveLength(11)
    expect(squad.find((p) => p.id === lineup[0])!.position).toBe('TW')
    const re = remapLineup(autoLineup(squad, '4-4-2'), '4-4-2', HIGH, squad)
    expect([...re].sort()).toEqual([...autoLineup(squad, '4-4-2')].sort())
  })

  it('ein Spiel läuft durch, auch mit Umstellung in der Halbzeit', () => {
    const st = createMatch(makeSide('a', squad, { ...BALANCED, formation: HIGH }), makeSide('b', opp), 7)
    for (let i = 0; i < 45; i++) stepMinute(st)
    changeTactics(st, 'home', { ...BALANCED, formation: encodeFormation(outfield('5-3-2')) })
    expect(st.home.onPitch).toHaveLength(11)
    const end = runToEnd(st)
    expect(end.finished).toBe(true)
  })

  it('höhere Aufstellung schießt im Schnitt mehr Tore und kassiert mehr', () => {
    // gleiche Rollen wie im 4-4-2, nur Abwehr und Sturm höher bzw. tiefer
    const shift = (dDef: number, dAtt: number) =>
      encodeFormation(outfield('4-4-2').map((p) => ({ x: p.x, y: p.y >= 62 ? p.y + dDef : p.y < 30 ? p.y + dAtt : p.y })))
    const high = shift(-8, -8)
    const deep = shift(8, 6)
    expect(shapeOf(formationSlots(high))).toBe('4-4-2')
    expect(formationSlots(deep).map((s) => s.pos).sort()).toEqual(FORMATIONS['4-4-2'].map((s) => s.pos).sort())
    let gfHigh = 0
    let gaHigh = 0
    let gfDeep = 0
    let gaDeep = 0
    for (let k = 0; k < 600; k++) {
      const a = runToEnd(createMatch(makeSide('a', squad, { ...BALANCED, formation: high }), makeSide('b', opp), k))
      const b = runToEnd(createMatch(makeSide('a', squad, { ...BALANCED, formation: deep }), makeSide('b', opp), k))
      gfHigh += a.score[0]
      gaHigh += a.score[1]
      gfDeep += b.score[0]
      gaDeep += b.score[1]
    }
    expect(gfHigh).toBeGreaterThan(gfDeep)
    expect(gaHigh).toBeGreaterThan(gaDeep)
  })
})

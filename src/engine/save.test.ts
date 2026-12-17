import { describe, expect, it } from 'vitest'
import { createLeagueSetup, SAVE_VERSION, startCareer } from './game'
import { exportFileName, parseSave, saveMeta, SaveError, serializeSave } from './save'
import { playMatchday } from './season'

function game() {
  const setup = createLeagueSetup(11)
  return startCareer(setup, setup.league.teams[2].id, 'Kim')
}

describe('Speicherstand', () => {
  it('übersteht Speichern und Laden unverändert', () => {
    let g = game()
    g = playMatchday(playMatchday(g))
    const text = serializeSave(g, '2026-12-01T10:00:00.000Z')
    const { state, savedAt } = parseSave(text)
    expect(state).toEqual(g)
    expect(savedAt).toBe('2026-12-01T10:00:00.000Z')
  })

  it('geladener Stand spielt identisch weiter', () => {
    const g = playMatchday(game())
    const loaded = parseSave(serializeSave(g)).state
    expect(playMatchday(loaded)).toEqual(playMatchday(g))
  })

  it('lehnt fremde und kaputte Dateien mit verständlicher Meldung ab', () => {
    expect(() => parseSave('kein json')).toThrow(SaveError)
    expect(() => parseSave('{"foo":1}')).toThrow(/kein Spielstand/)
    const g = game()
    const broken = JSON.parse(serializeSave(g))
    broken.state.season.matchdays = []
    expect(() => parseSave(JSON.stringify(broken))).toThrow(/beschädigt/)
    const future = JSON.parse(serializeSave(g))
    future.version = SAVE_VERSION + 1
    expect(() => parseSave(JSON.stringify(future))).toThrow(/neueren Version/)
  })

  it('ergänzt fehlende Felder älterer Stände', () => {
    const g = game()
    const old = JSON.parse(serializeSave(g))
    old.version = 0
    delete old.state.negotiations
    delete old.state.boardConfidence
    const { state } = parseSave(JSON.stringify(old))
    expect(state.negotiations).toEqual([])
    expect(state.boardConfidence).toBe(60)
    expect(state.version).toBe(SAVE_VERSION)
  })

  it('liefert Kurzinfo und Dateinamen', () => {
    const g = game()
    const meta = saveMeta(g, 'x')
    expect(meta.club).toBe(g.teams[2].name)
    expect(meta.manager).toBe('Kim')
    expect(meta.played).toBe(0)
    expect(exportFileName(g)).toMatch(/^kick-manager-[a-z0-9-]+-2026-27-st00\.json$/)
  })
})

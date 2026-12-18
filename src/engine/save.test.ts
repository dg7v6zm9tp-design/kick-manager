import { describe, expect, it } from 'vitest'
import { SAVE_VERSION } from './game'
import { userLeague } from './query'
import { exportFileName, parseSave, saveMeta, SaveError, serializeSave } from './save'
import { playMatchday } from './season'
import { makeCareer } from './testkit'

function game() {
  const g = makeCareer(11, 8, 2)
  g.managerName = 'Kim'
  return g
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

  it('bleibt klein genug für den Browserspeicher', () => {
    const g = playMatchday(game())
    expect(serializeSave(g).length).toBeLessThan(1_200_000)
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
    broken.state.leagues[0].matchdays = []
    expect(() => parseSave(JSON.stringify(broken))).toThrow(/beschädigt/)
    const future = JSON.parse(serializeSave(g))
    future.version = SAVE_VERSION + 1
    expect(() => parseSave(JSON.stringify(future))).toThrow(/neueren Version/)
  })

  it('erklärt, warum alte Spielstände mit Fantasieliga nicht mehr laden', () => {
    const old = JSON.parse(serializeSave(game()))
    old.version = 1
    expect(() => parseSave(JSON.stringify(old))).toThrow(/alten Version/)
  })

  it('ergänzt fehlende Felder', () => {
    const g = game()
    const file = JSON.parse(serializeSave(g))
    delete file.state.negotiations
    delete file.state.jobOffers
    delete file.state.scouting
    const { state } = parseSave(JSON.stringify(file))
    expect(state.negotiations).toEqual([])
    expect(state.jobOffers).toEqual([])
    expect(state.scouting).toEqual({})
    expect(state.version).toBe(SAVE_VERSION)
  })

  it('hebt Spielstände aus der Bayern-Version auf alle Landesverbände', () => {
    const g = game()
    const file = JSON.parse(serializeSave(g))
    file.version = 2
    const teams = file.state.teams as Record<string, unknown>[]
    // alter Stand: Bayern-Kennzeichen statt Verband und Oberliga
    for (const t of teams) {
      t.bavarian = t.verband === 'by'
      if (t.verband === 'by') t.half = t.oberliga === 'by-nord' ? 'Nord' : 'Süd'
      delete t.verband
      delete t.oberliga
    }
    const pool = teams.find((t) => t.leagueId === 'extern-ol')!
    pool.leagueId = 'extern-by'
    const { state } = parseSave(JSON.stringify(file))
    expect(state.version).toBe(SAVE_VERSION)
    const byName = (name: string) => state.teams.find((t) => t.name === name)!
    expect(byName('1. FC Nürnberg')).toMatchObject({ verband: 'by', oberliga: 'by-nord' })
    expect(byName('Borussia Dortmund')).toMatchObject({ verband: 'wf', oberliga: 'wf' })
    expect(state.teams.find((t) => t.id === pool.id)!.leagueId).toBe('extern-ol')
    expect(state.teams.some((t) => 'bavarian' in t || 'half' in t)).toBe(false)
  })

  it('liefert Kurzinfo und Dateinamen', () => {
    const g = game()
    const meta = saveMeta(g, 'x')
    expect(meta.club).toBe(g.teams.find((t) => t.id === g.userTeamId)!.name)
    expect(meta.manager).toBe('Kim')
    expect(meta.league).toBe(userLeague(g).name)
    expect(meta.played).toBe(0)
    expect(exportFileName(g)).toMatch(/^kick-manager-[a-z0-9-]+-2025-26-st00\.json$/)
  })
})

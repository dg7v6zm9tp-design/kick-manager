import { useState } from 'react'
import type { SaveMeta } from '../engine/save'
import { useGame } from '../store/game'
import { listSlots, storageAvailable, type SlotId, type SlotInfo } from '../store/storage'
import { Button } from './ui'

export function formatSavedAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function MiniCrest({ meta }: { meta: SaveMeta }) {
  return (
    <span
      className="grid size-10 shrink-0 place-items-center rounded-xl font-display text-sm font-bold"
      style={{ background: meta.colors.primary, color: meta.colors.secondary }}
      aria-hidden
    >
      {meta.abbr}
    </span>
  )
}

export function SlotSummary({ meta }: { meta: SaveMeta }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <MiniCrest meta={meta} />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{meta.club}</span>
        <span className="block text-xs text-mut num">
          {meta.league ? `${meta.league} · ` : ''}
          {meta.gameOver ? 'Ohne Verein' : meta.seasonEnded ? 'Saisonende' : `Spieltag ${meta.played + 1}`} · Saison {meta.seasonLabel}
        </span>
        <span className="block text-xs text-mut">
          {meta.manager} · {formatSavedAt(meta.savedAt)}
        </span>
      </span>
    </span>
  )
}

/** Speicherplatz-Auswahl für ein neues Spiel oder einen Import */
export function SlotPicker({ value, onChange }: { value: SlotId; onChange: (s: SlotId) => void }) {
  const slots = listSlots()
  const chosen = slots.find((s) => s.slot === value)
  return (
    <div>
      <div className="mb-1 text-xs text-mut">Speicherplatz</div>
      <div className="flex gap-1 rounded-xl bg-panel2 p-1" role="radiogroup" aria-label="Speicherplatz">
        {slots.map(({ slot, meta }) => (
          <button
            key={slot}
            role="radio"
            aria-checked={value === slot}
            onClick={() => onChange(slot)}
            className={`min-h-11 flex-1 rounded-lg px-1 text-sm font-semibold ${value === slot ? 'bg-club text-club-ink' : 'text-mut hover:text-ink'}`}
          >
            {slot} · {meta ? 'belegt' : 'frei'}
          </button>
        ))}
      </div>
      {chosen?.meta && <p className="mt-1 text-xs text-draw">Überschreibt {chosen.meta.club} ({chosen.meta.seasonLabel}).</p>}
    </div>
  )
}

/** Liste der Speicherplätze: laden, hierhin speichern, löschen */
export function SaveSlots({ mode }: { mode: 'load' | 'manage' }) {
  const { loadSlot, saveToSlot, removeSlot, slot: current, game } = useGame()
  const [slots, setSlots] = useState<SlotInfo[]>(() => listSlots())
  const [confirm, setConfirm] = useState<{ slot: SlotId; action: 'save' | 'delete' | 'load' } | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const refresh = () => setSlots(listSlots())

  if (!storageAvailable()) {
    return <p className="rounded-xl bg-panel2 p-3 text-sm text-mut">Dieser Browser erlaubt kein Speichern. Sichere dein Spiel über den Export.</p>
  }

  const run = (slot: SlotId, action: 'save' | 'delete' | 'load') => {
    setConfirm(null)
    if (action === 'load') {
      const err = loadSlot(slot)
      setMsg(err)
    } else if (action === 'save') {
      const err = saveToSlot(slot)
      setMsg(err ?? `Gespeichert auf Platz ${slot}.`)
    } else {
      removeSlot(slot)
      setMsg(`Platz ${slot} gelöscht.`)
    }
    refresh()
  }

  const visible = mode === 'load' ? slots.filter((s) => s.meta) : slots
  if (visible.length === 0) return <p className="text-sm text-mut">Noch keine Spielstände gespeichert.</p>

  return (
    <div className="grid gap-2">
      {visible.map(({ slot, meta }) => {
        const isCurrent = current === slot && !!game
        const ask = confirm?.slot === slot ? confirm.action : null
        return (
          <div key={slot} className={`grid gap-2 rounded-2xl p-3 ${isCurrent ? 'bg-panel2 ring-2 ring-club' : 'bg-panel2'}`}>
            <div className="flex items-center gap-2">
              <span className="w-5 shrink-0 font-display text-xl font-bold text-mut">{slot}</span>
              {meta ? <SlotSummary meta={meta} /> : <span className="flex-1 text-sm text-mut">Leer</span>}
              {isCurrent && <span className="shrink-0 rounded bg-club px-1.5 py-0.5 text-[11px] font-semibold text-club-ink">aktiv</span>}
            </div>
            {ask ? (
              <div className="grid gap-2">
                <p className="text-sm">
                  {ask === 'delete' && 'Spielstand wirklich löschen?'}
                  {ask === 'save' && `${meta?.club ?? 'Spielstand'} überschreiben?`}
                  {ask === 'load' && 'Ungespeicherter Fortschritt des laufenden Spiels geht verloren. Trotzdem laden?'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant={ask === 'delete' ? 'danger' : 'primary'} onClick={() => run(slot, ask)}>
                    Ja
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirm(null)}>
                    Abbrechen
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {meta && !isCurrent && (
                  <Button className="flex-1" onClick={() => (game && !current ? setConfirm({ slot, action: 'load' }) : run(slot, 'load'))}>
                    Laden
                  </Button>
                )}
                {mode === 'manage' && game && !isCurrent && (
                  <Button variant="ghost" className="flex-1" onClick={() => (meta ? setConfirm({ slot, action: 'save' }) : run(slot, 'save'))}>
                    Hier speichern
                  </Button>
                )}
                {meta && !isCurrent && (
                  <Button variant="ghost" className="flex-1" onClick={() => setConfirm({ slot, action: 'delete' })}>
                    Löschen
                  </Button>
                )}
              </div>
            )}
          </div>
        )
      })}
      {msg && (
        <p className="text-sm text-mut" role="status">
          {msg}
        </p>
      )}
    </div>
  )
}

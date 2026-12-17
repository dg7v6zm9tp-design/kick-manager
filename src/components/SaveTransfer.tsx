import { useRef, useState } from 'react'
import { exportFileName, serializeSave } from '../engine/save'
import { useGame } from '../store/game'
import { firstFreeSlot, storageAvailable, type SlotId } from '../store/storage'
import { SlotPicker } from './SaveSlots'
import { Button } from './ui'

/** Spielstand als JSON exportieren: Datei herunterladen oder Text kopieren */
export function ExportSave() {
  const game = useGame((s) => s.game)
  const [text, setText] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  if (!game) return null

  const download = () => {
    const json = serializeSave(game)
    setText(json)
    try {
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = exportFileName(game)
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      setMsg('Download gestartet. Falls nichts passiert, kopiere den Text unten.')
    } catch {
      setMsg('Download nicht möglich – kopiere den Text unten.')
    }
  }

  const copy = async () => {
    const json = text ?? serializeSave(game)
    setText(json)
    try {
      await navigator.clipboard.writeText(json)
      setMsg('Spielstand in die Zwischenablage kopiert.')
    } catch {
      // Fallback: Text markieren, damit er manuell kopiert werden kann
      area.current?.focus()
      area.current?.select()
      setMsg('Kopieren nicht erlaubt – der Text ist markiert, kopiere ihn manuell.')
    }
  }

  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={download}>Als Datei speichern</Button>
        <Button variant="ghost" onClick={copy}>
          Text kopieren
        </Button>
      </div>
      {msg && (
        <p className="text-sm text-mut" role="status">
          {msg}
        </p>
      )}
      {text && (
        <textarea
          ref={area}
          readOnly
          value={text}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Exportierter Spielstand"
          className="h-24 w-full rounded-xl border border-line bg-panel p-2 font-mono text-xs text-mut"
        />
      )}
    </div>
  )
}

/** Spielstand aus Datei oder eingefügtem Text laden */
export function ImportSave({ onDone }: { onDone?: () => void }) {
  const importSave = useGame((s) => s.importSave)
  const current = useGame((s) => s.slot)
  const canStore = storageAvailable()
  const [slot, setSlot] = useState<SlotId>(() => firstFreeSlot() ?? current ?? 1)
  const [paste, setPaste] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  const load = (text: string) => {
    const err = importSave(text, canStore ? slot : null)
    setMsg(err)
    if (!err) onDone?.()
  }

  const onFile = (file: File | undefined) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => load(String(reader.result ?? ''))
    reader.onerror = () => setMsg('Die Datei konnte nicht gelesen werden.')
    reader.readAsText(file)
  }

  return (
    <div className="grid gap-3">
      {canStore && <SlotPicker value={slot} onChange={setSlot} />}
      <label className="grid gap-1">
        <span className="text-xs text-mut">Spielstand-Datei (.json)</span>
        <input
          id="import-file"
          type="file"
          accept=".json,application/json"
          onChange={(e) => onFile(e.target.files?.[0])}
          className="block w-full rounded-xl bg-panel2 p-2 text-sm file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-club file:px-3 file:font-semibold file:text-club-ink"
        />
      </label>
      <details>
        <summary className="min-h-11 cursor-pointer py-2 text-sm text-mut">Oder exportierten Text einfügen</summary>
        <textarea
          id="import-text"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          placeholder='{"app":"kick-manager", …}'
          className="h-24 w-full rounded-xl border border-line bg-panel p-2 font-mono text-xs"
        />
        <Button variant="ghost" className="mt-2 w-full" disabled={!paste.trim()} onClick={() => load(paste)}>
          Text laden
        </Button>
      </details>
      {msg && (
        <p className="text-sm text-loss" role="alert">
          {msg}
        </p>
      )}
    </div>
  )
}

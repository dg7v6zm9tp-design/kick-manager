import { useMemo, useState } from 'react'
import { Crest } from '../components/Crest'
import { SlotPicker } from '../components/SaveSlots'
import { Button, Card } from '../components/ui'
import { squadStrength } from '../engine/ai'
import { objectiveFor } from '../engine/season'
import { formatMoney } from '../engine/value'
import { useGame } from '../store/game'
import { firstFreeSlot, listSlots, storageAvailable, type SlotId } from '../store/storage'

/** Freier Platz, sonst der am längsten nicht gespeicherte */
function defaultSlot(): SlotId {
  const free = firstFreeSlot()
  if (free) return free
  return [...listSlots()].sort((a, b) => (a.meta?.savedAt ?? '').localeCompare(b.meta?.savedAt ?? ''))[0].slot
}

export function ClubSelect() {
  const setup = useGame((s) => s.setup)
  const chooseClub = useGame((s) => s.chooseClub)
  const newSetup = useGame((s) => s.newSetup)
  const [selected, setSelected] = useState<string | null>(null)
  const [name, setName] = useState('')
  const canStore = storageAvailable()
  const [slot, setSlot] = useState<SlotId>(defaultSlot)

  const clubs = useMemo(() => {
    if (!setup) return []
    const { teams, players } = setup.league
    return teams
      .map((t) => {
        const squad = Object.values(players).filter((p) => p.teamId === t.id)
        return { t, strength: squadStrength(squad), objective: objectiveFor({ teams, players }, t.id) }
      })
      .sort((a, b) => b.strength - a.strength)
  }, [setup])

  if (!setup) return null

  const chosen = clubs.find((c) => c.t.id === selected)

  return (
    <div className="mx-auto max-w-3xl px-4 pb-64 pt-6" style={{ marginTop: 'env(safe-area-inset-top)' }}>
      <h1 className="font-display text-4xl font-bold leading-tight">Wähle deinen Verein</h1>
      <p className="mt-1 text-mut">Favorit oder Abstiegskandidat – der Vorstand setzt das Saisonziel nach der Kaderstärke.</p>
      <ul className="mt-5 grid gap-2">
        {clubs.map(({ t, strength, objective }) => {
          const active = t.id === selected
          return (
            <li key={t.id}>
              <button
                onClick={() => setSelected(t.id)}
                aria-pressed={active}
                className={`flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition ${active ? 'border-club bg-panel2' : 'border-transparent bg-panel hover:bg-panel2'}`}
                style={active ? ({ '--club': t.colors.primary } as React.CSSProperties) : undefined}
              >
                <Crest team={t} size={48} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{t.name}</div>
                  <div className="text-sm text-mut">Ziel: {objective.label}</div>
                  <div className="text-xs text-mut">
                    {t.stadium.name} · {t.stadium.capacity.toLocaleString('de-DE')} Plätze · Budget {formatMoney(t.balance)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-display text-3xl font-bold leading-none num">{Math.round(strength)}</div>
                  <div className="text-[11px] text-mut">Stärke</div>
                </div>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-night/95 backdrop-blur" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <Card className="mx-auto flex max-w-3xl flex-wrap items-end gap-3 rounded-none bg-transparent">
          {canStore && (
            <div className="w-full">
              <SlotPicker value={slot} onChange={setSlot} />
            </div>
          )}
          <label className="min-w-40 flex-1">
            <span className="text-xs text-mut">Dein Name als Trainer</span>
            <input
              id="manager-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Trainer"
              maxLength={30}
              className="mt-1 block min-h-11 w-full rounded-xl border border-line bg-panel px-3 text-base"
            />
          </label>
          <Button variant="ghost" onClick={() => newSetup()}>
            Neue Liga
          </Button>
          <Button disabled={!chosen} onClick={() => chosen && chooseClub(chosen.t.id, name, canStore ? slot : null)}>
            {chosen ? `Mit ${chosen.t.shortName} starten` : 'Verein wählen'}
          </Button>
        </Card>
      </div>
    </div>
  )
}

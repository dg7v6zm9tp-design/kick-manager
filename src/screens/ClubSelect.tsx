import { useMemo, useState } from 'react'
import { Crest } from '../components/Crest'
import { SlotPicker } from '../components/SaveSlots'
import { Button, Card } from '../components/ui'
import { regionById, REGIONS } from '../data/regions'
import { LANDS, verbandById } from '../data/verbaende'
import { objectiveFor } from '../engine/season'
import { formatMoney } from '../engine/value'
import { LOWEST_LEVEL } from '../engine/world'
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
  const [level, setLevel] = useState(LOWEST_LEVEL)
  const [selected, setSelected] = useState<string | null>(null)
  const [name, setName] = useState('')
  const canStore = storageAvailable()
  const [slot, setSlot] = useState<SlotId>(defaultSlot)

  const league = setup?.leagues.find((l) => l.level === level)
  const clubs = useMemo(() => {
    if (!setup || !league) return []
    const view = { teams: setup.teams, players: {}, leagues: setup.leagues }
    return setup.teams
      .filter((t) => league.teamIds.includes(t.id))
      .map((t) => ({ t, objective: objectiveFor(view, t.id) }))
      .sort((a, b) => b.t.rating - a.t.rating || a.t.name.localeCompare(b.t.name, 'de'))
  }, [setup, league])

  if (!setup || !league) return null
  const chosen = clubs.find((c) => c.t.id === selected)
  const region = regionById(setup.bezirk)
  const land = verbandById(region.verband).land
  const regions = REGIONS.filter((r) => verbandById(r.verband).land === land)
  const severalVerbaende = new Set(regions.map((r) => r.verband)).size > 1

  const changeRegion = (id: string) => {
    setSelected(null)
    newSetup(setup.seed, id)
  }
  const changeLand = (name: string) => changeRegion(REGIONS.find((r) => verbandById(r.verband).land === name)!.id)

  return (
    <div className="mx-auto max-w-3xl px-4 pb-72 pt-6" style={{ marginTop: 'env(safe-area-inset-top)' }}>
      <h1 className="font-display text-4xl font-bold leading-tight">Wähle deinen Verein</h1>
      <p className="mt-1 text-mut">
        Von der untersten Kreisklasse bis zur Bundesliga, in jedem Bundesland: Starte ganz unten und arbeite dich hoch – oder übernimm gleich einen Profiklub.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1">
          <span className="text-xs text-mut">Bundesland</span>
          <select
            value={land}
            onChange={(e) => changeLand(e.target.value)}
            className="min-h-11 rounded-xl border border-line bg-panel px-3 text-base"
          >
            {LANDS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-mut">{region.verband === 'by' ? 'Bezirk' : 'Region'} (Amateurligen)</span>
          <select
            value={region.id}
            onChange={(e) => changeRegion(e.target.value)}
            disabled={regions.length < 2}
            className="min-h-11 rounded-xl border border-line bg-panel px-3 text-base disabled:opacity-70"
          >
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {severalVerbaende ? `${r.name} (${verbandById(r.verband).name})` : r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-mut">Spielklasse</span>
          <select
            value={level}
            onChange={(e) => {
              setLevel(Number(e.target.value))
              setSelected(null)
            }}
            className="min-h-11 rounded-xl border border-line bg-panel px-3 text-base"
          >
            {setup.leagues.map((l) => (
              <option key={l.id} value={l.level}>
                {l.level}. {l.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-2 text-xs text-mut">
        {level >= 6
          ? `Vereine aus echten Orten der Region ${region.name}; die Zusammensetzung der Liga ist ausgedacht. Spieler sind erfunden.`
          : 'Echte Vereine (Stand 2025/26, ohne Gewähr) mit selbst gezeichneten Wappen. Spieler sind erfunden.'}
      </p>

      <ul className="mt-4 grid gap-2">
        {clubs.map(({ t, objective }) => {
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
                  <div className="truncate text-xs text-mut">
                    {t.stadium.name} · {t.stadium.capacity.toLocaleString('de-DE')} Plätze · Kontostand {formatMoney(t.balance)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-display text-3xl font-bold leading-none num">{t.rating}</div>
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
          {level >= 6 && (
            <Button variant="ghost" onClick={() => (setSelected(null), newSetup(undefined, setup.bezirk))}>
              Andere Vereine
            </Button>
          )}
          <Button disabled={!chosen} onClick={() => chosen && chooseClub(chosen.t.id, name, canStore ? slot : null)}>
            {chosen ? `Mit ${chosen.t.shortName} starten` : 'Verein wählen'}
          </Button>
        </Card>
      </div>
    </div>
  )
}

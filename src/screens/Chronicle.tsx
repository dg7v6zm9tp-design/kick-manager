import { useMemo, useRef, useState } from 'react'
import { canvasBlob, renderChronicleImage } from '../components/chronicleImage'
import { Crest } from '../components/Crest'
import { Sheet } from '../components/PlayerBits'
import { Button, Card, Empty, Segmented, Stat, Title } from '../components/ui'
import { CHRONICLE_ICON, CHRONICLE_LABEL, chronicleFileName, chronicleSpan, clubChronicle, filterChronicle, shareSelection, type ChronicleEntry } from '../engine/chronicle'
import { museumClubs, museumFacts } from '../engine/museum'
import { teamById } from '../engine/query'
import { useGame } from '../store/game'

const FILTERS = ['Alles', 'Wichtiges', 'Höhepunkte'] as const
type Filter = (typeof FILTERS)[number]
const MIN_WEIGHT: Record<Filter, 1 | 2 | 3> = { Alles: 1, Wichtiges: 2, Höhepunkte: 3 }
/** Einträge auf dem Bild */
const IMAGE_ENTRIES = 7

/** Vereinschronik: Zeitstrahl aller Meilensteine, als Bild teilbar */
export function ChronicleScreen() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  const clubs = museumClubs(game)
  const [clubId, setClubId] = useState(game.userTeamId)
  const [filter, setFilter] = useState<Filter>('Alles')
  const [image, setImage] = useState<{ url: string; blob: Blob; name: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const crestRef = useRef<HTMLDivElement>(null)
  const team = teamById(game, clubs.includes(clubId) || clubId === game.userTeamId ? clubId : game.userTeamId)
  const all = useMemo(() => clubChronicle(game, team.id), [game, team.id])
  const shown = filterChronicle(all, MIN_WEIGHT[filter])
  const facts = museumFacts(game, team.id)
  const span = chronicleSpan(game, team.id)
  const seasons = [...new Set(shown.map((e) => e.season))].sort((a, b) => b - a)

  const makeImage = async () => {
    setBusy(true)
    setNote(null)
    try {
      const svg = crestRef.current?.querySelector('svg')
      const crestSvg = svg ? new XMLSerializer().serializeToString(svg) : null
      const canvas = await renderChronicleImage({
        team,
        crestSvg,
        title: team.name,
        subtitle: `${game.managerName} · ${span}`,
        facts: [
          { label: 'Saisons', value: String(Math.max(facts.seasons, 1)) },
          { label: 'Titel', value: String(facts.titles) },
          { label: 'Aufstiege', value: String(facts.promotions) },
        ],
        entries: shareSelection(all, IMAGE_ENTRIES),
        footer: `Stand: Saison ${game.season.label}`,
      })
      const blob = await canvasBlob(canvas)
      if (!blob) throw new Error('Kein Bild')
      if (image) URL.revokeObjectURL(image.url)
      setImage({ url: URL.createObjectURL(blob), blob, name: chronicleFileName(team.name, game.season.label) })
    } catch {
      setNote('Das Bild konnte nicht erzeugt werden.')
    } finally {
      setBusy(false)
    }
  }

  const share = async () => {
    if (!image) return
    const file = new File([image.blob], image.name, { type: 'image/png' })
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: `Vereinschronik ${team.name}` })
        setNote('Geteilt.')
      } catch {
        // abgebrochen
      }
      return
    }
    download()
  }

  const download = () => {
    if (!image) return
    const a = document.createElement('a')
    a.href = image.url
    a.download = image.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setNote(`Gespeichert als ${image.name}.`)
  }

  return (
    <div className="grid gap-4">
      <Card className="grid gap-4">
        <div className="flex items-center gap-3">
          <div ref={crestRef}>
            <Crest team={team} size={56} />
          </div>
          <div className="min-w-0 flex-1">
            <Title>Vereinschronik</Title>
            <p className="truncate text-sm text-mut">
              {team.name}
              {span ? ` · ${span}` : ''}
            </p>
          </div>
        </div>
        {clubs.length > 1 && (
          <label className="grid gap-1 text-sm">
            <span className="text-xs text-mut">Verein</span>
            <select value={team.id} onChange={(e) => setClubId(e.target.value)} className="min-h-11 rounded-xl border border-line bg-panel2 px-3 text-base">
              {clubs.map((id) => (
                <option key={id} value={id}>
                  {teamById(game, id).name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Saisons" value={Math.max(facts.seasons, 1)} />
          <Stat label="Titel" value={facts.titles} />
          <Stat label="Aufstiege" value={facts.promotions} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={makeImage} disabled={busy}>
            {busy ? 'Bild entsteht …' : 'Als Bild teilen'}
          </Button>
          <Button variant="ghost" onClick={() => go('museum')}>
            Zum Museum
          </Button>
        </div>
        {note && !image && (
          <p className="text-sm text-mut" role="status">
            {note}
          </p>
        )}
      </Card>

      <Segmented label="Anzeigen" value={filter} options={FILTERS} onChange={setFilter} />

      {shown.length === 0 ? (
        <Empty>Noch keine {filter === 'Alles' ? 'Einträge' : filter}. Die Chronik wächst mit jeder Saison.</Empty>
      ) : (
        <Card>
          <ol className="grid gap-5" aria-label="Zeitstrahl">
            {seasons.map((n) => {
              const items = shown.filter((e) => e.season === n).reverse()
              return (
                <li key={n}>
                  <h3 className="mb-2 font-display text-xl font-bold num">{items[0].label}</h3>
                  <ol className="relative grid gap-3 border-l-2 border-line pl-5">
                    {items.map((e) => (
                      <EntryRow key={e.id} e={e} />
                    ))}
                  </ol>
                </li>
              )
            })}
          </ol>
        </Card>
      )}

      {image && (
        <Sheet title="Vereinschronik als Bild" onClose={() => (URL.revokeObjectURL(image.url), setImage(null), setNote(null))}>
          <div className="grid gap-3">
            <img src={image.url} alt={`Vereinschronik ${team.name}: die wichtigsten Meilensteine als Bild`} className="w-full rounded-xl border border-line" />
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={share}>Teilen</Button>
              <Button variant="ghost" onClick={download}>
                Herunterladen
              </Button>
            </div>
            <p className="text-xs text-mut">Auf dem Handy: Teilen öffnet WhatsApp, Instagram & Co.; alternativ das Bild lange drücken und speichern.</p>
            {note && (
              <p className="text-sm text-mut" role="status">
                {note}
              </p>
            )}
          </div>
        </Sheet>
      )}
    </div>
  )
}

function EntryRow({ e }: { e: ChronicleEntry }) {
  const big = e.weight === 3
  return (
    <li className="relative">
      <span
        aria-hidden
        className={`absolute -left-[2.15rem] top-0.5 grid h-6 w-6 place-items-center rounded-full border-2 text-[12px] ${big ? 'border-ink bg-club text-club-ink' : 'border-line bg-panel2'}`}
      >
        {CHRONICLE_ICON[e.kind]}
      </span>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-mut">{CHRONICLE_LABEL[e.kind]}</div>
      <div className={big ? 'font-display text-lg font-bold leading-tight' : 'font-semibold leading-snug'}>{e.title}</div>
      {e.text && <div className="text-sm text-mut">{e.text}</div>}
    </li>
  )
}

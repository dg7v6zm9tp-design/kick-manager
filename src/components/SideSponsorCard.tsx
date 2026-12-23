import { useState } from 'react'
import { seasonLabel } from '../engine/game'
import { activeSideDeals } from '../engine/finance'
import { seasonValue, SIDE_ORDER, SIDE_SLOTS, slotValue } from '../engine/sponsors'
import { formatMoney } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, SideDeal, SideSlot } from '../types'
import { Feedback } from './TransferActions'
import { Button, Card, Title } from './ui'

const seasons = (n: number) => (n === 1 ? '1 Saison' : `${n} Saisons`)
const euroCents = (x: number) => x.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'

/** Konditionen eines Vertrags bzw. Angebots als Liste */
function Terms({ game, deal }: { game: GameState; deal: SideDeal }) {
  const rows: [string, string][] = []
  if (deal.perSeason > 0) rows.push(['fest je Saison', formatMoney(deal.perSeason)])
  if (deal.perFan) rows.push(['je Zuschauer (Heimspiel)', euroCents(deal.perFan)])
  if (deal.perHome) rows.push(['je Heimspiel (volles Haus)', formatMoney(deal.perHome)])
  if (deal.shopBonus) rows.push(['Fanartikel-Umsatz', `+${Math.round(deal.shopBonus * 100)} %`])
  if (deal.promotionBonus) rows.push(['Prämie bei Aufstieg', formatMoney(deal.promotionBonus)])
  rows.push(['Laufzeit', seasons(deal.seasons)])
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 text-xs">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-mut">{k}</dt>
          <dd className="text-right font-semibold num">{v}</dd>
        </div>
      ))}
      <dt className="text-mut">≈ je Saison bei erwarteter Kulisse</dt>
      <dd className="text-right font-semibold num">{formatMoney(seasonValue(game, deal))}</dd>
    </dl>
  )
}

function SlotRow({ game, slot, onResult }: { game: GameState; slot: SideSlot; onResult: (fb: TransferFeedback) => void }) {
  const sign = useGame((s) => s.signSide)
  const deal = activeSideDeals(game).find((d) => d.slot === slot)
  const offers = (game.sideOffers ?? []).map((o, i) => ({ o, i })).filter(({ o }) => o.slot === slot)
  const def = SIDE_SLOTS[slot]
  const status = deal ? `✓ ${deal.name}` : offers.length > 0 ? `frei · ${offers.length} Angebote` : 'frei'
  return (
    <details className="group rounded-xl bg-panel2">
      <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-3 py-2">
        <span className="font-semibold">{def.label}</span>
        <span className={`min-w-0 truncate text-right text-sm ${deal ? 'text-win' : 'text-mut'}`}>{status}</span>
      </summary>
      <div className="grid gap-2 px-3 pb-3">
        <p className="text-xs text-mut">
          {def.text} Ohne Vertrag zahlt die Liga pauschal {formatMoney(slotValue(game, slot))} je Saison.
        </p>
        {deal && (
          <div className="grid gap-2 rounded-lg bg-panel p-2">
            <div className="flex flex-wrap justify-between gap-x-2 text-sm">
              <b>{deal.name}</b>
              <span className="text-mut">bis Saison {seasonLabel(deal.until ?? game.season.number)}</span>
            </div>
            {deal.stadiumName && <p className="text-xs">Stadion: {deal.stadiumName} (vorher {deal.formerName})</p>}
            <Terms game={game} deal={deal} />
          </div>
        )}
        {!deal &&
          offers.map(({ o, i }) => (
            <div key={o.name} className="grid gap-2 rounded-lg bg-panel p-2">
              <b className="text-sm">{o.name}</b>
              {o.stadiumName && (
                <p className="text-xs">
                  Neuer Name: <b>{o.stadiumName}</b>
                  <span className="block text-draw">! Fanstimmung {o.fanMood} beim Abschluss</span>
                </p>
              )}
              <Terms game={game} deal={o} />
              <Button onClick={() => onResult(sign(i))}>Unterschreiben</Button>
            </div>
          ))}
        {!deal && offers.length === 0 && <p className="text-xs text-mut">Neue Angebote gibt es zur nächsten Saison.</p>}
      </div>
    </details>
  )
}

/** Werbeflächen neben dem Hauptsponsor */
export function SideSponsorCard({ game }: { game: GameState }) {
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const deals = activeSideDeals(game)
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Weitere Sponsoren</Title>
        <p className="mt-1 text-sm text-mut">
          {deals.length} von {SIDE_ORDER.length} Werbeflächen vergeben. Für jede Fläche ohne Vertrag zahlt die Liga einen pauschalen Anteil am Sponsoring – ein
          Vertrag ersetzt ihn durch eigene Konditionen. Die Verträge gelten fest, auch nach Auf- oder Abstieg; gezahlt wird ab dem nächsten Ligaspieltag, die
          laufende Saison zählt als erste.
        </p>
      </div>
      <Feedback fb={fb} />
      <div className="grid gap-2">
        {SIDE_ORDER.map((slot) => (
          <SlotRow key={slot} game={game} slot={slot} onResult={setFb} />
        ))}
      </div>
    </Card>
  )
}

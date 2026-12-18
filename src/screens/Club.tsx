import { useState } from 'react'
import { Feedback } from '../components/TransferActions'
import { Button, Card, Title } from '../components/ui'
import { buildBlocker, buildOffers, expectedHomeCrowd, homeCrowdStats, SPONSOR_KINDS } from '../engine/club'
import { CONSTRUCTION_LOSS, FULL_HOUSE, FULL_HOUSE_BONUS, gatePrice, TICKET_LEVELS } from '../engine/finance'
import { teamById, userLeague } from '../engine/query'
import { formatMoney, formatPrice } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, SponsorDeal } from '../types'

const num = (x: number) => Math.round(x).toLocaleString('de-DE')
const pct = (x: number) => `${Math.round(x * 100)} %`

/** Stadion, Eintrittspreise und Hauptsponsor des eigenen Vereins */
export function Club() {
  const game = useGame((s) => s.game)!
  const go = useGame((s) => s.go)
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="grid content-start gap-4">
        <StadiumCard game={game} />
        <TicketCard game={game} />
      </div>
      <div className="grid content-start gap-4">
        <SponsorCard game={game} />
        <Button variant="ghost" onClick={() => go('finanzen')}>
          Zu den Finanzen
        </Button>
      </div>
    </div>
  )
}

function StadiumCard({ game }: { game: GameState }) {
  const build = useGame((s) => s.buildStadium)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const team = teamById(game, game.userTeamId)
  const stats = homeCrowdStats(game)
  const b = game.stadiumBuild
  const offers = buildOffers(game)
  const crowd = expectedHomeCrowd(game)
  const demandShare = crowd.capacity > 0 ? crowd.demand / crowd.capacity : 0
  return (
    <Card className="grid gap-3">
      <div>
        <Title>{team.stadium.name}</Title>
        <p className="text-sm text-mut num">
          {num(team.stadium.capacity)} Plätze
          {team.stadium.built ? ` · davon ${num(team.stadium.built)} selbst ausgebaut` : ''}
        </p>
      </div>
      {stats.games > 0 ? (
        <div>
          <div className="flex justify-between gap-2 text-sm">
            <span>
              Schnitt {num(stats.average)} Zuschauer in {stats.games} {stats.games === 1 ? 'Heimspiel' : 'Heimspielen'}
            </span>
            <span className="shrink-0 whitespace-nowrap font-semibold num">{pct(stats.occupancy)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-line" role="meter" aria-label="Auslastung" aria-valuenow={Math.round(stats.occupancy * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full ${stats.occupancy >= FULL_HOUSE ? 'bg-win' : 'bg-club'}`} style={{ width: pct(stats.occupancy).replace(' ', '') }} />
          </div>
          {stats.soldOut > 0 && <p className="mt-1 text-xs text-mut">{stats.soldOut}× ausverkauft</p>}
        </div>
      ) : (
        <p className="text-sm text-mut">Noch kein Heimspiel in dieser Saison.</p>
      )}

      {b ? (
        <div className="rounded-xl bg-panel2 p-3">
          <div className="flex justify-between gap-2 text-sm">
            <span className="font-semibold">{b.label}: +{num(b.seats)} Plätze</span>
            <span className="shrink-0 text-mut num">noch {b.left} {b.left === 1 ? 'Spieltag' : 'Spieltage'}</span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-line">
            <div className="h-full rounded-full bg-club" style={{ width: `${((b.total - b.left) / b.total) * 100}%` }} />
          </div>
          <p className="mt-2 text-xs text-mut">Während der Bauarbeiten sind {pct(CONSTRUCTION_LOSS)} der Plätze gesperrt. Die Sommerpause zählt mit.</p>
        </div>
      ) : (
        <div className="grid gap-2">
          <div className="text-sm font-semibold">Ausbauen</div>
          {demandShare < 0.75 && (
            <p className="text-xs text-mut">
              Ein Ausbau lohnt sich erst, wenn das Stadion voll wird: Beim jetzigen Preis kommen voraussichtlich {pct(demandShare)} der Plätze.
            </p>
          )}
          {offers.length === 0 && <p className="text-sm text-mut">Größer geht es nicht.</p>}
          {offers.map((o) => {
            const blocker = buildBlocker(game, o)
            return (
              <div key={o.index} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-panel2 p-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    {o.label} · +{num(o.seats)} Plätze
                  </div>
                  <div className="text-xs text-mut num">
                    {formatMoney(o.cost)} · {o.total} Spieltage Bauzeit
                  </div>
                </div>
                <Button disabled={blocker !== null} onClick={() => setFb(build(o.index))} title={blocker ?? undefined}>
                  Bauen
                </Button>
              </div>
            )
          })}
          {!game.stadiumBuild && offers.length > 0 && offers.every((o) => buildBlocker(game, o)) && (
            <p className="text-xs text-mut">Für einen Ausbau reicht der Kontostand ({formatMoney(team.balance)}) noch nicht.</p>
          )}
        </div>
      )}
      <Feedback fb={fb} />
    </Card>
  )
}

function TicketCard({ game }: { game: GameState }) {
  const setTicket = useGame((s) => s.setTicketLevel)
  const level = userLeague(game).level
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Eintrittspreise</Title>
        <p className="mt-1 text-sm text-mut">
          Billige Karten füllen das Stadion, teure bringen mehr Geld pro Zuschauer. Ab {pct(FULL_HOUSE)} Auslastung trägt das volle Haus die
          Mannschaft (+{Math.round((FULL_HOUSE_BONUS - 1) * 100)} % Stärke), über die Saison steigert es das Ansehen.
        </p>
      </div>
      <div className="grid gap-1" role="radiogroup" aria-label="Preisstufe">
        {TICKET_LEVELS.map((t, i) => {
          const active = game.ticket === i
          const price = gatePrice(game, game.userTeamId, level, t.factor)
          const crowd = expectedHomeCrowd(game, i)
          const occupancy = crowd.capacity > 0 ? crowd.attendance / crowd.capacity : 0
          return (
            <button
              key={t.label}
              role="radio"
              aria-checked={active}
              onClick={() => setTicket(i)}
              className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl px-3 py-2 text-left ${active ? 'bg-club text-club-ink' : 'bg-panel2 hover:bg-line'}`}
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold">
                  {t.label} · {formatPrice(price)}
                </span>
                <span className={`block text-xs num ${active ? '' : 'text-mut'}`}>
                  ca. {num(crowd.attendance)} Zuschauer ({pct(occupancy)}){occupancy >= FULL_HOUSE ? ' · volles Haus' : ''}
                </span>
              </span>
              <span className="text-right text-sm font-semibold num">{formatMoney(crowd.attendance * price)}</span>
            </button>
          )
        })}
      </div>
      <p className="text-xs text-mut">Rechts: erwartete Einnahmen je Heimspiel.</p>
    </Card>
  )
}

function DealFacts({ deal, rounds }: { deal: SponsorDeal; rounds: number }) {
  return (
    <dl className="grid grid-cols-3 gap-2 text-xs">
      <div>
        <dt className="text-mut">je Spiel</dt>
        <dd className="font-semibold num">{formatMoney(deal.perMatch)}</dd>
      </div>
      <div>
        <dt className="text-mut">je Sieg</dt>
        <dd className="font-semibold num">{formatMoney(deal.winBonus)}</dd>
      </div>
      <div>
        <dt className="text-mut">Saisonziel</dt>
        <dd className="font-semibold num">{deal.goalBonus > 0 ? formatMoney(deal.goalBonus) : '–'}</dd>
      </div>
      <div className="col-span-3 text-mut num">Grundbetrag über die Saison: {formatMoney(deal.perMatch * rounds)}</div>
    </dl>
  )
}

function SponsorCard({ game }: { game: GameState }) {
  const pick = useGame((s) => s.pickSponsor)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const rounds = userLeague(game).matchdays.length
  const deal = game.sponsor
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Hauptsponsor</Title>
        <p className="mt-1 text-sm text-mut">
          {deal
            ? `Vertrag für die Saison ${game.season.label}.`
            : game.sponsorOffers.length > 0
              ? 'Wähle bis zum ersten Spieltag. Sonst unterschreibt der Vorstand den Festbetrag.'
              : 'Neue Angebote gibt es zur nächsten Saison.'}
        </p>
      </div>
      {deal && (
        <div className="grid gap-2 rounded-xl bg-panel2 p-3">
          <div className="flex justify-between gap-2">
            <span className="font-semibold">{deal.name}</span>
            <span className="shrink-0 text-sm text-mut">{SPONSOR_KINDS[deal.kind].label}</span>
          </div>
          <DealFacts deal={deal} rounds={rounds} />
        </div>
      )}
      {!deal &&
        game.sponsorOffers.map((o, i) => (
          <div key={o.name} className="grid gap-2 rounded-xl bg-panel2 p-3">
            <div className="flex justify-between gap-2">
              <span className="font-semibold">{o.name}</span>
              <span className="shrink-0 text-sm font-semibold text-club">{SPONSOR_KINDS[o.kind].label}</span>
            </div>
            <p className="text-xs text-mut">{SPONSOR_KINDS[o.kind].text}</p>
            <DealFacts deal={o} rounds={rounds} />
            <Button onClick={() => setFb(pick(i))}>Unterschreiben</Button>
          </div>
        ))}
      <Feedback fb={fb} />
    </Card>
  )
}

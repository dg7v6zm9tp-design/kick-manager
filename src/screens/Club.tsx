import { useState } from 'react'
import { FanCard } from '../components/FanCard'
import { SideSponsorCard } from '../components/SideSponsorCard'
import { Feedback } from '../components/TransferActions'
import { Button, Card, Title } from '../components/ui'
import { buildBlocker, buildOffers, capacityLimit, expectedHomeCrowd, homeCrowdStats, SPONSOR_KINDS } from '../engine/club'
import { CONSTRUCTION_LOSS, FULL_HOUSE, FULL_HOUSE_BONUS, gatePrice, TICKET_LEVELS } from '../engine/finance'
import { teamById, userLeague } from '../engine/query'
import { memberSalary, STAFF, STAFF_LEVELS, STAFF_ROLES, staffBlocker, staffLevel, staffPayroll, staffSalary } from '../engine/staff'
import { LegendStaff } from '../components/LegendStaff'
import { formatMoney, formatPrice } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, SponsorDeal, StaffRole } from '../types'
import { RivalsCard } from '../components/RivalsCard'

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
        <FanCard game={game} />
        {!game.gameOver && <RivalsCard game={game} />}
      </div>
      <div className="grid content-start gap-4">
        <SponsorCard game={game} />
        <SideSponsorCard game={game} />
        <StaffCard game={game} />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="ghost" onClick={() => go('finanzen')}>
            Zu den Finanzen
          </Button>
          <Button variant="ghost" onClick={() => go('museum')}>
            Vereinsmuseum
          </Button>
        </div>
      </div>
    </div>
  )
}

export function StadiumCard({ game }: { game: GameState }) {
  const build = useGame((s) => s.buildStadium)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const team = teamById(game, game.userTeamId)
  const stats = homeCrowdStats(game)
  const b = game.stadiumBuild
  const offers = buildOffers(game)
  const crowd = expectedHomeCrowd(game)
  const demandShare = crowd.capacity > 0 ? crowd.demand / crowd.capacity : 0
  const level = userLeague(game).level
  const limit = capacityLimit(level)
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
          <p className="mt-2 text-xs text-mut">
            {b.newStadium ? 'Bis zum Umzug bleibt das alte Stadion ganz nutzbar.' : `Während der Bauarbeiten sind ${pct(CONSTRUCTION_LOSS)} der Plätze gesperrt.`} Die Sommerpause zählt mit.
          </p>
        </div>
      ) : (
        <div className="grid gap-2">
          <div className="flex justify-between gap-2 text-sm">
            <span className="font-semibold">Ausbauen</span>
            <span className="text-xs text-mut num">Grenze in dieser Klasse: {num(limit)} Plätze</span>
          </div>
          <p className="text-xs text-mut">
            {demandShare >= 1
              ? `Beim jetzigen Preis wollen voraussichtlich ${num(crowd.demand)} Zuschauer je Heimspiel kommen – mehr, als Plätze da sind.`
              : `Beim jetzigen Preis kommen voraussichtlich ${num(crowd.demand)} Zuschauer je Heimspiel (${pct(demandShare)} der Plätze).`}
            {demandShare < 0.75 ? ' Ein Ausbau lohnt sich erst, wenn das Stadion voll wird.' : ''}
            {level > 1 ? ' Nach einem Aufstieg steigen Nachfrage und Ausbaugrenze.' : ''}
          </p>
          {offers.length === 0 && (
            <p className="text-sm text-mut">
              {level === 1 ? 'Größer geht es nicht.' : 'Das Stadion hat die Ausbaugrenze dieser Spielklasse erreicht. Nach einem Aufstieg geht es weiter.'}
            </p>
          )}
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
                  {o.newStadium && <div className="text-xs text-mut">Günstiger je Platz, das alte Stadion bleibt bis zum Umzug offen.</div>}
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

export function TicketCard({ game }: { game: GameState }) {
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

export function SponsorCard({ game }: { game: GameState }) {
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

/** Trainerstab: je Rolle Stufe 0–3 mit Gehalt und Wirkung */
export function StaffCard({ game }: { game: GameState }) {
  const total = staffPayroll(game)
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Trainerstab</Title>
        <p className="mt-1 text-sm text-mut">
          Mitarbeiter kosten ein Jahresgehalt (Anteil an der Wirtschaftskraft, zählt zu den laufenden Kosten des Kaderetats), abgebucht an jedem Ligaspieltag. Bei einem Jobwechsel bleiben sie beim Verein.
        </p>
        <p className="mt-1 text-sm num">
          Gehälter gesamt: <b>{formatMoney(total)}</b> pro Saison
        </p>
      </div>
      {STAFF_ROLES.map((r) => (
        <StaffRow key={r} game={game} role={r} />
      ))}
      <LegendStaff game={game} />
    </Card>
  )
}

function StaffRow({ game, role }: { game: GameState; role: StaffRole }) {
  const hire = useGame((s) => s.hireStaff)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const def = STAFF[role]
  const level = staffLevel(game, role)
  const member = game.staff[role]
  return (
    <div className="grid gap-2 rounded-xl bg-panel2 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-semibold">{def.label}</span>
        <span className="text-sm text-mut">{member ? `${member.name} · ${STAFF_LEVELS[level]}` : 'nicht besetzt'}</span>
      </div>
      {member?.legendId && (
        <div className="text-xs font-semibold text-win">
          <span aria-hidden>★ </span>Vereinslegende · {formatMoney(memberSalary(game, role))} pro Saison
        </div>
      )}
      <p className="text-xs text-mut">{level > 0 ? def.effects[level - 1] : def.text}</p>
      <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label={def.label}>
        {STAFF_LEVELS.map((label, i) => {
          const active = i === level
          const blocker = active ? null : staffBlocker(game, role, i)
          return (
            <button
              key={label}
              role="radio"
              aria-checked={active}
              disabled={!!blocker}
              title={blocker ?? (i > 0 ? def.effects[i - 1] : undefined)}
              onClick={() => !active && setFb(hire(role, i))}
              className={`grid min-h-11 content-center rounded-lg px-1 text-center text-xs font-semibold disabled:opacity-40 ${active ? 'bg-club text-club-ink' : 'bg-panel hover:bg-line'}`}
            >
              <span>{label}</span>
              <span className={`text-[11px] font-normal num ${active ? '' : 'text-mut'}`}>{i === 0 ? '–' : formatMoney(staffSalary(game, i, role))}</span>
            </button>
          )
        })}
      </div>
      <Feedback fb={fb} />
    </div>
  )
}

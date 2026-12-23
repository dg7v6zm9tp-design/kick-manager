import { useState, type ReactNode } from 'react'
import { FanCard } from '../components/FanCard'
import { GroundsMap, type BuildingId, type GroundsInfo } from '../components/GroundsMap'
import { Sheet } from '../components/PlayerBits'
import { Feedback } from '../components/TransferActions'
import { Button, Card, Title } from '../components/ui'
import { ACADEMY_LEVELS, academyLevel, activeDepts } from '../engine/academy'
import { DeptCard, RepCard } from '../components/AcademyDepts'
import {
  facilityBlocker,
  facilityBuildCost,
  facilityLevel,
  facilityStages,
  facilityUpkeep,
  FAN_SHOP,
  MAX_FACILITY,
  shopMoodFactor,
  shopSalesPerGame,
  TRAINING_GROUND,
} from '../engine/facilities'
import { museumFacts } from '../engine/museum'
import { teamById } from '../engine/query'
import { STAFF_ROLES, staffLevel } from '../engine/staff'
import { TRAINING } from '../engine/training'
import { formatMoney } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { FacilityKind, GameState } from '../types'
import { AcademyCard } from './Youth'
import { SponsorCard, StadiumCard, StaffCard, TicketCard } from './Club'
import { SideSponsorCard } from '../components/SideSponsorCard'
import { activeSideDeals } from '../engine/finance'

const num = (x: number) => Math.round(x).toLocaleString('de-DE')

const TITLES: Record<BuildingId, string> = {
  stadion: 'Stadion',
  training: 'Trainingsgelände',
  akademie: 'Jugendakademie',
  shop: 'Fanshop',
  geschaeft: 'Geschäftsstelle',
  museum: 'Vereinsmuseum',
}

/** Vereinsgelände: Gebäude antippen, ansehen und ausbauen */
export function Grounds() {
  const game = useGame((s) => s.game)!
  const [open, setOpen] = useState<BuildingId | null>(null)
  const info = groundsInfo(game)
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card className="grid content-start gap-3 p-3">
        <div className="px-1">
          <Title>Vereinsgelände</Title>
          <p className="text-sm text-mut">Tippe auf ein Gebäude, um es anzusehen und auszubauen.</p>
        </div>
        <GroundsMap info={info} onSelect={setOpen} />
      </Card>
      <ul className="grid content-start gap-2" aria-label="Gebäude">
        {(Object.keys(TITLES) as BuildingId[]).map((id) => (
          <li key={id}>
            <button onClick={() => setOpen(id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-panel p-3 text-left hover:bg-panel2">
              <span className="min-w-0">
                <span className="block font-semibold">{TITLES[id]}</span>
                <span className="block text-sm text-mut">{info.labels[id]}</span>
              </span>
              <span className="text-sm text-mut" aria-hidden>
                →
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <Sheet
          title={
            <div>
              <h3 className="font-display text-3xl font-bold leading-tight">{TITLES[open]}</h3>
              <p className="text-sm text-mut">{info.labels[open]}</p>
            </div>
          }
          onClose={() => setOpen(null)}
        >
          <BuildingDetail game={game} id={open} />
        </Sheet>
      )}
    </div>
  )
}

export function groundsInfo(game: GameState): GroundsInfo {
  const team = teamById(game, game.userTeamId)
  const training = facilityLevel(game, 'training')
  const shop = facilityLevel(game, 'shop')
  const academy = academyLevel(game)
  const staff = STAFF_ROLES.filter((r) => staffLevel(game, r) > 0).length
  const facts = museumFacts(game, team.id)
  const build = game.stadiumBuild?.teamId === team.id ? game.stadiumBuild : null
  return {
    colors: team.colors,
    capacity: team.stadium.capacity,
    building: build !== null,
    training,
    academy,
    depts: activeDepts(game),
    shop,
    staff,
    titles: facts.titles,
    labels: {
      stadion: `${num(team.stadium.capacity)} Plätze${build ? ` · Ausbau noch ${build.left} Spieltage` : ''}`,
      training: TRAINING_GROUND[training].name,
      akademie: `${ACADEMY_LEVELS[academy].name}${activeDepts(game).length > 0 ? ` · ${activeDepts(game).length} Abteilungen` : ''}`,
      shop: FAN_SHOP[shop].name,
      geschaeft: `${staff} von ${STAFF_ROLES.length} Stellen besetzt${game.sponsor ? ` · ${game.sponsor.name}` : ''} · ${activeSideDeals(game).length} von 6 Werbeflächen`,
      museum: facts.titles > 0 ? `${facts.titles} Titel · ${facts.seasons} Saisons` : `${facts.seasons} ${facts.seasons === 1 ? 'Saison' : 'Saisons'}`,
    },
    short: {
      stadion: `${num(team.stadium.capacity)} Plätze${build ? ' · Baustelle' : ''}`,
      training: '',
      akademie: '',
      shop: '',
      geschaeft: `Stab ${staff}/${STAFF_ROLES.length}`,
      museum: facts.titles > 0 ? `${facts.titles} Titel` : `${facts.seasons} ${facts.seasons === 1 ? 'Saison' : 'Saisons'}`,
    },
  }
}

function BuildingDetail({ game, id }: { game: GameState; id: BuildingId }) {
  const go = useGame((s) => s.go)
  if (game.gameOver && id !== 'museum') return <p className="text-mut">Ohne Verein gibt es nichts auszubauen.</p>
  switch (id) {
    case 'stadion':
      return (
        <Stack>
          <StadiumCard game={game} />
          <TicketCard game={game} />
        </Stack>
      )
    case 'training':
      return (
        <Stack>
          <FacilityCard game={game} kind="training" />
          <Card className="grid gap-2">
            <p className="text-sm">
              Trainingsschwerpunkt: <b>{TRAINING[game.training].label}</b>
            </p>
            <Button variant="ghost" onClick={() => go('taktik')}>
              Schwerpunkt ändern
            </Button>
          </Card>
        </Stack>
      )
    case 'akademie':
      return (
        <Stack>
          <AcademyCard game={game} />
          <RepCard game={game} />
          <DeptCard game={game} />
          <Button variant="ghost" onClick={() => go('jugend')}>
            Zur Jugend
          </Button>
        </Stack>
      )
    case 'shop':
      return (
        <Stack>
          <FacilityCard game={game} kind="shop" />
          <FanCard game={game} />
        </Stack>
      )
    case 'geschaeft':
      return (
        <Stack>
          <SponsorCard game={game} />
          <SideSponsorCard game={game} />
          <StaffCard game={game} />
          <Button variant="ghost" onClick={() => go('finanzen')}>
            Zu den Finanzen
          </Button>
        </Stack>
      )
    case 'museum':
      return <MuseumTeaser game={game} />
  }
}

function Stack({ children }: { children: ReactNode }) {
  return <div className="grid gap-3">{children}</div>
}

/** Effekt einer Stufe in einer Zeile */
function stageEffect(kind: FacilityKind, i: number, budget: number): string {
  if (kind === 'training') {
    const s = TRAINING_GROUND[i]
    if (i === 0) return 'Grundwert'
    return `Training +${Math.round((s.training - 1) * 100)} % · Verletzungen −${Math.round((1 - s.injury) * 100)} % · Talente bis 21 wachsen schneller`
  }
  return `Umsatz ca. ${formatMoney(budget * FAN_SHOP[i].sales)}/Saison`
}

export function FacilityCard({ game, kind }: { game: GameState; kind: FacilityKind }) {
  const change = useGame((s) => s.changeFacility)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const team = teamById(game, game.userTeamId)
  const level = facilityLevel(game, kind)
  const stages = facilityStages(kind)
  const next = stages[level + 1]
  const cost = next ? facilityBuildCost(team, kind, level + 1) : 0
  const blocker = facilityBlocker(game, kind)
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Ausbaustufen</Title>
        <p className="mt-1 text-sm text-mut">
          {kind === 'training'
            ? 'Bessere Plätze verstärken das Training, senken das Verletzungsrisiko und lassen junge Spieler schneller wachsen.'
            : 'Fanartikel bringen nach jedem Heimspiel der Liga Geld. Gute Fanstimmung steigert den Umsatz, ein Protest drückt ihn.'}{' '}
          Der Unterhalt wird zum Saisonstart fällig.
        </p>
      </div>
      {kind === 'shop' && (
        <p className="rounded-xl bg-panel2 px-3 py-2 text-sm num">
          Jetzt je Heimspiel: <b>{formatMoney(shopSalesPerGame(game))}</b>
          <span className="text-mut"> · Fanstimmung ×{shopMoodFactor(game).toLocaleString('de-DE', { maximumFractionDigits: 2 })}</span>
        </p>
      )}
      <ol className="grid gap-1" aria-label="Ausbaustufen">
        {stages.map((s, i) => (
          <li
            key={s.name}
            aria-current={i === level ? 'step' : undefined}
            className={`rounded-xl px-3 py-2 text-sm ${i === level ? 'bg-club text-club-ink' : i < level ? 'bg-panel2' : 'bg-panel2 text-mut'}`}
          >
            <span className="block font-semibold">{s.name}</span>
            <span className="block text-xs num opacity-80">
              {stageEffect(kind, i, team.economy)} · {s.upkeep > 0 ? `Unterhalt ${formatMoney(facilityUpkeep(team, kind, i))}/Saison` : 'kein Unterhalt'}
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {next && (
          <Button disabled={blocker !== null} onClick={() => setFb(change(kind, 1))}>
            Ausbau: {next.name} · {formatMoney(cost)}
          </Button>
        )}
        {level > 0 && (
          <Button variant="ghost" onClick={() => setFb(change(kind, -1))}>
            Zurückbauen
          </Button>
        )}
      </div>
      {blocker && level < MAX_FACILITY && <p className="text-xs text-mut">{blocker}</p>}
      {level === MAX_FACILITY && <p className="text-xs text-mut">Voll ausgebaut.</p>}
      <Feedback fb={fb} />
    </Card>
  )
}

function MuseumTeaser({ game }: { game: GameState }) {
  const go = useGame((s) => s.go)
  const facts = museumFacts(game, game.userTeamId)
  return (
    <Stack>
      <Card className="grid grid-cols-3 gap-3 text-center">
        <Fact label="Saisons" value={facts.seasons} />
        <Fact label="Titel" value={facts.titles} />
        <Fact label="Aufstiege" value={facts.promotions} />
      </Card>
      <Button onClick={() => go('museum')}>Museum betreten</Button>
    </Stack>
  )
}

function Fact({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="font-display text-3xl font-bold num">{value}</div>
      <div className="text-xs text-mut">{label}</div>
    </div>
  )
}


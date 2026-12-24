import { useState } from 'react'
import {
  BONUS_SHARE,
  boardOffer,
  clubMarketSalary,
  contractEndLabel,
  contractOf,
  DEFAULT_SEVERANCE,
  demandIndex,
  leverage,
  MAX_TALKS,
  MAX_YEARS,
  MIN_YEARS,
  negotiationBlocker,
  roundPay,
  talksLeft,
} from '../engine/coachcontract'
import { wealthOf } from '../engine/privatelife'
import { formatMoney } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { CoachTerms, GameState } from '../types'
import { Feedback } from './TransferActions'
import { Button, Card, Segmented, Title } from './ui'

type BonusLevel = 'wenig' | 'normal' | 'viel'
const BONUS_FACTOR: Record<BonusLevel, number> = { wenig: 0.5, normal: 1, viel: 1.6 }
const BONUS_LEVELS: BonusLevel[] = ['wenig', 'normal', 'viel']
type Sev = 'keine' | 'halbe' | 'volle'
const SEV_VALUE: Record<Sev, number> = { keine: 0, halbe: 0.5, volle: 1 }
const SEVS: Sev[] = ['keine', 'halbe', 'volle']
const YEARS = Array.from({ length: MAX_YEARS - MIN_YEARS + 1 }, (_, i) => String(MIN_YEARS + i))

const percent = (x: number) => `${Math.round(x * 100)} %`

function power(l: number): string {
  if (l >= 0.3) return 'groß'
  if (l >= 0.15) return 'ordentlich'
  if (l >= 0.06) return 'gering'
  return 'kaum vorhanden'
}

/** Trainervertrag: Bedingungen, Prämien und Nachverhandeln */
export function CoachContractCard({ game }: { game: GameState }) {
  const go = useGame((s) => s.go)
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState<TransferFeedback | null>(null)
  const wealth = wealthOf(game)
  if (game.gameOver) {
    return (
      <Card className="grid content-start gap-3">
        <Title>Dein Vertrag</Title>
        <p className="text-sm text-mut">Ohne Verein kein Vertrag. Mit einem neuen Job kommt ein neuer Vertrag.</p>
        <Button variant="ghost" onClick={() => go('privat')}>
          Privatleben · Vermögen {formatMoney(wealth.total)}
        </Button>
      </Card>
    )
  }
  const c = contractOf(game)
  const market = clubMarketSalary(game)
  const lev = leverage(game)
  const rows: [string, string][] = [
    ['Gehalt je Saison', formatMoney(c.salary)],
    ['Vertrag bis', contractEndLabel(game)],
    ['Prämie Aufstieg', formatMoney(c.bonuses.promotion)],
    ['Prämie Titel', formatMoney(c.bonuses.title)],
    ['Prämie Saisonziel', formatMoney(c.bonuses.objective)],
    ['Abfindung', c.severance > 0 ? `${percent(c.severance)} der Restlaufzeit` : 'keine'],
  ]
  return (
    <Card className="grid content-start gap-3">
      <Title>Dein Vertrag</Title>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-mut">{k}</dt>
            <dd className="text-right font-semibold num">{v}</dd>
          </div>
        ))}
      </dl>
      <ul className="grid gap-1 rounded-xl bg-panel2 p-3 text-sm">
        <li>
          Marktüblich in dieser Klasse bei deinem Ruf: <b className="num">{formatMoney(market)}</b>
        </li>
        <li>
          Verhandlungsmacht: <b>{power(lev)}</b> – der Vorstand geht etwa bis {percent(1 + lev)} des Standardangebots mit.
        </li>
        <li className="text-xs text-mut">Hängt ab von Vorstandsvertrauen ({game.boardConfidence} %), Ruf und Erfolgen der letzten Saison.</li>
      </ul>
      {open ? (
        <Negotiation
          game={game}
          onClose={(fb) => {
            setOpen(false)
            setDone(fb)
          }}
        />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <Feedback fb={done} />
          </div>
          <Button
            variant="ghost"
            onClick={() => {
              setDone(null)
              setOpen(true)
            }}
            disabled={!!negotiationBlocker(game)}
            title={negotiationBlocker(game) ?? undefined}
          >
            Nachverhandeln
          </Button>
          <Button variant="ghost" onClick={() => go('privat')}>
            Privatleben
          </Button>
          <p className="col-span-2 text-xs text-mut">
            {negotiationBlocker(game) ?? `Noch ${talksLeft(game)} von ${MAX_TALKS} Gesprächen in dieser Saison. Läuft der Vertrag aus, verlängert der Vorstand zu seinen Bedingungen.`}
          </p>
        </div>
      )}
    </Card>
  )
}

function Negotiation({ game, onClose }: { game: GameState; onClose: (fb: TransferFeedback | null) => void }) {
  const negotiate = useGame((s) => s.negotiateCoach)
  const offer = boardOffer(game)
  const c = contractOf(game)
  const market = clubMarketSalary(game)
  const [share, setShare] = useState(Math.round((Math.max(c.salary, offer.salary) / Math.max(1, market)) * 20) * 5)
  const [years, setYears] = useState(String(offer.years))
  const [bonus, setBonus] = useState<BonusLevel>('normal')
  const [sev, setSev] = useState<Sev>(c.severance >= 1 ? 'volle' : c.severance <= 0 ? 'keine' : 'halbe')
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const terms = (salary = roundPay((market * share) / 100)): CoachTerms => ({
    salary,
    years: Number(years),
    bonuses: {
      promotion: roundPay(market * BONUS_SHARE.promotion * BONUS_FACTOR[bonus]),
      title: roundPay(market * BONUS_SHARE.title * BONUS_FACTOR[bonus]),
      objective: roundPay(market * BONUS_SHARE.objective * BONUS_FACTOR[bonus]),
    },
    severance: SEV_VALUE[sev],
  })
  const t = terms()
  const demand = demandIndex(game, t)
  const limit = 1 + leverage(game)
  const send = (x: CoachTerms) => {
    const r = negotiate(x)
    setFb(r)
    if (r.outcome === 'angenommen') onClose(r)
  }
  return (
    <div className="grid gap-3 rounded-xl bg-panel2 p-3">
      <div>
        <label htmlFor="trainergehalt" className="flex justify-between text-sm">
          <span>Gehalt je Saison</span>
          <b className="num">
            {formatMoney(t.salary)} <span className="text-xs font-normal text-mut">({share} % vom Markt)</span>
          </b>
        </label>
        <input id="trainergehalt" type="range" min={70} max={160} step={5} value={share} onChange={(e) => setShare(Number(e.target.value))} className="mt-1 w-full accent-club" />
      </div>
      <Segmented label="Laufzeit (Saisons)" value={years} options={YEARS} onChange={setYears} />
      <Segmented label="Prämien" value={bonus} options={BONUS_LEVELS} onChange={setBonus} />
      <Segmented label={`Abfindung (Standard: ${percent(DEFAULT_SEVERANCE)})`} value={sev} options={SEVS} onChange={setSev} />
      <div>
        <div className="flex justify-between text-sm">
          <span>Deine Forderung</span>
          <b className="num">{percent(demand)} des Standardangebots</b>
        </div>
        <div className="mt-1 h-2 rounded-full bg-line" role="meter" aria-valuenow={Math.round(demand * 100)} aria-valuemin={0} aria-valuemax={200} aria-label="Forderung im Vergleich zum Standardangebot">
          <div className={`h-full rounded-full ${demand <= limit ? 'bg-win' : 'bg-loss'}`} style={{ width: `${Math.min(100, (demand / 2) * 100)}%` }} />
        </div>
        <p className="mt-1 text-xs">
          {demand <= limit ? '✓ Das dürfte der Vorstand mitmachen.' : '! Das ist mehr, als der Vorstand mitgehen dürfte.'}
          <span className="text-mut"> Lange Laufzeiten mit hoher Abfindung und üppige Prämien zählen mit.</span>
        </p>
      </div>
      <Feedback fb={fb} />
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => send(t)}>Vorschlagen</Button>
        <Button variant="ghost" onClick={() => onClose(null)}>
          Abbrechen
        </Button>
        {fb?.outcome === 'gegenangebot' && fb.counter && (
          <Button variant="ghost" className="col-span-2" onClick={() => send(terms(fb.counter))}>
            Gegenangebot annehmen ({formatMoney(fb.counter)})
          </Button>
        )}
      </div>
    </div>
  )
}

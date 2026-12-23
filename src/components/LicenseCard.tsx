import { CONDITION_PENALTY, INSOLVENCY_PENALTY, LICENSE_LABEL, LICENSE_MAX_LEVEL, licenseSummary, NLZ_ACADEMY } from '../engine/license'
import { ACADEMY_LEVELS } from '../engine/academy'
import { userLeague } from '../engine/query'
import { formatMoney } from '../engine/value'
import type { GameState, LicenseStatus } from '../types'
import { Card, Title } from './ui'

const STATUS_STYLE: Record<LicenseStatus, { icon: string; cls: string }> = {
  erteilt: { icon: '✓', cls: 'bg-win/15 text-win' },
  auflagen: { icon: '!', cls: 'bg-draw/15 text-draw' },
  verweigert: { icon: '✕', cls: 'bg-loss/15 text-loss' },
}

/** Status mit Symbol und Text (nie nur Farbe) */
export function LicenseBadge({ status, label }: { status: LicenseStatus; label?: string }) {
  const s = STATUS_STYLE[status]
  return (
    <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ${s.cls}`}>
      <span aria-hidden>{s.icon}</span>
      {label ?? LICENSE_LABEL[status]}
    </span>
  )
}

/** Lizenz: gültige Lizenz, Auflagen und Prognose für die nächste Prüfung */
export function LicenseCard({ game }: { game: GameState }) {
  const { relevant, current, outlook, academy } = licenseSummary(game)
  if (!relevant && !current && outlook.debt === 0) return null
  const nlzName = ACADEMY_LEVELS[NLZ_ACADEMY].name
  const pro = userLeague(game).level <= LICENSE_MAX_LEVEL
  return (
    <Card className="grid gap-3">
      <Title>Lizenz</Title>
      {current && (
        <div className="grid gap-1 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span>Saison {game.season.label}:</span>
            <LicenseBadge status={current.status} />
          </div>
          {current.status === 'auflagen' && (
            <p className="text-mut">
              {current.checked
                ? current.met
                  ? 'Die Auflage ist erfüllt.'
                  : `Die Auflage wurde verfehlt: ${CONDITION_PENALTY} Punkte Abzug.`
                : `Auflage: Bis zur Winterpause ${[
                    current.reserve > 0 ? `mindestens ${formatMoney(current.reserve)} Liquidität` : '',
                    current.academy !== undefined ? `ein ${nlzName}` : '',
                  ]
                    .filter(Boolean)
                    .join(' und ')}, sonst ${CONDITION_PENALTY} Punkte Abzug je verfehlter Auflage.`}
            </p>
          )}
        </div>
      )}
      {relevant && (
        <div className="grid gap-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span>Prüfung zum Saisonende:</span>
            <LicenseBadge status={outlook.status} label={`Prognose: ${LICENSE_LABEL[outlook.status].replace('Lizenz ', '')}`} />
          </div>
          <dl className="grid grid-cols-3 gap-2">
            <div>
              <dt className="text-xs text-mut">Liquidität</dt>
              <dd className="font-semibold num">{formatMoney(outlook.liquidity)}</dd>
            </div>
            <div>
              <dt className="text-xs text-mut">Reserve</dt>
              <dd className="font-semibold num">{formatMoney(outlook.reserve)}</dd>
            </div>
            <div>
              <dt className="text-xs text-mut">Verbindlichkeiten</dt>
              <dd className="font-semibold num">{formatMoney(outlook.debt)}</dd>
            </div>
          </dl>
          {academy && (
            <p>
              {nlzName} (Pflicht in der 1. und 2. Liga):{' '}
              {academy.level >= academy.required ? (
                <b className="text-win">✓ vorhanden</b>
              ) : (
                <b className="text-draw">! fehlt – {ACADEMY_LEVELS[academy.level].name}</b>
              )}
            </p>
          )}
          <p className="text-xs text-mut">
            Ab der 3. Liga prüft der Verband die Liquidität (Kontostand minus Verbindlichkeiten): mindestens 15 % der Gehälter als
            Reserve, keine Schulden, Gehälter im Gehaltsrahmen des Kaderetats. Sonst gibt es Auflagen; bei hohen Schulden wird die Lizenz
            verweigert und der Verein muss eine Klasse tiefer antreten.
          </p>
        </div>
      )}
      {outlook.debt > 0 && (
        <p className="text-sm">
          <b>Verbindlichkeiten {formatMoney(outlook.debt)}</b>
          <span className="text-mut">
            {' '}
            – unbezahlte Rechnungen, die mit den nächsten Einnahmen getilgt werden.
            {pro ? ` Steigen sie über 20 % der Gehälter, droht die Insolvenz (${INSOLVENCY_PENALTY} Punkte Abzug).` : ''}
          </span>
        </p>
      )}
    </Card>
  )
}

/** Kurzer Hinweis in der Übersicht, wenn die Lizenz in Gefahr ist */
export function LicenseAlert({ game, onOpen }: { game: GameState; onOpen: () => void }) {
  if (game.gameOver) return null
  const { relevant, current, outlook } = licenseSummary(game)
  const pendingCondition = current?.status === 'auflagen' && !current.checked
  const danger = relevant && outlook.status === 'verweigert'
  const pro = userLeague(game).level <= LICENSE_MAX_LEVEL
  const debt = pro && outlook.debt > 0
  if (!pendingCondition && !danger && !debt) return null
  const lines: string[] = []
  if (pendingCondition) lines.push(`Lizenzauflage: Bis zur Winterpause mindestens ${formatMoney(current!.reserve)} Liquidität – aktuell ${formatMoney(outlook.liquidity)}.`)
  if (debt) lines.push(`Verbindlichkeiten ${formatMoney(outlook.debt)} – steigen sie weiter, droht die Insolvenz.`)
  if (danger) lines.push('Mit diesen Zahlen würde die Lizenz für die nächste Saison verweigert.')
  return (
    <Card className="grid gap-2 text-sm">
      <div className="flex items-center gap-2">
        <LicenseBadge status={danger ? 'verweigert' : 'auflagen'} label="Lizenz" />
      </div>
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
      <button onClick={onOpen} className="min-h-11 justify-self-start rounded-xl bg-panel2 px-4 font-semibold hover:bg-line">
        Zu den Finanzen
      </button>
    </Card>
  )
}

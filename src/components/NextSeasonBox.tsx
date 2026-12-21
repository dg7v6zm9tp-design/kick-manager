import { formatMoney } from '../engine/value'
import { describeRaises, type NextSeasonView } from '../engine/wages'

const moveText = { auf: 'nach dem Aufstieg', ab: 'nach dem Abstieg' } as const

/**
 * Gehälter und voraussichtliches Budget der neuen Saison (nach dem letzten
 * Spieltag): Dagegen werden Verlängerungen jetzt geprüft.
 */
export function NextSeasonBox({ next }: { next: NextSeasonView }) {
  const free = next.budget - next.payroll
  const why = next.move === 'ab' ? 'nach dem Abstieg gekürzt' : describeRaises(next.parts, formatMoney)
  return (
    <div className="grid gap-1 rounded-xl bg-panel2 p-3 text-sm">
      <div className="font-semibold">Neue Saison{next.move ? ` (${moveText[next.move]})` : ''}</div>
      <div className="flex justify-between gap-3">
        <span>Gehälter, die weiterlaufen</span>
        <span className="shrink-0 whitespace-nowrap font-semibold num">{formatMoney(next.payroll)}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span>Budget voraussichtlich</span>
        <span className="shrink-0 whitespace-nowrap font-semibold num">{formatMoney(next.budget)}</span>
      </div>
      {why && <p className="text-xs text-mut">{why}</p>}
      <div className="flex justify-between gap-3">
        <span>{free >= 0 ? 'Frei für Verlängerungen' : 'Über dem Budget'}</span>
        <span className={`shrink-0 whitespace-nowrap font-semibold num ${free >= 0 ? 'text-win' : 'text-loss'}`}>
          {free >= 0 ? '✓' : '⚠'} {formatMoney(Math.abs(free))}
        </span>
      </div>
      <p className="text-xs text-mut">
        Verlängerungen werden jetzt gegen die neue Saison geprüft: Wer ausläuft oder nur ausgeliehen ist, zählt nicht mehr, verliehene Spieler kommen zurück. Die
        Platzierungsprämie fließt erst zum Saisonstart in den Überschuss – das Budget kann noch etwas höher ausfallen.
      </p>
    </div>
  )
}

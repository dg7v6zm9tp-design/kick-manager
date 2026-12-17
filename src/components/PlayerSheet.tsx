import { useState, type ReactNode } from 'react'
import { POSITION_LABEL } from '../data/formations'
import { potentialText, potentialView, scoutBlocker, scoutFee } from '../engine/scouting'
import { playerName } from '../engine/season'
import { formatMoney } from '../engine/value'
import { isYouthPlayer } from '../engine/youth'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, Player } from '../types'
import { FormMeter, PosBadge, Sheet, StatusTag, StrengthBar } from './PlayerBits'
import { Feedback } from './TransferActions'
import { Button } from './ui'

/** Detailansicht eines Spielers; actions erscheinen unten */
export function PlayerSheet({ player, onClose, actions }: { player: Player; onClose: () => void; actions?: ReactNode }) {
  const p = player
  const game = useGame((s) => s.game)!
  const pot = potentialView(game, p)
  const youth = isYouthPlayer(game, p)
  return (
    <Sheet
      onClose={onClose}
      title={
        <>
          <div className="flex items-center gap-2">
            <PosBadge pos={p.position} />
            <span className="text-sm text-mut">{POSITION_LABEL[p.position]}</span>
            <StatusTag p={p} />
          </div>
          <h3 className="mt-1 font-display text-3xl font-bold leading-tight">
            {p.shirt > 0 && <span className="text-mut">{p.shirt} </span>}
            {playerName(p)}
          </h3>
        </>
      }
    >
      <div className="grid gap-4">
        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span>
              Stärke <b className="font-display text-xl num">{p.strength}</b>
            </span>
            <span className="text-mut num">
              Potenzial {pot.exact ? <b className="text-ink">{pot.value}</b> : `ca. ${potentialText(pot)}`}
            </span>
          </div>
          <StrengthBar strength={p.strength} potential={pot.value} range={[pot.lo, pot.hi]} />
          {!pot.exact && <ScoutBox game={game} player={p} pendingAt={pot.pendingAt} />}
        </div>
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <Item label="Alter">{p.age} Jahre</Item>
          <Item label="Form">
            <span className="inline-flex items-center gap-2">
              <FormMeter form={p.form} /> {p.form}
            </span>
          </Item>
          <Item label="Marktwert">{formatMoney(p.marketValue)}</Item>
          <Item label="Gehalt">{youth ? '–' : `${formatMoney(p.salary)}/Saison`}</Item>
          <Item label="Vertrag">
            {youth
              ? 'U19'
              : p.teamId === null
                ? 'vereinslos'
                : p.contractYears === 0
                  ? 'endet zum Saisonende'
                  : `noch ${p.contractYears} ${p.contractYears === 1 ? 'Saison' : 'Saisons'}`}
          </Item>
          <Item label="Gelbe Karten">{p.yellowCount} / 5</Item>
        </dl>
        <div className="grid grid-cols-5 gap-2 rounded-2xl bg-panel2 p-3 text-center text-sm">
          <Item label="Spiele">{p.stats.apps}</Item>
          <Item label="Tore">{p.stats.goals}</Item>
          <Item label="Vorlagen">{p.stats.assists}</Item>
          <Item label="Gelb">{p.stats.yellow}</Item>
          <Item label="Rot">{p.stats.red}</Item>
        </div>
        {actions}
      </div>
    </Sheet>
  )
}

/** Scout schicken bzw. Stand des Auftrags */
function ScoutBox({ game, player, pendingAt }: { game: GameState; player: Player; pendingAt?: number }) {
  const scout = useGame((s) => s.scout)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  if (pendingAt !== undefined) {
    const left = Math.max(0, pendingAt - game.season.played)
    return (
      <p className="mt-2 text-sm text-mut">
        Ein Scout beobachtet den Spieler – Bericht {left === 0 || game.seasonEnded ? 'zur neuen Saison' : `in ${left} ${left === 1 ? 'Spieltag' : 'Spieltagen'}`}.
      </p>
    )
  }
  const blocker = scoutBlocker(game, player)
  return (
    <div className="mt-2 grid gap-2">
      <p className="text-xs text-mut">Das Potenzial fremder Spieler ist nur geschätzt. Ein Scout-Bericht verrät den genauen Wert.</p>
      <Button variant="ghost" disabled={!!blocker} onClick={() => setFb(scout(player.id))}>
        Scout schicken · {formatMoney(scoutFee(game))}
      </Button>
      {blocker && !fb && <p className="text-xs text-mut">{blocker}</p>}
      <Feedback fb={fb} />
    </div>
  )
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-mut">{label}</dt>
      <dd className="font-semibold num">{children}</dd>
    </div>
  )
}

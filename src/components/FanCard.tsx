import { useState } from 'react'
import {
  clubRecord,
  FAN_DAY_GAIN,
  FAVORITE_SALE,
  fanBoardDelta,
  fanCrowdFactor,
  fanDayBlocker,
  fanDayCost,
  fanFavorite,
  fanLevel,
  fansOf,
  PROTEST_END,
  PROTEST_START,
  type FanLevel,
} from '../engine/fans'
import { playerName } from '../engine/query'
import { formatMoney } from '../engine/value'
import { useGame, type TransferFeedback } from '../store/game'
import type { GameState, Player } from '../types'
import { PlayerAvatar } from './Face'
import { FavoriteMark } from './PlayerBits'
import { PlayerSheet } from './PlayerSheet'
import { Feedback } from './TransferActions'
import { Button, Card, Title } from './ui'

const BAR: Record<FanLevel['tone'], string> = { win: 'bg-win', mut: 'bg-mut', draw: 'bg-draw', loss: 'bg-loss' }

/** Zahl mit Vorzeichen und deutschem Komma, z. B. "+0,3" oder "−15" */
export function signed(x: number, digits = 1): string {
  const text = Math.abs(x).toLocaleString('de-DE', { maximumFractionDigits: digits })
  return x > 0 ? `+${text}` : x < 0 ? `−${text}` : '±0'
}

/** Stimmung als Balken mit Stufe; die Marke zeigt die Protestgrenze */
export function FanMeter({ game }: { game: GameState }) {
  const f = fansOf(game)
  const level = fanLevel(f.mood)
  const mood = Math.round(f.mood)
  return (
    <div>
      <div className="flex justify-between gap-2 text-sm">
        <span>Fanstimmung</span>
        <span className="font-semibold num">
          {f.protest ? 'Protest' : level.label} · {mood}
        </span>
      </div>
      <div className="relative mt-1 h-2 rounded-full bg-line" role="meter" aria-label="Fanstimmung" aria-valuenow={mood} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${mood} von 100, ${level.label}`}>
        <div className={`h-full rounded-full ${BAR[level.tone]}`} style={{ width: `${f.mood}%` }} />
        <span className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-mut" style={{ left: `${PROTEST_START}%` }} title={`Unter ${PROTEST_START} protestieren die Fans`} />
      </div>
    </div>
  )
}

/** Fans des eigenen Vereins: Stimmung, Wirkung, Publikumsliebling, letzte Ereignisse, Fantag */
export function FanCard({ game }: { game: GameState }) {
  const fanDay = useGame((s) => s.fanDay)
  const [fb, setFb] = useState<TransferFeedback | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const f = fansOf(game)
  const crowd = fanCrowdFactor(game, game.userTeamId) - 1
  const board = fanBoardDelta(f)
  const fav = fanFavorite(game)
  const blocker = fanDayBlocker(game)
  const open = openId ? game.players[openId] : undefined
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Fans</Title>
        <p className="mt-1 text-sm text-mut">Ergebnisse, Eintrittspreise, Transfers und die Saisonbilanz bewegen die Stimmung.</p>
      </div>
      <FanMeter game={game} />
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-panel2 px-3 py-2">
          <dt className="text-xs text-mut">Zuschauer</dt>
          <dd className="font-semibold num">{Math.abs(crowd) < 0.005 ? 'normal' : `${signed(crowd * 100, 0)} %`}</dd>
        </div>
        <div className="rounded-xl bg-panel2 px-3 py-2">
          <dt className="text-xs text-mut">Vorstand je Spieltag</dt>
          <dd className="font-semibold num">{Math.abs(board) < 0.05 ? 'neutral' : signed(board)}</dd>
        </div>
      </dl>
      {f.protest && (
        <p className="rounded-xl bg-loss/10 px-3 py-2 text-sm" role="status">
          <b className="text-loss">Fanprotest:</b> Die Kurve bleibt halb leer und der Vorstand verliert jeden Spieltag an Vertrauen. Ab {PROTEST_END} beruhigen
          sich die Fans.
        </p>
      )}

      <div className="grid gap-1">
        <div className="text-sm font-semibold">Publikumsliebling</div>
        {fav ? (
          <FavoriteRow game={game} player={fav} onOpen={() => setOpenId(fav.id)} />
        ) : (
          <p className="text-sm text-mut">Noch keiner – dafür braucht ein Spieler 15 Ligaeinsätze für den Verein, ein Eigengewächs 5.</p>
        )}
      </div>

      {f.log.length > 0 && (
        <div className="grid gap-1">
          <div className="text-sm font-semibold">Zuletzt</div>
          <ul className="grid gap-1 text-sm">
            {f.log.slice(0, 6).map((e, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                <span className="min-w-0">{e.text}</span>
                <span className={`font-semibold num ${e.delta > 0 ? 'text-win' : 'text-loss'}`}>{signed(e.delta)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-2 rounded-xl bg-panel2 p-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold">Fantag</div>
            <div className="text-xs text-mut">
              Autogrammstunde, offenes Training, Freibier: +{FAN_DAY_GAIN} Stimmung. Einmal je Halbserie.
            </div>
          </div>
          <Button disabled={blocker !== null} onClick={() => setFb(fanDay())} title={blocker ?? undefined}>
            <span className="whitespace-nowrap num">{formatMoney(fanDayCost(game))}</span>
          </Button>
        </div>
        {blocker && !fb && <p className="text-xs text-mut">{blocker}</p>}
        <Feedback fb={fb} />
      </div>
      {open && <PlayerSheet player={open} onClose={() => setOpenId(null)} />}
    </Card>
  )
}

function FavoriteRow({ game, player, onOpen }: { game: GameState; player: Player; onOpen: () => void }) {
  const r = clubRecord(game, player)
  return (
    <button onClick={onOpen} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl bg-panel2 p-2 text-left hover:bg-line">
      <PlayerAvatar player={player} ring="ring-panel2" />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{playerName(player)}</span>
          <FavoriteMark />
        </span>
        <span className="block text-xs text-mut num">
          {r.apps} Einsätze · {r.goals} {r.goals === 1 ? 'Tor' : 'Tore'} für den Verein{r.homegrown ? ' · Eigengewächs' : ''}
        </span>
        <span className="block text-xs text-mut">Ein Verkauf kostet {-FAVORITE_SALE} Punkte Stimmung.</span>
      </span>
    </button>
  )
}

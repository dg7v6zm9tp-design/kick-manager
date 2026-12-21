import { useEffect, useMemo, useRef, useState } from 'react'
import { Crest } from '../components/Crest'
import { IconForward, IconPause, IconPlay } from '../components/Icons'
import { MatchGrades, sortGradeEntries, type GradeEntry } from '../components/MatchGrades'
import { MatchStatsView } from '../components/MatchStatsView'
import { OddsBar, useOdds } from '../components/Odds'
import { PosBadge } from '../components/PlayerBits'
import { Button, Segmented, Tabs } from '../components/ui'
import { formationChoices, formationLabel, formationSlots } from '../engine/formations'
import { buildTicker } from '../engine/commentary'
import { fitnessOf } from '../engine/fitness'
import { matchGrades, windows } from '../engine/grades'
import { INSTRUCTIONS, INSTRUCTION_LIST, instructionOf } from '../engine/instructions'
import { endMinute, MAX_SUBS, matchStats, type MatchState } from '../engine/match'
import { LIVE_ODDS_RUNS, type OddsInput } from '../engine/odds'
import { hashSeed } from '../engine/rng'
import { teamById } from '../engine/season'
import { useGame, type Speed } from '../store/game'
import type { GameState, Instruction, MatchEventType, Player, PlayStyle, Pressing, Side, Team } from '../types'

const INTERVAL: Record<Speed, number> = { 1: 1000, 2: 500, 5: 200 }

export function LiveMatch() {
  const game = useGame((s) => s.game)!
  const live = useGame((s) => s.live)
  const { liveTick, setSpeed, setPaused, finishLive, closeLive } = useGame()

  // Takt der Simulation
  useEffect(() => {
    if (!live || live.paused || live.done) return
    const t = setInterval(liveTick, INTERVAL[live.speed])
    return () => clearInterval(t)
  }, [live?.paused, live?.done, live?.speed, liveTick, live])

  if (!live) return null
  const st = live.states[live.userMatchId]
  const match = live.fixtures.find((m) => m.id === live.userMatchId)!
  const home = teamById(game, match.homeId)
  const away = teamById(game, match.awayId)
  const breakTitle =
    st.minute === 45 && !st.extraTime
      ? 'Halbzeit'
      : st.shootout && st.shootout.kicks === 0
        ? 'Elfmeterschießen'
        : st.extraTime && st.minute === 90
          ? 'Verlängerung'
          : 'Spiel pausiert'

  return (
    <div className="min-h-full bg-night pb-10">
      <Scoreboard st={st} home={home} away={away} title={live.kind === 'pokal' ? live.title : undefined} />
      <div className="mx-auto grid max-w-5xl gap-3 px-4 pt-3 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-3">
          <TopView st={st} home={home} away={away} speed={live.speed} />
          {!st.finished && <LiveOdds st={st} side={live.userSide} matchId={live.userMatchId} />}
          <Conference game={game} />
          {!live.done && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1 rounded-xl bg-panel p-1" role="group" aria-label="Geschwindigkeit">
                {([1, 2, 5] as Speed[]).map((s) => (
                  <button
                    key={s}
                    aria-pressed={live.speed === s && !live.paused}
                    onClick={() => setSpeed(s)}
                    className={`min-h-10 min-w-12 rounded-lg px-2 text-sm font-bold num ${live.speed === s && !live.paused ? 'bg-club text-club-ink' : 'text-mut hover:text-ink'}`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
              <Button variant="ghost" onClick={() => setPaused(!live.paused)} aria-label={live.paused ? 'Weiter' : 'Pause'}>
                {live.paused ? <IconPlay className="size-5" /> : <IconPause className="size-5" />}
                {live.paused ? 'Weiter' : 'Pause'}
              </Button>
              <Button variant="ghost" onClick={finishLive}>
                <IconForward className="size-5" /> Sofort
              </Button>
            </div>
          )}
          {live.paused && !live.done && <PausePanel title={breakTitle} />}
          {live.done && (
            <section className="grid gap-3 rounded-2xl bg-panel p-4">
              <h2 className="font-display text-2xl font-bold">Spielstatistik</h2>
              <MatchStatsView stats={matchStats(st)} home={home} away={away} />
              <h2 className="mt-1 font-display text-2xl font-bold">Noten</h2>
              <LiveGrades st={st} game={game} guests={live.guests} home={home} away={away} />
              <Button onClick={closeLive} className="min-h-12 text-lg">
                Weiter
              </Button>
            </section>
          )}
        </div>
        <Ticker st={st} game={game} guests={live.guests} home={home} away={away} round={live.title} seed={match.id} />
      </div>
    </div>
  )
}

/**
 * Siegchance ab dem aktuellen Spielstand. Neu gerechnet alle 5 Minuten und bei
 * allem, was das Spiel verändert (Tor, Platzverweis, Wechsel, Taktik, Elfmeter).
 */
function LiveOdds({ st, side, matchId }: { st: MatchState; side: Side; matchId: string }) {
  const own = st[side]
  const key = [
    st.minute === 0 ? 0 : Math.floor(st.minute / 5) + 1,
    st.score.join(':'),
    st.home.onPitch.length,
    st.away.onPitch.length,
    st.home.subsUsed,
    st.away.subsUsed,
    JSON.stringify(own.tactics),
    st.extraTime,
    st.shootout ? `${st.shootout.kicks}:${st.shootout.score.join(':')}` : '',
  ].join('|')
  const latest = useRef(st)
  latest.current = st
  // neu nur, wenn sich die Lage ändert (key), nicht in jeder Minute
  const input = useMemo<OddsInput>(() => ({ start: latest.current, side, seed: hashSeed(`odds:${matchId}`) }), [key, side, matchId])
  const { odds, pending } = useOdds(input, LIVE_ODDS_RUNS, true)
  return (
    <section className="grid gap-1.5 rounded-2xl bg-panel px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-mut">
        <span className="font-semibold text-ink">Siegchance live</span>
        <span>{st.minute === 0 ? 'vor dem Anpfiff' : `ab dem Stand nach ${st.minute}. Min.`}</span>
      </div>
      <OddsBar odds={odds} pending={pending} showGoals={false} />
    </section>
  )
}

/** Noten nach Abpfiff, mit Ein- und Auswechselminute */
function LiveGrades({ st, game, guests, home, away }: { st: MatchState; game: GameState; guests: Record<string, Player>; home: Team; away: Team }) {
  const grades = useMemo(() => matchGrades(st), [st])
  const entries = (which: Side): GradeEntry[] => {
    const win = windows(st, which)
    return sortGradeEntries(
      st[which].played.map((id) => {
        const p = game.players[id] ?? guests[id]
        const [from, to] = win[id] ?? [0, st.minute]
        return {
          id,
          name: p ? `${p.firstName[0]}. ${p.lastName}` : 'Unbekannt',
          position: st.roster[id]?.position ?? p?.position ?? 'ZM',
          grade: grades[id] ?? null,
          note: from > 0 ? `ab ${from}.` : to < st.minute ? `bis ${to}.` : undefined,
        }
      }),
    )
  }
  return <MatchGrades home={home} away={away} homeEntries={entries('home')} awayEntries={entries('away')} userTeamId={game.userTeamId} />
}

function Scoreboard({ st, home, away, title }: { st: MatchState; home: Team; away: Team; title?: string }) {
  const total = st.score[0] + st.score[1]
  const lastGoal = useRef(total)
  const latest = useRef({ events: st.events, home, away })
  latest.current = { events: st.events, home, away }
  const [flash, setFlash] = useState<Team | null>(null)
  // nur bei einem neuen Tor: Einblendung für 1,8 s (nicht bei jeder Minute neu starten)
  useEffect(() => {
    if (total <= lastGoal.current) {
      lastGoal.current = total
      return
    }
    lastGoal.current = total
    const { events, home: h, away: a } = latest.current
    const goal = [...events].reverse().find((e) => e.type === 'goal')
    setFlash(goal?.side === 'home' ? h : a)
    const t = setTimeout(() => setFlash(null), 1800)
    return () => clearTimeout(t)
  }, [total])

  return (
    <header className="sticky top-0 z-20 overflow-x-clip border-b border-line bg-night/95 backdrop-blur" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      {title && <div className="truncate px-4 pt-2 text-center text-xs font-semibold text-mut">{title}</div>}
      <div className="relative mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center justify-end gap-2">
          <span className="truncate text-right font-display text-xl font-bold">{home.shortName}</span>
          <Crest team={home} size={40} />
        </div>
        <div className="text-center">
          <div className="font-display text-5xl font-bold leading-none num" aria-live="polite">
            {st.score[0]}:{st.score[1]}
          </div>
          {st.shootout && (
            <div className="mt-1 text-sm font-semibold num" aria-live="polite">
              Elfmeter {st.shootout.score[0]}:{st.shootout.score[1]}
            </div>
          )}
          {st.aggregate && (
            <div className="mt-1 text-xs font-semibold text-mut num">
              Gesamt {st.score[0] + st.aggregate[0]}:{st.score[1] + st.aggregate[1]}
            </div>
          )}
          <div className="mt-1 text-sm font-semibold text-club num">
            {st.finished
              ? st.shootout
                ? 'n. E.'
                : st.extraTime
                  ? 'n. V.'
                  : 'Abpfiff'
              : st.shootout
                ? 'Elfmeterschießen'
                : st.minute === 0
                  ? 'Anpfiff'
                  : `${st.minute}.`}
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <Crest team={away} size={40} />
          <span className="truncate font-display text-xl font-bold">{away.shortName}</span>
        </div>
        {flash && (
          <div
            className="goal-flash pointer-events-none absolute inset-0 grid place-items-center px-4 text-center font-display text-3xl font-bold leading-tight sm:text-5xl"
            style={{ background: flash.colors.primary, color: flash.colors.secondary }}
            role="status"
          >
            TOR für {flash.shortName}!
          </div>
        )}
      </div>
      <div className="h-1 bg-line">
        <div className="h-full bg-club transition-[width] duration-300" style={{ width: `${Math.min(100, (st.minute / endMinute(st)) * 100)}%` }} />
      </div>
    </header>
  )
}

/** 2D-Draufsicht: Spieler beider Teams und der Ball je nach Ballbesitz und Zone */
function TopView({ st, home, away, speed }: { st: MatchState; home: Team; away: Team; speed: Speed }) {
  const frame = st.frames[st.frames.length - 1]
  const W = 105
  const H = 68
  let bx = W / 2
  let by = H / 2
  let shiftHome = 0
  let shiftAway = 0
  if (frame && !st.finished) {
    const depth = [56, 76, 93][frame.z]
    bx = frame.s === 0 ? depth : W - depth
    by = (frame.y / 100) * H
    shiftHome = frame.s === 0 ? frame.z * 5 + 2 : -4
    shiftAway = frame.s === 1 ? frame.z * 5 + 2 : -4
  }
  const dots = (side: Side, team: Team) => {
    const s = st[side]
    const slots = formationSlots(s.tactics.formation)
    const shift = side === 'home' ? shiftHome : shiftAway
    return s.onPitch.map((o) => {
      const slot = slots[o.slot] ?? slots[0]
      const depth = 3 + (100 - slot.y) * 0.46 + (slot.pos === 'TW' ? 0 : shift)
      const x = side === 'home' ? depth : W - depth
      const y = (slot.x / 100) * H
      return (
        <circle
          key={o.playerId}
          cx={0}
          cy={0}
          r={1.9}
          fill={slot.pos === 'TW' ? team.colors.secondary : team.colors.primary}
          stroke={slot.pos === 'TW' ? team.colors.primary : team.colors.secondary}
          strokeWidth={0.6}
          style={{ transform: `translate(${x}px, ${y}px)`, transition: `transform ${INTERVAL[speed] * 0.9}ms ease-in-out` }}
        />
      )
    })
  }
  return (
    <div className="overflow-hidden rounded-2xl bg-grass">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Spielfeld von oben">
        {Array.from({ length: 11 }, (_, i) => (
          <rect key={i} x={i * 10} y={0} width={5} height={H} fill="#fff" opacity=".045" />
        ))}
        <g fill="none" stroke="#eaf6ee" strokeOpacity=".55" strokeWidth=".35">
          <rect x={1} y={1} width={W - 2} height={H - 2} />
          <line x1={W / 2} y1={1} x2={W / 2} y2={H - 1} />
          <circle cx={W / 2} cy={H / 2} r={9.15} />
          <rect x={1} y={H / 2 - 20} width={16.5} height={40} />
          <rect x={W - 17.5} y={H / 2 - 20} width={16.5} height={40} />
          <rect x={1} y={H / 2 - 9} width={5.5} height={18} />
          <rect x={W - 6.5} y={H / 2 - 9} width={5.5} height={18} />
        </g>
        <rect x={0} y={H / 2 - 3.6} width={1} height={7.2} fill="#fff" />
        <rect x={W - 1} y={H / 2 - 3.6} width={1} height={7.2} fill="#fff" />
        {dots('home', home)}
        {dots('away', away)}
        <circle
          cx={0}
          cy={0}
          r={1.3}
          fill="#fff"
          stroke="#111"
          strokeWidth={0.3}
          style={{ transform: `translate(${bx}px, ${by}px)`, transition: `transform ${INTERVAL[speed] * 0.8}ms ease-out` }}
        />
      </svg>
    </div>
  )
}

function Conference({ game }: { game: GameState }) {
  const live = useGame((s) => s.live)!
  const others = live.order.filter((id) => id !== live.userMatchId)
  return (
    <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Konferenz">
      {others.map((id) => {
        const st = live.states[id]
        const m = live.fixtures.find((x) => x.id === id)!
        const h = teamById(game, m.homeId)
        const a = teamById(game, m.awayId)
        const lastGoal = [...st.events].reverse().find((e) => e.type === 'goal')
        const fresh = lastGoal && st.minute - lastGoal.minute <= 2 && !st.finished
        return (
          <div key={id} className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm ${fresh ? 'bg-club text-club-ink' : 'bg-panel'}`}>
            <Crest team={h} size={18} />
            <span className="font-semibold">{h.abbr}</span>
            <span className="font-display text-base font-bold num">
              {st.score[0]}:{st.score[1]}
            </span>
            <span className="font-semibold">{a.abbr}</span>
            <Crest team={a} size={18} />
          </div>
        )
      })}
    </div>
  )
}

const MARK: Partial<Record<MatchEventType, string>> = {
  goal: 'bg-white',
  yellow: 'bg-draw',
  secondYellow: 'bg-loss',
  red: 'bg-loss',
  injury: 'bg-sky-400',
  sub: 'bg-emerald-400',
  penScored: 'bg-white',
  penMissed: 'bg-loss',
}

function Ticker({
  st,
  game,
  guests,
  home,
  away,
  round,
  seed,
}: {
  st: MatchState
  game: GameState
  guests: Record<string, Player>
  home: Team
  away: Team
  round: string
  seed: string
}) {
  const lines = useMemo(
    () =>
      buildTicker(
        st.events,
        {
          home: home.shortName,
          away: away.shortName,
          stadium: home.stadium.name,
          round,
          name: (id) => (id && (game.players[id] ?? guests[id]) ? (game.players[id] ?? guests[id]).lastName : 'Unbekannt'),
        },
        seed,
      ),
    [st.events, game.players, guests, home, away, round, seed],
  )
  return (
    <section className="rounded-2xl bg-panel p-3">
      <h2 className="px-1 pb-2 font-display text-2xl font-bold">Live-Ticker</h2>
      <ol className="grid gap-1" aria-live="polite">
        {st.events
          .map((e, i) => ({ e, text: lines[i] }))
          .reverse()
          .map(({ e, text }, i) => {
            const big = e.type === 'goal' || e.type === 'penScored'
            const pen = e.type === 'penScored' || e.type === 'penMissed' || e.type === 'shootout'
            const own = e.side ? (e.side === 'home' ? home : away) : null
            return (
              <li key={st.events.length - i} className={`grid grid-cols-[2.5rem_minmax(0,1fr)] gap-2 rounded-xl px-2 py-2 ${big ? 'bg-panel2' : ''}`}>
                <span className="pt-0.5 text-right font-display text-lg font-bold text-mut num">{pen ? 'E' : e.minute > 0 ? `${e.minute}.` : ''}</span>
                <span className="flex min-w-0 items-start gap-2">
                  {MARK[e.type] && <span className={`mt-1.5 inline-block shrink-0 ${e.type === 'goal' || pen ? 'size-3 rounded-full' : 'h-3.5 w-2.5 rounded-sm'} ${MARK[e.type]}`} aria-hidden />}
                  <span className={big ? 'font-semibold' : ''}>
                    {own && big && <span className="mr-1 font-display text-lg" style={{ color: own.colors.primary === '#111111' ? own.colors.secondary : own.colors.primary }}>{own.abbr}</span>}
                    {text}
                  </span>
                </span>
              </li>
            )
          })}
      </ol>
    </section>
  )
}

const STYLES: PlayStyle[] = ['defensiv', 'ausgewogen', 'offensiv']
const PRESSINGS: Pressing[] = ['niedrig', 'mittel', 'hoch']

function PausePanel({ title }: { title: string }) {
  const game = useGame((s) => s.game)!
  const live = useGame((s) => s.live)!
  const { liveSubstitute, liveTactics, setPaused } = useGame()
  const [tab, setTab] = useState<'wechsel' | 'taktik'>('wechsel')
  const [out, setOut] = useState<string | null>(null)
  const st = live.states[live.userMatchId]
  const side = st[live.userSide]
  const opp = st[live.userSide === 'home' ? 'away' : 'home']
  const left = MAX_SUBS - side.subsUsed

  return (
    <section className="grid gap-3 rounded-2xl border border-club/40 bg-panel p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        <Button onClick={() => setPaused(false)}>
          <IconPlay className="size-4" /> Weiter
        </Button>
      </div>
      {st.shootout ? (
        <p className="text-sm text-mut">Die Schützen stehen fest – jetzt entscheiden die Nerven. Dein Team schießt {live.userSide === 'home' ? 'zuerst' : 'als Zweites'}.</p>
      ) : (
        <>
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { id: 'wechsel', label: `Wechsel · ${left} übrig` },
            { id: 'taktik', label: 'Taktik' },
          ]}
        />
        {tab === 'wechsel' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 text-xs text-mut">Raus</div>
              <ul className="grid gap-1">
                {side.onPitch.map((o) => {
                  const p = game.players[o.playerId]
                  const cond = Math.round(side.condition[o.playerId] ?? 100)
                  return (
                    <li key={o.playerId}>
                      <button
                        onClick={() => setOut(out === o.playerId ? null : o.playerId)}
                        aria-pressed={out === o.playerId}
                        disabled={left <= 0}
                        className={`grid w-full grid-cols-[2.5rem_minmax(0,1fr)_3.5rem] items-center gap-2 rounded-xl px-2 py-1.5 text-left ${out === o.playerId ? 'bg-club text-club-ink' : 'bg-panel2 hover:bg-line'} disabled:opacity-50`}
                      >
                        <PosBadge pos={o.pos} />
                        <span className="truncate">
                          {p.lastName}
                          {side.booked.includes(o.playerId) && <span className="ml-1 inline-block h-3 w-2 rounded-sm bg-draw align-middle" title="verwarnt" />}
                        </span>
                        <span className="text-right text-xs num" title="Kondition">
                          {cond} %
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
            <div>
              <div className="mb-1 text-xs text-mut">{out ? 'Rein – wähle einen Ersatzspieler' : 'Erst einen Spieler zum Auswechseln wählen'}</div>
              <ul className="grid gap-1">
                {side.bench.map((id) => {
                  const p = game.players[id]
                  const fresh = Math.round(side.condition[id] ?? fitnessOf(p))
                  return (
                    <li key={id}>
                      <button
                        disabled={!out || left <= 0}
                        onClick={() => {
                          if (out && liveSubstitute(out, id)) setOut(null)
                        }}
                        className="grid w-full grid-cols-[2.5rem_minmax(0,1fr)_auto_2.5rem] items-center gap-2 rounded-xl bg-panel2 px-2 py-1.5 text-left hover:bg-line disabled:opacity-50"
                      >
                        <PosBadge pos={p.position} />
                        <span className="truncate">{p.lastName}</span>
                        <span className={`text-xs num ${fresh < 70 ? 'text-draw' : 'text-mut'}`} title="Frische">
                          {fresh} %
                        </span>
                        <span className="text-right font-display text-lg font-bold num">{p.strength}</span>
                      </button>
                    </li>
                  )
                })}
                {side.bench.length === 0 && <li className="text-sm text-mut">Keine Ersatzspieler mehr.</li>}
              </ul>
            </div>
          </div>
        )}
        {tab === 'taktik' && (
          <div className="grid gap-3">
            <div>
              <div className="mb-1 text-xs text-mut">Formation</div>
              <div className="flex flex-wrap gap-1">
                {formationChoices(game, side.tactics.formation).map((f) => (
                  <button
                    key={f.value}
                    aria-pressed={side.tactics.formation === f.value}
                    onClick={() => liveTactics({ ...side.tactics, formation: f.value })}
                    className={`min-h-10 max-w-[12rem] truncate rounded-lg px-3 text-sm font-semibold ${f.custom ? '' : 'num'} ${side.tactics.formation === f.value ? 'bg-club text-club-ink' : 'bg-panel2 text-mut hover:text-ink'}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <Segmented label="Spielstil" value={side.tactics.style} options={STYLES} onChange={(style) => liveTactics({ ...side.tactics, style })} />
            <Segmented label="Pressing" value={side.tactics.pressing} options={PRESSINGS} onChange={(pressing) => liveTactics({ ...side.tactics, pressing })} />
            <label className="grid gap-1">
              <span className="text-xs text-mut">Spielanweisung</span>
              <select
                value={instructionOf(side.tactics)}
                onChange={(e) => liveTactics({ ...side.tactics, instruction: e.target.value as Instruction })}
                className="min-h-11 rounded-xl border border-line bg-panel2 px-3 text-base"
              >
                {INSTRUCTION_LIST.map((i) => (
                  <option key={i} value={i}>
                    {INSTRUCTIONS[i].label}
                  </option>
                ))}
              </select>
            </label>
            <p className="rounded-xl bg-panel2 px-3 py-2 text-sm">
              <span className="text-mut">Gegner: </span>
              {formationLabel(opp.tactics.formation)} · {opp.tactics.style} · Pressing {opp.tactics.pressing}
              {instructionOf(opp.tactics) !== 'normal' && ` · ${INSTRUCTIONS[instructionOf(opp.tactics)].label}`}
            </p>
            <p className="text-xs text-mut">Änderungen wirken ab der nächsten Minute bis zum Abpfiff.</p>
          </div>
        )}
        </>
      )}
      <MatchStatsView stats={matchStats(st)} home={teamById(game, st.home.teamId)} away={teamById(game, st.away.teamId)} />
    </section>
  )
}

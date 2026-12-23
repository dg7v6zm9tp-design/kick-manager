import { useEffect, type ReactNode } from 'react'
import { fitnessLevel } from '../engine/fitness'
import { formatGrade, gradeTone } from '../engine/grades'
import { positionGroup } from '../engine/lineup'
import { moraleLevel } from '../engine/morale'
import { TRAITS, traitsOf, type TraitId } from '../engine/traits'
import { useGame } from '../store/game'
import type { Player, Position } from '../types'
import { IconClose } from './Icons'

const GROUP_COLOR = {
  Tor: 'bg-amber-400 text-night',
  Abwehr: 'bg-sky-400 text-night',
  Mittelfeld: 'bg-emerald-400 text-night',
  Sturm: 'bg-rose-400 text-night',
}

export function PosBadge({ pos, small = false, className = '' }: { pos: Position; small?: boolean; className?: string }) {
  const sizing = small ? 'h-4 min-w-6 rounded text-[10px] leading-none' : 'h-6 min-w-8 rounded-md text-xs'
  return (
    <span className={`inline-grid place-items-center px-1 font-bold ${sizing} ${GROUP_COLOR[positionGroup(pos)]} ${className}`}>
      {pos}
    </span>
  )
}

/** Form 1–10 als fünf Balken */
export function FormMeter({ form }: { form: number }) {
  const color = form >= 7 ? 'bg-win' : form <= 3 ? 'bg-loss' : 'bg-draw'
  const filled = Math.round(form / 2)
  return (
    <span className="inline-flex items-end gap-0.5" title={`Form ${form} von 10`} aria-label={`Form ${form} von 10`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={`w-1 rounded-sm ${i <= filled ? color : 'bg-line'}`} style={{ height: 4 + i * 2 }} />
      ))}
    </span>
  )
}

const TONE_BG = { win: 'bg-win', draw: 'bg-draw', loss: 'bg-loss' }
const TONE_TEXT = { win: 'text-win', draw: 'text-draw', loss: 'text-loss', mut: 'text-ink' }

/** Frische 0–100 als schmaler Balken */
export function FitnessBar({ fitness, className = 'w-10' }: { fitness: number; className?: string }) {
  const f = Math.round(fitness)
  const level = fitnessLevel(f)
  return (
    <span
      className={`inline-block h-1.5 overflow-hidden rounded-full bg-line align-middle ${className}`}
      role="img"
      title={`Frische ${f} % (${level.label})`}
      aria-label={`Frische ${f} Prozent, ${level.label}`}
    >
      <span className={`block h-full rounded-full ${TONE_BG[level.tone]}`} style={{ width: `${f}%` }} />
    </span>
  )
}

/** Frische als Text, z. B. "74 % · müde" */
export function FitnessText({ fitness }: { fitness: number }) {
  const f = Math.round(fitness)
  const level = fitnessLevel(f)
  return (
    <span className={level.tone === 'win' ? '' : TONE_TEXT[level.tone]}>
      {f} % · {level.label}
    </span>
  )
}

/** Moral als Text, z. B. "72 · zufrieden" */
export function MoraleText({ morale, short = false }: { morale: number; short?: boolean }) {
  const m = Math.round(morale)
  const level = moraleLevel(m)
  return (
    <span className={level.tone === 'mut' ? '' : TONE_TEXT[level.tone]} title={`Moral ${m} (${level.label})`}>
      {short ? m : `${m} · ${level.label}`}
    </span>
  )
}

/** Note mit Farbe (1 sehr gut … 6 ungenügend) */
export function GradeText({ grade, digits = 1, className = '' }: { grade: number; digits?: number; className?: string }) {
  return <span className={`num ${TONE_TEXT[gradeTone(grade)]} ${className}`}>{formatGrade(grade, digits)}</span>
}

export function StatusTag({ p }: { p: Player }) {
  const userId = useGame((s) => s.game?.userTeamId)
  const pre = useGame((s) => s.game?.preContracts?.find((c) => c.playerId === p.id))
  const courted = useGame((s) => !!s.game?.preInterest?.some((c) => c.playerId === p.id))
  if (p.injuredMatches > 0)
    return <span className="rounded bg-loss/20 px-1.5 py-0.5 text-[11px] font-semibold text-loss">verletzt {p.injuredMatches}</span>
  if (p.suspendedMatches > 0)
    return <span className="rounded bg-draw/20 px-1.5 py-0.5 text-[11px] font-semibold text-draw">gesperrt {p.suspendedMatches}</span>
  if (pre) {
    if (pre.toId === userId) return <span className="shrink-0 rounded bg-win/20 px-1.5 py-0.5 text-[11px] font-semibold text-win">kommt im Sommer</span>
    if (pre.fromId === userId) return <span className="shrink-0 rounded bg-loss/20 px-1.5 py-0.5 text-[11px] font-semibold text-loss">geht im Sommer</span>
    return <span className="shrink-0 rounded bg-line px-1.5 py-0.5 text-[11px] font-semibold text-mut">Vorabvertrag</span>
  }
  if (courted) return <span className="shrink-0 rounded bg-draw/20 px-1.5 py-0.5 text-[11px] font-semibold text-draw">umworben</span>
  if (p.wantsOut) return <span className="shrink-0 rounded bg-loss/20 px-1.5 py-0.5 text-[11px] font-semibold text-loss">will weg</span>
  if (p.loan) return <span className="shrink-0 rounded bg-line px-1.5 py-0.5 text-[11px] font-semibold text-mut">Leihe</span>
  if (p.teamId && p.contractYears === 0)
    return <span className="shrink-0 rounded bg-line px-1.5 py-0.5 text-[11px] font-semibold text-mut">Vertrag endet</span>
  return null
}

export function HeartIcon({ className = 'size-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden fill="currentColor">
      <path d="M8 14.2 6.9 13.2C3 9.7.5 7.4.5 4.6.5 2.4 2.2.7 4.4.7c1.2 0 2.4.6 3.1 1.5h1C9.2 1.3 10.4.7 11.6.7c2.2 0 3.9 1.7 3.9 3.9 0 2.8-2.5 5.1-6.4 8.6L8 14.2Z" />
    </svg>
  )
}

/** Herz neben dem Namen des Publikumslieblings */
export function FavoriteMark() {
  return (
    <span className="inline-flex shrink-0 text-draw" title="Publikumsliebling" aria-label="Publikumsliebling" role="img">
      <HeartIcon />
    </span>
  )
}

/** Eigenschaft als Chip; Schwächen in der Farbe für Niederlagen */
export function TraitChip({ id }: { id: TraitId }) {
  const t = TRAITS[id]
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[11px] font-semibold ${
        t.negative ? 'bg-loss/15 text-loss' : 'bg-panel2 text-ink ring-1 ring-line'
      }`}
    >
      {t.negative && <span className="sr-only">Schwäche: </span>}
      {t.label}
    </span>
  )
}

/** Eigenschaften eines Spielers mit Erklärung */
export function TraitList({ player }: { player: Pick<Player, 'id' | 'position'> }) {
  const traits = traitsOf(player)
  return (
    <div>
      <div className="mb-1.5 text-xs text-mut">Eigenschaften</div>
      {traits.length === 0 ? (
        <p className="text-sm text-mut">Keine besonderen Eigenschaften.</p>
      ) : (
        <ul className="grid gap-2">
          {traits.map((id) => (
            <li key={id} className="grid justify-items-start gap-0.5 text-sm">
              <TraitChip id={id} />
              <span className="text-mut">{TRAITS[id].text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Modales Fenster: unten auf dem Handy, mittig auf großen Bildschirmen */
export function Sheet({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-panel p-5 sm:rounded-3xl"
        style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start gap-3">
          <div className="min-w-0 flex-1">{title}</div>
          <button onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-xl bg-panel2 text-mut hover:text-ink" aria-label="Schließen">
            <IconClose />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Stärke mit Potenzial als Balken */
export function StrengthBar({ strength, potential, range }: { strength: number; potential: number; range?: [number, number] }) {
  const [lo, hi] = range ?? [potential, potential]
  const label = range && lo !== hi ? `Stärke ${strength}, Potenzial geschätzt ${lo} bis ${hi}` : `Stärke ${strength}, Potenzial ${potential}`
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-line" aria-label={label}>
      <div className="relative h-full">
        {lo !== hi && (
          <div
            className="absolute inset-y-0 rounded-full bg-[repeating-linear-gradient(90deg,var(--club)_0_3px,transparent_3px_6px)] opacity-40"
            style={{ left: `${lo}%`, width: `${hi - lo}%` }}
          />
        )}
        <div className="absolute inset-y-0 left-0 rounded-full bg-club/35" style={{ width: `${lo}%` }} />
        <div className="absolute inset-y-0 left-0 rounded-full bg-club" style={{ width: `${strength}%` }} />
      </div>
    </div>
  )
}

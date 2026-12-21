import { useId, useMemo } from 'react'
import { faceOf, mixColor, type Face } from '../engine/face'
import { useGame } from '../store/game'
import type { Player, Team, TeamColors } from '../types'
import { Crest } from './Crest'
import { PosBadge } from './PlayerBits'

// Kopfformen: halbe Breite auf Wangenhöhe, Kiefer, Kinn, Kinnspitze (y)
const HEADS = [
  { w: 19, jaw: 15, chin: 6, bottom: 74 },
  { w: 20.5, jaw: 18, chin: 8, bottom: 72 },
  { w: 20, jaw: 19, chin: 10, bottom: 73 },
  { w: 18, jaw: 14, chin: 5, bottom: 76 },
  { w: 19.5, jaw: 18, chin: 7, bottom: 75 },
]
const TOP = 17
const EYE_Y = 46
const NEUTRAL_SHIRT: TeamColors = { primary: '#4b5563', secondary: '#9ca3af' }

type Head = (typeof HEADS)[number]

function headPath(h: Head): string {
  const { w, jaw, chin, bottom } = h
  return [
    `M50 ${TOP}`,
    `C${50 + w * 0.8} ${TOP} ${50 + w} ${TOP + 11} ${50 + w} 44`,
    `C${50 + w} 55 ${50 + jaw} 63 ${50 + chin} ${bottom - 2}`,
    `Q50 ${bottom + 1.5} ${50 - chin} ${bottom - 2}`,
    `C${50 - jaw} 63 ${50 - w} 55 ${50 - w} 44`,
    `C${50 - w} ${TOP + 11} ${50 - w * 0.8} ${TOP} 50 ${TOP}Z`,
  ].join(' ')
}

/** Haarkappe über der Stirn; recede 1 = Geheimratsecken */
function capPath(h: Head, vol: number, hl: number, side: number, recede: number): string {
  const L = 50 - h.w
  const R = 50 + h.w
  const outer = `M${L - 1} ${side} C${L - 2} ${TOP + 4} ${50 - h.w * 0.7} ${TOP - vol} 50 ${TOP - vol} C${50 + h.w * 0.7} ${TOP - vol} ${R + 2} ${TOP + 4} ${R + 1} ${side}`
  const inner =
    recede >= 1
      ? `L${R - 2.2} ${side} C${R - 3} ${hl} ${50 + 12} ${hl - 5} ${50 + 8} ${hl - 5} Q${53} ${hl - 2} 50 ${hl - 1.5} Q${47} ${hl - 2} ${50 - 8} ${hl - 5} C${50 - 12} ${hl - 5} ${L + 3} ${hl} ${L + 2.2} ${side}Z`
      : `L${R - 2.2} ${side} C${R - 2.5} ${hl + 6} ${50 + 9} ${hl} 50 ${hl} C${50 - 9} ${hl} ${L + 2.5} ${hl + 6} ${L + 2.2} ${side}Z`
  return `${outer} ${inner}`
}

/** Nur noch Haare an den Seiten (starke Geheimratsecken) */
function sidesPath(h: Head, side: number): string {
  const L = 50 - h.w
  const R = 50 + h.w
  return `M${L - 1} ${side} C${L - 1.5} 31 ${L + 0.5} 27 ${L + 4.5} 25.5 C${L + 3.5} 31 ${L + 3} 37 ${L + 2.6} ${side}Z M${R + 1} ${side} C${R + 1.5} 31 ${R - 0.5} 27 ${R - 4.5} 25.5 C${R - 3.5} 31 ${R - 3} 37 ${R - 2.6} ${side}Z`
}

/** Pony mit gezackter Kante */
function fringePath(h: Head, vol: number): string {
  const L = 50 - h.w
  const R = 50 + h.w
  const teeth = [
    [R - 2, 38],
    [R - 5, 33],
    [50 + 9, 35.5],
    [50 + 5, 33],
    [50 + 1, 36],
    [50 - 3, 33.2],
    [50 - 7, 35.8],
    [50 - 11, 33],
    [L + 4, 35],
    [L + 2, 40],
  ]
  return `M${L - 1} 42 C${L - 2} ${TOP + 4} ${50 - h.w * 0.7} ${TOP - vol} 50 ${TOP - vol} C${50 + h.w * 0.7} ${TOP - vol} ${R + 2} ${TOP + 4} ${R + 1} 42 ${teeth.map(([x, y]) => `L${x} ${y}`).join(' ')}Z`
}

/** Locken als Kreise entlang des Haarrands */
function curls(h: Head, vol: number): [number, number, number][] {
  const out: [number, number, number][] = []
  for (let i = 0; i <= 9; i++) {
    const a = Math.PI * (1.08 + (0.84 * i) / 9)
    out.push([50 + Math.cos(a) * (h.w + 1), TOP + 13 + Math.sin(a) * (14 + vol), 4.3])
  }
  for (let i = 0; i <= 5; i++) out.push([50 - 12 + i * 4.8, 30.5 + (i % 2) * 0.8, 2.7])
  return out
}

function BackHair({ f, h }: { f: Face; h: Head }) {
  const L = 50 - h.w
  const R = 50 + h.w
  switch (f.hair) {
    case 'afro':
      return <ellipse cx={50} cy={TOP + 12} rx={h.w + 11} ry={24} fill={f.hairColor} />
    case 'lang':
      return (
        <path
          d={`M${L - 3} ${TOP + 10} C${L - 4} ${TOP - 4} ${R + 4} ${TOP - 4} ${R + 3} ${TOP + 10} L${R + 5} 74 Q${R} 79 ${R - 4} 76 L${L + 4} 76 Q${L} 79 ${L - 5} 74Z`}
          fill={f.hairColor}
        />
      )
    case 'dutt':
      return <circle cx={50} cy={TOP - 4} r={6.5} fill={f.hairColor} />
    case 'zoepfe':
      return (
        <g stroke={f.hairColor} strokeWidth={4.2} strokeLinecap="round" fill="none">
          {[-4, -1.2, 1.6].map((dx) => (
            <path key={`l${dx}`} d={`M${L + dx + 3} ${TOP + 8} Q${L + dx - 1} 40 ${L + dx} ${64 + dx}`} />
          ))}
          {[-4, -1.2, 1.6].map((dx) => (
            <path key={`r${dx}`} d={`M${R - dx - 3} ${TOP + 8} Q${R - dx + 1} 40 ${R - dx} ${64 + dx}`} />
          ))}
        </g>
      )
    default:
      return null
  }
}

function FrontHair({ f, h, skin }: { f: Face; h: Head; skin: string }) {
  const c = f.hairColor
  const dark = mixColor(c, '#000000', 0.35)
  if (f.hair === 'glatze') return <ellipse cx={45} cy={23} rx={6} ry={3} fill="#ffffff" opacity={0.14} />
  if (f.recede === 2) {
    const sides = <path d={sidesPath(h, f.hair === 'stoppel' ? 42 : 44)} fill={c} opacity={f.hair === 'stoppel' ? 0.55 : 1} />
    return (
      <>
        <ellipse cx={45} cy={23} rx={6} ry={3} fill="#ffffff" opacity={0.12} />
        {sides}
      </>
    )
  }
  const r = f.recede
  switch (f.hair) {
    case 'stoppel':
      return <path d={capPath(h, 0.6, 30, 42, r)} fill={c} opacity={0.55} />
    case 'kurz':
      return <path d={capPath(h, 2.5, 30, 44, r)} fill={c} />
    case 'seitenscheitel':
      return (
        <>
          <path d={capPath(h, 3.5, 30, 44, r)} fill={c} />
          <path d={`M${43} ${TOP - 2.5} Q${44} ${TOP + 4} ${43.5} ${r ? 25 : 29}`} stroke={skin} strokeWidth={0.9} opacity={0.7} fill="none" />
        </>
      )
    case 'tolle':
      return (
        <>
          <path d={capPath(h, 1, 30, 43, r)} fill={c} opacity={0.6} />
          <path
            d={`M${37} ${r ? 26 : 30.5} C${35} ${TOP - 8} ${52} ${TOP - 13} ${63} ${TOP - 7} C${66} ${TOP - 3} ${64} ${r ? 24 : 28} ${61} ${r ? 26 : 31} Q50 ${r ? 24 : 28.5} ${37} ${r ? 26 : 30.5}Z`}
            fill={c}
          />
        </>
      )
    case 'pony':
      return r ? <path d={capPath(h, 3, 30, 44, r)} fill={c} /> : <path d={fringePath(h, 3)} fill={c} />
    case 'locken':
      return (
        <g fill={c}>
          <path d={capPath(h, 4, 30, 44, r)} />
          {curls(h, 4)
            .filter((_, i) => !r || i < 10)
            .map(([x, y, rad], i) => (
              <circle key={i} cx={x} cy={y} r={rad} />
            ))}
        </g>
      )
    case 'afro':
      return <path d={capPath(h, 0, 29, 46, 0)} fill={c} />
    case 'lang':
      return (
        <>
          <path d={capPath(h, 3, 30, 50, 0)} fill={c} />
          <path d={`M50 ${TOP - 3} L50 ${TOP + 5}`} stroke={dark} strokeWidth={0.8} opacity={0.6} />
        </>
      )
    case 'dutt':
      return <path d={capPath(h, 1, 30, 43, 0)} fill={c} />
    case 'zoepfe':
      return (
        <>
          <path d={capPath(h, 2.5, 29, 44, 0)} fill={c} />
          <g stroke={dark} strokeWidth={0.8} opacity={0.6} fill="none">
            {[-9, -4.5, 0, 4.5, 9].map((dx) => (
              <path key={dx} d={`M${50 + dx} ${30} Q${50 + dx * 1.15} ${TOP + 4} ${50 + dx * 0.6} ${TOP - 1}`} />
            ))}
          </g>
        </>
      )
  }
}

function Beard({ f, h, clip, mouthY }: { f: Face; h: Head; clip: string; mouthY: number }) {
  const c = f.hairColor
  const w = h.w
  const region = `M${50 - w - 2} 47 C${50 - w + 3} 53 44 56.5 46 57.5 Q50 56.4 54 57.5 C56 56.5 ${50 + w - 3} 53 ${50 + w + 2} 47 L${50 + w + 2} 100 L${50 - w - 2} 100Z`
  const mustache = (thick: number) =>
    `M${44.5 - thick} ${mouthY - 0.8} Q50 ${mouthY - 4.5 - thick} ${55.5 + thick} ${mouthY - 0.8} Q50 ${mouthY - 2.4} ${44.5 - thick} ${mouthY - 0.8}Z`
  switch (f.beard) {
    case 'stoppeln':
      return <path d={region} fill={c} opacity={0.28} clipPath={`url(#${clip})`} />
    case 'kurz':
      return <path d={region} fill={c} opacity={0.75} clipPath={`url(#${clip})`} />
    case 'voll':
      return (
        <g fill={c}>
          <path d={region} clipPath={`url(#${clip})`} />
          <ellipse cx={50} cy={h.bottom - 1.2} rx={h.chin + 4.5} ry={3.4} />
        </g>
      )
    case 'kinnbart':
      return (
        <g fill={c}>
          <path d={`M45.5 ${mouthY + 2.3} Q50 ${mouthY + 1.4} 54.5 ${mouthY + 2.3} Q55.5 ${h.bottom - 3} 50 ${h.bottom + 0.8} Q44.5 ${h.bottom - 3} 45.5 ${mouthY + 2.3}Z`} />
          <path d={mustache(0)} />
        </g>
      )
    case 'schnurrbart':
      return <path d={mustache(0.8)} fill={c} />
    default:
      return null
  }
}

function Eye({ f, x }: { f: Face; x: number }) {
  const [rx, ry, ir] = [
    [3.6, 2.6, 1.9],
    [4, 2, 1.7],
    [3.9, 2.9, 2.1],
    [3.7, 2.2, 1.8],
  ][f.eyes]
  const lid = mixColor(f.skin, '#000000', 0.35)
  return (
    <g>
      <ellipse cx={x} cy={EYE_Y} rx={rx} ry={ry} fill="#f4efe9" />
      <circle cx={x} cy={EYE_Y} r={ir} fill={f.eyeColor} />
      <circle cx={x} cy={EYE_Y} r={0.9} fill="#111111" />
      <circle cx={x + 0.6} cy={EYE_Y - 0.7} r={0.45} fill="#ffffff" />
      {f.eyes === 3 && <path d={`M${x - rx - 0.3} ${EYE_Y - 0.8} Q${x} ${EYE_Y - ry - 1.6} ${x + rx + 0.3} ${EYE_Y - 0.8}`} stroke={lid} strokeWidth={0.9} fill="none" />}
    </g>
  )
}

function Brow({ f, x }: { f: Face; x: number }) {
  const s = x < 50 ? 1 : -1 // Richtung zur Gesichtsmitte
  const inner = x + 4.5 * s
  const outer = x - 4.5 * s
  const color = mixColor(f.hairColor, '#000000', 0.25)
  const [d, width] = [
    [`M${inner} 40.6 L${outer} 40`, 1.6],
    [`M${inner} 40.8 Q${x} 37.8 ${outer} 40.6`, 1.7],
    [`M${inner + 0.3 * s} 41 Q${x} 38.6 ${outer - 0.3 * s} 40.2`, 2.4],
  ][f.brows] as [string, number]
  return <path d={d} stroke={color} strokeWidth={width} strokeLinecap="round" fill="none" />
}

const NOSES = [
  'M51 46.5 Q52.8 51 52.6 53.6 Q50.5 55.6 47.6 54',
  'M51.2 46.5 Q53.5 51.5 54 54 M46 54 Q50 57 54 54',
  'M51 45 Q53 51 52.8 55 Q50.5 57 47.5 55.3',
  'M47.8 53.8 Q50 56 52.2 53.8',
]

function Mouth({ f, y }: { f: Face; y: number }) {
  const lip = mixColor(f.skin, '#8a3b3b', 0.4)
  switch (f.mouth) {
    case 0:
      return <path d={`M45 ${y} Q50 ${y + 1.2} 55 ${y}`} stroke={lip} strokeWidth={1.6} strokeLinecap="round" fill="none" />
    case 1:
      return <path d={`M44.5 ${y - 0.6} Q50 ${y + 3} 55.5 ${y - 0.6}`} stroke={lip} strokeWidth={1.6} strokeLinecap="round" fill="none" />
    case 2:
      return <path d={`M44 ${y - 0.5} Q50 ${y + 4.5} 56 ${y - 0.5} Q50 ${y + 1} 44 ${y - 0.5}Z`} fill="#f3efe8" stroke={lip} strokeWidth={1.2} strokeLinejoin="round" />
    default:
      return (
        <g stroke={lip} strokeLinecap="round" fill="none">
          <path d={`M46 ${y} L54 ${y}`} strokeWidth={1.5} />
          <path d={`M47.5 ${y + 2} Q50 ${y + 3} 52.5 ${y + 2}`} strokeWidth={1} opacity={0.6} />
        </g>
      )
  }
}

function Lines({ f }: { f: Face }) {
  if (f.wrinkles === 0) return null
  const c = mixColor(f.skin, '#000000', 0.35)
  return (
    <g stroke={c} strokeWidth={0.7} strokeLinecap="round" fill="none" opacity={0.55}>
      <path d="M33.5 45 l-2 -1.2 M33.5 47 l-2 0.8 M66.5 45 l2 -1.2 M66.5 47 l2 0.8" />
      {f.wrinkles === 2 && <path d="M42 28.5 Q50 27.3 58 28.5 M43.5 31.8 Q50 30.8 56.5 31.8 M45.5 55.5 Q43.5 59 44.5 62.5 M54.5 55.5 Q56.5 59 55.5 62.5" />}
    </g>
  )
}

const FRECKLES = [
  [44, 51],
  [46, 52.5],
  [42.5, 53],
  [56, 51],
  [54, 52.5],
  [57.5, 53],
  [48, 50],
  [52, 50],
]

/** Gezeichnetes Gesicht mit Trikot in den Vereinsfarben */
export function FaceSvg({ face: f, colors, size }: { face: Face; colors: TeamColors; size: number }) {
  const clip = useId().replace(/:/g, '')
  const h = HEADS[f.head]
  const shade = mixColor(f.skin, '#000000', 0.12)
  const nose = mixColor(f.skin, '#000000', 0.25)
  const mouthY = h.bottom - 12.5
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="block">
      <defs>
        <clipPath id={clip}>
          <path d={headPath(h)} />
        </clipPath>
      </defs>
      <path d="M4 100 C6 88 20 81 36 79 L64 79 C80 81 94 88 96 100Z" fill={colors.primary} />
      <BackHair f={f} h={h} />
      <rect x={41} y={58} width={18} height={23} fill={shade} />
      <path d="M40 79 L50 89 L60 79Z" fill={shade} />
      <path d="M38.5 78.6 L50 90.5 L61.5 78.6" stroke={colors.secondary} strokeWidth={2.6} fill="none" strokeLinejoin="round" />
      {[-1, 1].map((s) => (
        <ellipse key={s} cx={50 + s * (h.w + 0.3)} cy={47} rx={f.ears ? 3.2 : 3.8} ry={6} fill={f.skin} />
      ))}
      <path d={headPath(h)} fill={f.skin} />
      {f.freckles && (
        <g fill={mixColor(f.skin, '#8b4a2b', 0.5)} opacity={0.7}>
          {FRECKLES.map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={0.55} />
          ))}
        </g>
      )}
      <Lines f={f} />
      <Beard f={f} h={h} clip={clip} mouthY={mouthY} />
      <Eye f={f} x={42} />
      <Eye f={f} x={58} />
      <Brow f={f} x={42} />
      <Brow f={f} x={58} />
      <path d={NOSES[f.nose]} stroke={nose} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Mouth f={f} y={mouthY} />
      <FrontHair f={f} h={h} skin={f.skin} />
    </svg>
  )
}

/** Gesicht eines Spielers im Kreis; Trikot in den Farben seines Vereins */
export function PlayerFace({ player, size = 40, className = '' }: { player: Player; size?: number; className?: string }) {
  const teams = useGame((s) => s.game?.teams)
  const face = useMemo(() => faceOf(player), [player])
  const colors = (player.teamId && teams?.find((t) => t.id === player.teamId)?.colors) || NEUTRAL_SHIRT
  return (
    <span className={`inline-block shrink-0 overflow-hidden rounded-full bg-panel2 ${className}`} style={{ width: size, height: size }}>
      <FaceSvg face={face} colors={colors} size={size} />
    </span>
  )
}

/** Gesicht mit Positionskürzel in der Ecke (für Listen) */
export function PlayerAvatar({ player, size = 40, ring = 'ring-panel' }: { player: Player; size?: number; ring?: 'ring-panel' | 'ring-panel2' }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <PlayerFace player={player} size={size} />
      <PosBadge pos={player.position} small className={`absolute -bottom-1 -right-1.5 ring-2 ${ring}`} />
    </span>
  )
}

/** Gesicht mit Vereinswappen in der Ecke; ohne Spieler nur das Wappen */
export function FaceCrest({ player, team, size = 40 }: { player?: Player; team?: Team; size?: number }) {
  if (!player) return team ? <Crest team={team} size={Math.round(size * 0.8)} /> : null
  const crest = Math.max(14, Math.round(size * 0.4))
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <PlayerFace player={player} size={size} />
      {team && (
        <span className="absolute -bottom-1 -right-1.5">
          <Crest team={team} size={crest} />
        </span>
      )}
    </span>
  )
}

/** Gesicht ohne Spielerobjekt (z. B. für Vereinslegenden nach dem Karriereende) */
export function PersonFace({
  person,
  colors,
  size = 36,
}: {
  person: Pick<Player, 'id' | 'firstName' | 'lastName' | 'age' | 'nation' | 'origin'>
  colors: TeamColors
  size?: number
}) {
  const { id, firstName, lastName, age, nation, origin } = person
  const face = useMemo(() => faceOf({ id, firstName, lastName, age, nation, origin }), [id, firstName, lastName, age, nation, origin])
  return (
    <span className="inline-block shrink-0 overflow-hidden rounded-full bg-panel2" style={{ width: size, height: size }}>
      <FaceSvg face={face} colors={colors} size={size} />
    </span>
  )
}

import type { KeyboardEvent, ReactNode } from 'react'
import type { AcademyDept, TeamColors } from '../types'

export type BuildingId = 'stadion' | 'training' | 'akademie' | 'shop' | 'geschaeft' | 'museum'

export interface GroundsInfo {
  colors: TeamColors
  capacity: number
  /** Stadionausbau läuft */
  building: boolean
  training: number
  academy: number
  /** Abteilungen der Akademie in Betrieb */
  depts?: AcademyDept[]
  shop: number
  /** besetzte Stellen im Trainerstab (0–4) */
  staff: number
  titles: number
  /** Beschreibung je Gebäude (Liste, Vorlesen) */
  labels: Record<BuildingId, string>
  /** Kurztext im Schild auf der Karte (Gebäude ohne Stufen) */
  short: Record<BuildingId, string>
}

const GRASS = '#1d3b28'
const ROAD = '#2b332d'
const WALL = '#c9d1db'
const WALL_DARK = '#8e99a7'
const GLASS = '#7fb2d6'
const PITCH = '#2f8a4c'
const ASH = '#9a5a3a'
const GOLD = '#e7c63f'

/** Stadionstufe nach Plätzen: 0 kleine Tribüne … 3 geschlossene Arena */
export function stadiumTier(capacity: number): number {
  return capacity < 1500 ? 0 : capacity < 6000 ? 1 : capacity < 25000 ? 2 : 3
}

/** Gezeichnetes Vereinsgelände; jedes Gebäude lässt sich antippen */
export function GroundsMap({ info, onSelect }: { info: GroundsInfo; onSelect: (id: BuildingId) => void }) {
  const cells: { id: BuildingId; x: number; y: number; w: number; h: number; name: string; level?: number; draw: ReactNode }[] = [
    { id: 'stadion', x: 6, y: 6, w: 216, h: 158, name: 'Stadion', draw: <StadiumDrawing info={info} /> },
    { id: 'training', x: 228, y: 6, w: 126, h: 158, name: 'Trainingsgelände', level: info.training, draw: <TrainingDrawing level={info.training} /> },
    { id: 'akademie', x: 6, y: 182, w: 84, h: 142, name: 'Akademie', level: info.academy, draw: <AcademyDrawing level={info.academy} colors={info.colors} depts={info.depts ?? []} /> },
    { id: 'shop', x: 96, y: 182, w: 84, h: 142, name: 'Fanshop', level: info.shop, draw: <ShopDrawing level={info.shop} colors={info.colors} /> },
    { id: 'geschaeft', x: 186, y: 182, w: 84, h: 142, name: 'Geschäftsstelle', draw: <OfficeDrawing colors={info.colors} staff={info.staff} /> },
    { id: 'museum', x: 276, y: 182, w: 78, h: 142, name: 'Museum', draw: <MuseumDrawing titles={info.titles} /> },
  ]
  return (
    <svg viewBox="0 0 360 330" className="block w-full" role="group" aria-label="Vereinsgelände">
      <rect width="360" height="330" rx="16" fill={GRASS} />
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={i * 40} width="20" height="330" fill="#fff" opacity=".025" />
      ))}
      {/* Wege */}
      <rect x="0" y="168" width="360" height="10" fill={ROAD} />
      <rect x="223" y="0" width="4" height="168" fill={ROAD} />
      <path d="M0 173 H360" stroke="#5d6a60" strokeDasharray="6 6" strokeWidth="1" />
      {/* Bäume */}
      {[
        [14, 160], [352, 160], [182, 326], [92, 326], [272, 326], [356, 20],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="5" fill="#244d31" />
      ))}
      {cells.map((c) => (
        <Building key={c.id} {...c} label={info.labels[c.id]} short={info.short[c.id]} onSelect={onSelect} />
      ))}
    </svg>
  )
}

function Building({
  id,
  x,
  y,
  w,
  h,
  name,
  level,
  label,
  short,
  draw,
  onSelect,
}: {
  id: BuildingId
  x: number
  y: number
  w: number
  h: number
  name: string
  level?: number
  label: string
  short: string
  draw: ReactNode
  onSelect: (id: BuildingId) => void
}) {
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelect(id)
    }
  }
  const tagY = y + h - 30
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${name}: ${label}`}
      onClick={() => onSelect(id)}
      onKeyDown={onKey}
      className="group cursor-pointer outline-none"
    >
      <rect x={x} y={y} width={w} height={h} rx="10" fill="#fff" opacity="0" className="transition-opacity group-hover:opacity-[.06] group-focus-visible:opacity-[.1]" />
      <rect x={x + 1} y={y + 1} width={w - 2} height={h - 2} rx="10" fill="none" stroke={GOLD} strokeWidth="2" className="opacity-0 group-focus-visible:opacity-100" />
      <g transform={`translate(${x} ${y})`}>{draw}</g>
      <rect x={x + 4} y={tagY} width={w - 8} height={26} rx="6" fill="#0b1210" opacity=".82" />
      <text x={x + w / 2} y={tagY + 11} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#f1f4f7">
        {name}
      </text>
      {level !== undefined ? (
        <g aria-hidden>
          {[0, 1, 2, 3, 4].map((i) => (
            <circle key={i} cx={x + w / 2 - 16 + i * 8} cy={tagY + 19} r="2.6" fill={i <= level ? GOLD : 'none'} stroke={i <= level ? GOLD : '#6b7684'} strokeWidth="1" />
          ))}
        </g>
      ) : (
        <text x={x + w / 2} y={tagY + 22} textAnchor="middle" fontSize="8" fill="#aab4c0">
          {short}
        </text>
      )}
      <title>{`${name}: ${label}`}</title>
      {/* unsichtbare Fläche fängt Klicks auch zwischen den Formen */}
      <rect x={x} y={y} width={w} height={h} fill="transparent" />
    </g>
  )
}

// ---------------------------------------------------------------- Zeichnungen

function PitchLines({ x, y, w, h, opacity = 0.75 }: { x: number; y: number; w: number; h: number; opacity?: number }) {
  const r = Math.min(w, h) * 0.16
  return (
    <g stroke="#fff" strokeWidth="1" fill="none" opacity={opacity}>
      <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} />
      <path d={`M${x + w / 2} ${y + 3} V${y + h - 3}`} />
      <circle cx={x + w / 2} cy={y + h / 2} r={r} />
      <rect x={x + 3} y={y + h / 2 - h * 0.22} width={w * 0.13} height={h * 0.44} />
      <rect x={x + w - 3 - w * 0.13} y={y + h / 2 - h * 0.22} width={w * 0.13} height={h * 0.44} />
    </g>
  )
}

function Pitch({ x, y, w, h, ash = false }: { x: number; y: number; w: number; h: number; ash?: boolean }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="2" fill={ash ? ASH : PITCH} />
      {!ash &&
        Array.from({ length: 6 }, (_, i) => <rect key={i} x={x + (i * w) / 6} y={y} width={w / 12} height={h} fill="#fff" opacity=".06" />)}
      <PitchLines x={x} y={y} w={w} h={h} opacity={ash ? 0.55 : 0.75} />
    </g>
  )
}

function Light({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="6" fill="#fff8d6" opacity=".18" />
      <circle cx={x} cy={y} r="2.2" fill="#fff8d6" />
    </g>
  )
}

function StadiumDrawing({ info }: { info: GroundsInfo }) {
  const tier = stadiumTier(info.capacity)
  const seat = info.colors.primary
  const rows = info.colors.secondary
  const stand = (x: number, y: number, w: number, h: number, key: string) => (
    <g key={key}>
      <rect x={x} y={y} width={w} height={h} rx="2" fill={seat} />
      {Array.from({ length: Math.floor((w > h ? h : w) / 4) }, (_, i) =>
        w > h ? (
          <path key={i} d={`M${x + 2} ${y + 2 + i * 4} H${x + w - 2}`} stroke={rows} strokeWidth=".6" opacity=".35" />
        ) : (
          <path key={i} d={`M${x + 2 + i * 4} ${y + 2} V${y + h - 2}`} stroke={rows} strokeWidth=".6" opacity=".35" />
        ),
      )}
    </g>
  )
  return (
    <g>
      {tier === 3 && <rect x="18" y="8" width="180" height="114" rx="44" fill={WALL_DARK} />}
      {tier === 3 && <rect x="24" y="13" width="168" height="104" rx="40" fill={seat} />}
      {tier === 3 &&
        Array.from({ length: 4 }, (_, i) => (
          <rect key={i} x={30 + i * 6} y={18 + i * 5} width={156 - i * 12} height={94 - i * 10} rx={36 - i * 5} fill="none" stroke={rows} strokeWidth=".6" opacity=".35" />
        ))}
      {tier >= 1 && tier < 3 && stand(52, 14, 112, 14, 'oben')}
      {tier === 0 && stand(76, 18, 64, 10, 'oben')}
      {tier >= 1 && tier < 3 && stand(52, 102, 112, 14, 'unten')}
      {tier === 2 && stand(34, 32, 14, 66, 'links')}
      {tier === 2 && stand(168, 32, 14, 66, 'rechts')}
      <Pitch x={54} y={32} w={108} h={66} />
      {tier === 3 && <rect x="18" y="8" width="180" height="114" rx="44" fill="none" stroke="#dfe5ec" strokeWidth="3" opacity=".55" />}
      {tier >= 1 && tier < 3 && [[46, 10], [170, 10], [46, 120], [170, 120]].map(([x, y]) => <Light key={`${x}${y}`} x={x} y={y} />)}
      {info.building && (
        <g aria-hidden>
          {/* Kran */}
          <path d="M200 122 V22 M188 26 H216 M200 26 L188 40 M200 40 L212 26" stroke={GOLD} strokeWidth="2" fill="none" />
          <path d="M206 26 V44" stroke="#c9d1db" strokeWidth="1" />
          <rect x="202" y="44" width="8" height="5" fill={WALL_DARK} />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={20 + i * 14} y={124} width="7" height="3" fill={i % 2 ? '#111' : GOLD} />
          ))}
        </g>
      )}
    </g>
  )
}

function TrainingDrawing({ level }: { level: number }) {
  return (
    <g>
      <Pitch x={10} y={10} w={106} h={58} ash={level === 0} />
      {level === 0 && <rect x="92" y="72" width="22" height="14" rx="1" fill="#6f5a48" />}
      {level >= 1 && [[8, 8], [118, 8], [8, 70], [118, 70]].map(([x, y]) => <Light key={`${x}${y}`} x={x} y={y} />)}
      {level >= 2 && <Pitch x={10} y={78} w={level >= 3 ? 60 : 50} h={38} />}
      {level >= 2 && level < 4 && (
        <g>
          <rect x={76} y={80} width={40} height={20} rx="2" fill={WALL} />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={80 + i * 9} y={85} width="5" height="5" fill={GLASS} />
          ))}
          {level >= 3 && <rect x={76} y={74} width={40} height={6} fill={WALL_DARK} />}
        </g>
      )}
      {level >= 3 && level < 4 && <Pitch x={78} y={104} w={38} h={20} />}
      {level >= 4 && (
        <g>
          {/* Trainingshalle */}
          <rect x={76} y={78} width={42} height={46} rx="10" fill="#a8b6c6" />
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={`M${80 + i * 10} 80 V122`} stroke="#fff" strokeWidth=".8" opacity=".5" />
          ))}
        </g>
      )}
    </g>
  )
}

function Windows({ x, y, cols, rows, w = 5, h = 5, gap = 4 }: { x: number; y: number; cols: number; rows: number; w?: number; h?: number; gap?: number }) {
  const out = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push(<rect key={`${r}-${c}`} x={x + c * (w + gap)} y={y + r * (h + gap)} width={w} height={h} fill={GLASS} />)
  return <g>{out}</g>
}

/** kleine Zeichen der Abteilungen rechts neben dem Gebäude */
const DEPT_ORDER: AcademyDept[] = ['athletik', 'torwart', 'medizin', 'schule', 'video', 'internat']

function DeptGlyph({ id, x, y }: { id: AcademyDept; x: number; y: number }) {
  const c = '#f1f4f7'
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-1" y="-1" width="12" height="12" rx="3" fill="#0b1210" opacity=".6" />
      {id === 'athletik' && <ellipse cx="5" cy="5" rx="4" ry="2.6" fill="none" stroke="#c96a4a" strokeWidth="1.4" />}
      {id === 'torwart' && <path d="M1.5 8.5 V2 H8.5 V8.5" fill="none" stroke={c} strokeWidth="1.3" />}
      {id === 'medizin' && <path d="M4 1.5 H6 V4 H8.5 V6 H6 V8.5 H4 V6 H1.5 V4 H4 Z" fill="#e05252" />}
      {id === 'schule' && (
        <>
          <rect x="1.5" y="2" width="7" height="6.5" rx="1" fill="#7fb2d6" />
          <path d="M5 2 V8.5" stroke="#0b1210" strokeWidth="0.8" />
        </>
      )}
      {id === 'video' && (
        <>
          <rect x="1" y="2" width="8" height="5.5" rx="1" fill="none" stroke={c} strokeWidth="1.1" />
          <path d="M4 3.4 L6.6 4.75 L4 6.1 Z" fill={GOLD} />
        </>
      )}
      {id === 'internat' && <path d="M1.5 5 L5 1.8 L8.5 5 V8.8 H1.5 Z" fill="#d9a066" />}
    </g>
  )
}

function AcademyDrawing({ level, colors, depts }: { level: number; colors: TeamColors; depts: AcademyDept[] }) {
  const floors = level + 1
  const fh = 13
  const top = 96 - floors * fh
  const shown = DEPT_ORDER.filter((d) => depts.includes(d))
  return (
    <g>
      {shown.map((d, i) => (
        <DeptGlyph key={d} id={d} x={71} y={96 - (shown.length - i) * 13} />
      ))}
      <rect x="10" y="96" width="64" height="12" fill="#244d31" />
      {level >= 2 && <Pitch x={12} y={98} w={30} h={10} />}
      <rect x="16" y={top} width="52" height={floors * fh} rx="2" fill={WALL} />
      <Windows x={21} y={top + 4} cols={5} rows={floors} gap={4} />
      <rect x="16" y={top - 4} width="52" height="5" fill={WALL_DARK} />
      <rect x="36" y="88" width="12" height="8" fill="#5b6575" />
      {/* Banner in Vereinsfarben */}
      <rect x="10" y={top + 2} width="5" height={Math.min(24, floors * fh - 4)} fill={colors.primary} />
      {level >= 4 && <rect x="16" y={top} width="18" height={floors * fh} fill={GLASS} opacity=".55" />}
    </g>
  )
}

function Awning({ x, y, w, colors }: { x: number; y: number; w: number; colors: TeamColors }) {
  const n = Math.max(3, Math.round(w / 8))
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <rect key={i} x={x + (i * w) / n} y={y} width={w / n} height="7" fill={i % 2 ? colors.secondary : colors.primary} />
      ))}
    </g>
  )
}

function ShopDrawing({ level, colors }: { level: number; colors: TeamColors }) {
  if (level === 0)
    return (
      <g>
        <Awning x={20} y={66} w={44} colors={colors} />
        <rect x="22" y="73" width="40" height="18" fill="#7a5c43" />
        <rect x="24" y="76" width="8" height="6" fill={colors.primary} />
        <rect x="36" y="76" width="8" height="6" fill={colors.secondary} />
        <rect x="48" y="76" width="8" height="6" fill={colors.primary} />
      </g>
    )
  const w = level >= 4 ? 70 : level >= 3 ? 60 : 50
  const h = level >= 3 ? 46 : 30
  const x = 42 - w / 2
  const y = 96 - h
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="2" fill={WALL} />
      <rect x={x} y={y} width={w} height="8" fill={colors.primary} />
      <text x={42} y={y + 6.3} textAnchor="middle" fontSize="5.5" fontWeight="700" fill={colors.secondary}>
        {level >= 4 ? 'MEGASTORE' : 'FANSHOP'}
      </text>
      <rect x={x + 5} y={96 - 22} width={w - 10} height="18" fill={GLASS} opacity={level >= 4 ? 0.9 : 0.75} />
      {level >= 3 && <Windows x={x + 6} y={y + 12} cols={Math.floor((w - 8) / 10)} rows={1} w={6} h={6} gap={4} />}
      <Awning x={x + 3} y={96 - 28} w={w - 6} colors={colors} />
      {level >= 2 && (
        <g>
          {/* Onlineshop */}
          <circle cx={x + w - 2} cy={y - 4} r="6" fill="#0b1210" stroke={GLASS} strokeWidth="1.2" />
          <path d={`M${x + w - 8} ${y - 4} H${x + w + 4} M${x + w - 2} ${y - 10} V${y + 2}`} stroke={GLASS} strokeWidth=".8" />
        </g>
      )}
    </g>
  )
}

function OfficeDrawing({ colors, staff }: { colors: TeamColors; staff: number }) {
  return (
    <g>
      <rect x="18" y="40" width="46" height="56" rx="2" fill={WALL} />
      <rect x="18" y="36" width="46" height="5" fill={WALL_DARK} />
      <Windows x={23} y={46} cols={4} rows={4} w={6} h={6} gap={4} />
      <rect x="36" y="86" width="10" height="10" fill="#5b6575" />
      {/* Fahne */}
      <path d="M70 96 V20" stroke="#dfe5ec" strokeWidth="1.5" />
      <rect x="70.8" y="21" width="12" height="4" fill={colors.primary} />
      <rect x="70.8" y="25" width="12" height="4" fill={colors.secondary} />
      {/* Mitarbeiter am Fenster */}
      {Array.from({ length: staff }, (_, i) => (
        <circle key={i} cx={26 + i * 10} cy={49} r="1.6" fill="#0b1210" />
      ))}
    </g>
  )
}

function MuseumDrawing({ titles }: { titles: number }) {
  return (
    <g>
      <path d="M10 52 L39 36 L68 52 Z" fill={WALL} />
      <rect x="10" y="52" width="58" height="4" fill={WALL_DARK} />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={14 + i * 11} y={57} width="5" height="31" fill={WALL} />
      ))}
      <rect x="8" y="88" width="62" height="4" fill={WALL_DARK} />
      <rect x="6" y="92" width="66" height="4" fill={WALL} />
      {titles > 0 && (
        <g>
          {/* Pokal */}
          <path d="M33 22 h12 v4 a6 6 0 0 1 -12 0 Z" fill={GOLD} />
          <rect x="38" y="31" width="2" height="4" fill={GOLD} />
          <rect x="35" y="35" width="8" height="2" fill={GOLD} />
        </g>
      )}
    </g>
  )
}

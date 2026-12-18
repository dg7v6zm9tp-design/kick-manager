// Wiederverwendbare UI-Bausteine.
import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl bg-panel p-4 ${className}`}>{children}</section>
}

export function Title({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h2 className={`font-display text-2xl font-bold leading-tight ${className}`}>{children}</h2>
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'light' }

export function Button({ variant = 'primary', className = '', ...rest }: BtnProps) {
  const styles = {
    primary: 'bg-club text-club-ink hover:brightness-110',
    ghost: 'bg-panel2 text-ink hover:bg-line',
    danger: 'bg-loss/90 text-night hover:bg-loss',
    light: 'bg-white text-night hover:bg-white/90',
  }[variant]
  return (
    <button
      {...rest}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${styles} ${className}`}
    />
  )
}

export function FormGuide({ guide }: { guide: ('S' | 'U' | 'N')[] }) {
  const color = { S: 'bg-win text-night', U: 'bg-draw text-night', N: 'bg-loss text-night' }
  return (
    <span className="inline-flex gap-1">
      {guide.map((g, i) => (
        <span key={i} className={`grid size-5 place-items-center rounded text-[11px] font-bold ${color[g]}`} title={{ S: 'Sieg', U: 'Unentschieden', N: 'Niederlage' }[g]}>
          {g}
        </span>
      ))}
    </span>
  )
}

export function Tabs<T extends string>({
  value,
  options,
  onChange,
  fit = false,
  inset = false,
}: {
  value: T
  options: { id: T; label: string }[]
  onChange: (v: T) => void
  /** Breite nach Inhalt statt gleich breiter Tabs (einzeilig) */
  fit?: boolean
  /** innerhalb einer Karte: abgesetzter Hintergrund */
  inset?: boolean
}) {
  return (
    <div className={`flex gap-1 rounded-xl p-1 ${inset ? 'bg-panel2' : 'bg-panel'}`} role="tablist">
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-10 rounded-lg px-3 text-sm font-semibold transition ${fit ? 'flex-auto whitespace-nowrap px-2' : 'flex-1'} ${value === o.id ? 'bg-club text-club-ink' : 'text-mut hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-mut">{label}</div>
      <div className="font-display text-3xl font-bold leading-none num">{value}</div>
      {sub && <div className="mt-1 text-xs text-mut">{sub}</div>}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-mut">{children}</p>
}

/** Umschalter mit wenigen Optionen */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly T[]; onChange: (v: T) => void }) {
  return (
    <div>
      <div className="mb-1 text-xs text-mut">{label}</div>
      <div className="flex gap-1 rounded-xl bg-panel2 p-1" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o}
            role="radio"
            aria-checked={value === o}
            onClick={() => onChange(o)}
            className={`min-h-10 flex-1 rounded-lg px-1 text-[13px] font-semibold capitalize sm:text-sm ${value === o ? 'bg-club text-club-ink' : 'text-mut hover:text-ink'}`}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  )
}

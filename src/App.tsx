import { useMemo } from 'react'
import { Crest } from './components/Crest'
import { createIdSource, generateLeague } from './engine/generator'
import { createRng } from './engine/rng'
import { formatMoney } from './engine/value'

export default function App() {
  const league = useMemo(() => generateLeague(createRng(2026), createIdSource()), [])
  const rows = league.teams
    .map((t) => {
      const squad = Object.values(league.players).filter((p) => p.teamId === t.id)
      const xi = t.lineup.map((id) => league.players[id!])
      const strength = Math.round(xi.reduce((s, p) => s + p.strength, 0) / xi.length)
      const value = squad.reduce((s, p) => s + p.marketValue, 0)
      return { t, strength, value, size: squad.length }
    })
    .sort((a, b) => b.strength - a.strength)

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-display text-5xl font-bold tracking-tight">Kick Manager</h1>
      <p className="mt-2 text-mut">Generierte Liga (Seed 2026) – zur Prüfung aller Teams.</p>
      <ul className="mt-6 divide-y divide-line rounded-2xl bg-panel">
        {rows.map(({ t, strength, value, size }) => (
          <li key={t.id} className="flex items-center gap-3 px-4 py-3">
            <Crest team={t} size={40} />
            <div className="flex-1">
              <div className="font-semibold">{t.name}</div>
              <div className="text-sm text-mut">
                {t.tactics.formation} · {size} Spieler · {t.stadium.name}
              </div>
            </div>
            <div className="text-right num">
              <div className="font-display text-2xl font-bold">{strength}</div>
              <div className="text-xs text-mut">{formatMoney(value)}</div>
            </div>
          </li>
        ))}
      </ul>
    </main>
  )
}

// Marktwert und Gehalt aus Stärke, Alter und Potenzial.

/** Rundet Geldbeträge auf "glatte" Werte (10 Tsd. bzw. 50 Tsd. / 100 Tsd.). */
export function roundMoney(amount: number): number {
  const a = Math.max(0, amount)
  if (a < 1_000_000) return Math.round(a / 10_000) * 10_000
  if (a < 10_000_000) return Math.round(a / 50_000) * 50_000
  return Math.round(a / 100_000) * 100_000
}

function ageFactor(age: number): number {
  if (age <= 21) return 1.15 + (21 - age) * 0.05
  if (age <= 27) return 1.1
  if (age <= 30) return 1.1 - (age - 27) * 0.12
  return Math.max(0.12, 0.74 - (age - 30) * 0.12)
}

/** Marktwert in Euro. Starke, junge Spieler mit Potenzial sind teurer. */
export function marketValue(strength: number, age: number, potential = strength): number {
  const upside = age < 24 ? Math.max(0, potential - strength) * 0.35 : 0
  const s = strength + upside
  const base = 40_000 * Math.exp((s - 40) / 8.5)
  return Math.max(10_000, roundMoney(base * ageFactor(age)))
}

/** Gehalt in Euro pro Saison. */
export function salaryFor(strength: number, age: number): number {
  const base = 20_000 * Math.exp((strength - 40) / 12)
  const veteran = age >= 30 ? 1.1 : 1
  return Math.max(20_000, Math.round((base * veteran) / 5_000) * 5_000)
}

/** Formatierung "1,25 Mio. €" bzw. "450 Tsd. €" */
export function formatMoney(amount: number): string {
  const sign = amount < 0 ? '−' : ''
  const a = Math.abs(amount)
  if (a >= 1_000_000) {
    return `${sign}${(a / 1_000_000).toLocaleString('de-DE', { maximumFractionDigits: 2 })} Mio. €`
  }
  if (a >= 1_000) return `${sign}${Math.round(a / 1_000).toLocaleString('de-DE')} Tsd. €`
  return `${sign}${Math.round(a).toLocaleString('de-DE')} €`
}

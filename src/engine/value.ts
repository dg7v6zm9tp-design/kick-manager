// Marktwert und Gehalt aus Stärke, Alter und Potenzial.
import type { Player } from '../types'

/** Rundet Geldbeträge auf "glatte" Werte (500 € bis 100 Tsd. € Schritte je nach Größe). */
export function roundMoney(amount: number): number {
  const a = Math.max(0, amount)
  if (a < 20_000) return Math.round(a / 500) * 500
  if (a < 100_000) return Math.round(a / 1_000) * 1_000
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

/** Im Profibereich steigen Gehälter und Ablösen noch einmal deutlich stärker */
export function proFactor(strength: number): number {
  return 1 + Math.max(0, strength - 55) / 9
}

/**
 * Marktwert in Euro. Starke, junge Spieler mit Potenzial sind teurer.
 * Skala: Bundesliga-Star (85+) ~70 Mio. €, Regionalliga (~52) ~200 Tsd. €,
 * Kreisliga (~28) wenige Tausend Euro.
 */
export function marketValue(strength: number, age: number, potential = strength): number {
  const upside = age < 24 ? Math.max(0, potential - strength) * 0.35 : 0
  const s = strength + upside
  const base = 40_000 * Math.exp((s - 40) / 7.5) * proFactor(s)
  return Math.max(500, roundMoney(base * ageFactor(age)))
}

/** Marktwert: A-Länderspiele bringen bis zu 25 %, Junioren-Länderspiele bis zu 8 % */
export const CAP_BONUS = 0.01
export const CAP_BONUS_MAX = 0.25
export const YOUTH_BONUS = 0.004
export const YOUTH_BONUS_MAX = 0.08

/** Marktwertaufschlag durch Länderspiele */
export function intlBonus(intl: Player['intl']): number {
  if (!intl) return 0
  return Math.min(CAP_BONUS_MAX, intl.caps * CAP_BONUS) + Math.min(YOUTH_BONUS_MAX, intl.youth * YOUTH_BONUS)
}

/** Marktwert eines Spielers samt Länderspielen */
export function playerValue(p: Pick<Player, 'strength' | 'age' | 'potential' | 'intl'>): number {
  const base = marketValue(p.strength, p.age, p.potential)
  const bonus = intlBonus(p.intl)
  return bonus > 0 ? Math.max(500, roundMoney(base * (1 + bonus))) : base
}

/** Gehalt in Euro pro Saison (bei Amateuren eher Aufwandsentschädigung). */
export function salaryFor(strength: number, age: number): number {
  const base = 20_000 * Math.exp((strength - 40) / 11) * proFactor(strength)
  const veteran = age >= 30 ? 1.1 : 1
  return roundSalary(base * veteran)
}

/** Gehälter: unter 20.000 € auf 500 € genau, darüber auf 5.000 € */
export function roundSalary(raw: number): number {
  const step = raw < 20_000 ? 500 : 5_000
  return Math.max(1_000, Math.round(raw / step) * step)
}

/** Formatierung "1,25 Mio. €" bzw. "450 Tsd. €" */
/** Eintrittspreis: Cent nur, wenn nötig (6 €, 9,50 €) */
export function formatPrice(amount: number): string {
  const whole = Number.isInteger(amount)
  return `${amount.toLocaleString('de-DE', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })} €`
}

export function formatMoney(amount: number): string {
  const sign = amount < 0 ? '−' : ''
  const a = Math.abs(amount)
  if (a >= 1_000_000) {
    return `${sign}${(a / 1_000_000).toLocaleString('de-DE', { maximumFractionDigits: 2 })} Mio. €`
  }
  if (a >= 10_000) return `${sign}${Math.round(a / 1_000).toLocaleString('de-DE')} Tsd. €`
  return `${sign}${Math.round(a).toLocaleString('de-DE')} €`
}

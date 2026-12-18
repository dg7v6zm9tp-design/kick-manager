// Hilfen für Diagramme ohne React: Achsenwerte und kurze Beschriftungen.

/** Achsenbeschriftung für Geld, kurz: "250 Tsd.", "2,5 Mio." */
export function moneyTick(v: number): string {
  if (v === 0) return '0'
  if (v >= 1_000_000) return `${(v / 1_000_000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Mio.`
  if (v >= 1_000) return `${Math.round(v / 1_000).toLocaleString('de-DE')} Tsd.`
  return `${Math.round(v)}`
}

/** Runde Teilstriche: 3–5 Werte mit glattem Abstand */
export function niceTicks(lo: number, hi: number, count = 4): number[] {
  if (hi <= lo) hi = lo + 1
  const raw = (hi - lo) / count
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow
  const ticks: number[] = []
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.001; v += step) ticks.push(Math.round(v * 1000) / 1000)
  if (ticks[ticks.length - 1] < hi) ticks.push(ticks[ticks.length - 1] + step)
  return ticks
}

/** "2025/26" → "25/26" */
export function shortSeason(label: string): string {
  return label.replace(/^\d\d(\d\d)\/(\d\d)$/, '$1/$2')
}

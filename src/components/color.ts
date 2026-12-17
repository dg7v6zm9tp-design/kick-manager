// Farbhilfen für Vereinsfarben als Akzent auf dunklem Grund.
import type { Team } from '../types'

function luminance(hex: string): number {
  const h = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** Akzentfarbe, die auf dunklem Grund sichtbar ist */
export function accentOf(team: Team): string {
  const { primary, secondary } = team.colors
  if (luminance(primary) >= 0.06) return primary
  return luminance(secondary) >= 0.06 ? secondary : '#e7c63f'
}

/** Lesbare Textfarbe auf einer Hintergrundfarbe */
export function inkOn(hex: string): string {
  return luminance(hex) > 0.35 ? '#111111' : '#ffffff'
}

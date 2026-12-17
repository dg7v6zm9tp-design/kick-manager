// Bausteine für fiktive Vereinsnamen, Farben und Stadien.
import type { TeamColors } from '../types'

export const CLUB_PREFIXES = ['FC', 'SV', 'TSV', 'SC', 'VfB', 'SpVgg', 'FV', 'SK', 'ASV', 'Union'] as const

export const PLACE_STARTS = [
  'Wald', 'Roten', 'Silber', 'Kranich', 'Nebel', 'Eisen', 'Linden', 'Falken', 'Sonnen',
  'Moos', 'Hasel', 'Erlen', 'Distel', 'Ahorn', 'Weiden', 'Lerchen', 'Hirsch', 'Kiefern',
  'Tannen', 'Buchen', 'Eschen', 'Biber', 'Adler', 'Wolfs', 'Raben', 'Kalk', 'Mühl',
] as const

export const PLACE_ENDS = [
  'bach', 'fels', 'hain', 'au', 'see', 'berg', 'tal', 'feld', 'brück', 'heim', 'hausen',
  'wiesen', 'grund', 'burg', 'dorf', 'stett', 'kirchen', 'furt',
] as const

export const STADIUM_WORDS = ['Arena', 'Stadion', 'Sportpark', 'Kampfbahn', 'Waldstadion', 'Park']

export const CLUB_COLORS: TeamColors[] = [
  { primary: '#c8102e', secondary: '#ffffff' },
  { primary: '#1d4ed8', secondary: '#ffffff' },
  { primary: '#f5c518', secondary: '#111111' },
  { primary: '#111111', secondary: '#f4f4f4' },
  { primary: '#7c1d2e', secondary: '#f2d16b' },
  { primary: '#0f766e', secondary: '#ffffff' },
  { primary: '#ea580c', secondary: '#111111' },
  { primary: '#6d28d9', secondary: '#ffffff' },
  { primary: '#0c4a6e', secondary: '#7dd3fc' },
  { primary: '#be185d', secondary: '#ffffff' },
  { primary: '#e5e7eb', secondary: '#b91c1c' },
  { primary: '#78350f', secondary: '#fbbf24' },
  { primary: '#16a34a', secondary: '#ffffff' },
  { primary: '#0ea5e9', secondary: '#0b1b2b' },
]

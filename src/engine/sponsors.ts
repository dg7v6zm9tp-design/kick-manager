// Nebensponsoren: Neben dem Hauptsponsor (Trikotbrust) lassen sich sechs weitere
// Werbeflächen verkaufen – Stadionname, Banden, Ärmel, Ausrüster, Trainingsanzug
// und VIP-Logen. Jede Fläche steht für einen Anteil des Sponsorings (SIDE_SHARE),
// den ohne Vertrag die Liga pauschal zahlt. Ein Vertrag ersetzt diesen Anteil durch
// eigene Konditionen: mehr Geld, dafür feste Laufzeit (auch nach Auf- oder Abstieg),
// Bezahlung nach Zuschauern oder Auslastung, Fanartikel-Bonus oder Aufstiegsprämie.
// Den Stadionnamen zu verkaufen bringt am meisten, kostet aber Fanstimmung.
import type { GameState, SideDeal, SideSlot } from '../types'
import { expectedHomeCrowd, roundPerMatch } from './club'
import { shiftFans } from './fans'
import { activeSideDeals, book, mediaMoney, SIDE_SHARE } from './finance'
import { teamById, userLeague } from './query'
import { createRng, type Rng } from './rng'
import type { TransferResult } from './transfers'
import { formatMoney, roundMoney } from './value'

export const SIDE_ORDER: SideSlot[] = ['stadion', 'banden', 'aermel', 'ausruester', 'training', 'vip']

export const SIDE_SLOTS: Record<SideSlot, { label: string; text: string }> = {
  stadion: { label: 'Stadionname', text: 'Das Stadion trägt den Namen des Geldgebers – die meisten Einnahmen, aber die Fans mögen es nicht.' },
  banden: { label: 'Bandenwerbung', text: 'Bezahlt je Zuschauer eines Heimspiels – volle Ränge zahlen sich aus.' },
  aermel: { label: 'Ärmelsponsor', text: 'Fester Betrag je Saison, auf Wunsch mit Prämie für den Aufstieg.' },
  ausruester: { label: 'Ausrüster', text: 'Stellt Trikots und Ausrüstung und lässt den Fanartikel-Umsatz steigen.' },
  training: { label: 'Trainingsanzug', text: 'Kleiner fester Betrag für die Werbung auf der Trainingskleidung.' },
  vip: { label: 'VIP-Logen', text: 'Business-Club und Logen zahlen je Heimspiel – je voller das Stadion, desto mehr.' },
}

/** Ausgedachte Geldgeber: Profis bekommen Konzerne, Amateure Betriebe aus der Region */
const PRO_NAMES = [
  'Alpenbank',
  'Isarwerk Energie',
  'Südstern Versicherung',
  'Bergquell',
  'Donau Logistik',
  'Brennerwerk',
  'Weißblau Telekom',
  'Kronfeld Brauerei',
  'Hochland Baustoffe',
  'Lechtal Solar',
  'Nordlicht Reisen',
  'Rheinkraft',
  'Silberwald Pharma',
  'Mainhafen Bank',
  'Elbkurier',
  'Wendelstein Mobil',
  'Spreewerk Digital',
  'Fichtel Glas',
]
const KIT_BRANDS = ['Falkenlauf', 'Kraxl Sport', 'Nordflink', 'Torwerk', 'Sprintwerk', 'Adlerfeder']
const AMATEUR_TRADES = ['Autohaus', 'Bäckerei', 'Getränke', 'Elektro', 'Zimmerei', 'Metzgerei', 'Sanitär', 'Malerbetrieb', 'Gasthof', 'Steuerkanzlei', 'Optik', 'Fahrschule', 'Raiffeisen', 'Dachdecker']
const AMATEUR_NAMES = ['Brandl', 'Huber', 'Wimmer', 'Maier', 'Seidl', 'Gruber', 'Lechner', 'Hofer', 'Kerscher', 'Reiter', 'Stadler', 'Pichler', 'Bauer', 'Zollner']

/** Laufzeit und Wert (Faktor auf den Anteil) der zwei Angebote je Fläche */
const VARIANTS: Record<SideSlot, { seasons: number; value: number }[]> = {
  stadion: [
    { seasons: 3, value: 1.6 },
    { seasons: 5, value: 1.45 },
  ],
  banden: [
    { seasons: 1, value: 1.15 },
    { seasons: 2, value: 1.05 },
  ],
  aermel: [
    { seasons: 1, value: 1.15 },
    { seasons: 2, value: 0.95 },
  ],
  ausruester: [
    { seasons: 3, value: 0.85 },
    { seasons: 2, value: 1.15 },
  ],
  training: [
    { seasons: 1, value: 1.2 },
    { seasons: 3, value: 1.1 },
  ],
  vip: [
    { seasons: 1, value: 1.15 },
    { seasons: 2, value: 1.0 },
  ],
}

/** Wert einer Werbefläche über eine Saison, wenn die Liga pauschal zahlt */
export function slotValue(state: GameState, slot: SideSlot): number {
  const team = teamById(state, state.userTeamId)
  const league = userLeague(state)
  const rounds = Math.max(1, league.matchdays.length)
  return Math.round(mediaMoney(team, league.level, rounds) * SIDE_SHARE[slot]) * rounds
}

export function sideDealOf(state: GameState, slot: SideSlot): SideDeal | undefined {
  return activeSideDeals(state).find((d) => d.slot === slot)
}

function companyName(state: GameState, slot: SideSlot, rng: Rng, taken: Set<string>): string {
  const pro = userLeague(state).level <= 4
  for (let i = 0; i < 50; i++) {
    const n =
      slot === 'ausruester'
        ? pro || rng.chance(0.5)
          ? rng.pick(KIT_BRANDS)
          : `Sporthaus ${rng.pick(AMATEUR_NAMES)}`
        : pro
          ? rng.pick(PRO_NAMES)
          : `${rng.pick(AMATEUR_TRADES)} ${rng.pick(AMATEUR_NAMES)}`
    if (!taken.has(n)) {
      taken.add(n)
      return n
    }
  }
  return `${rng.pick(AMATEUR_TRADES)} ${state.nextId}`
}

/** Erwartete Heimspiele, Kulisse und Auslastung für die Angebote */
function homeOutlook(state: GameState): { homeGames: number; attendance: number; occupancy: number } {
  const crowd = expectedHomeCrowd(state)
  const rounds = Math.max(1, userLeague(state).matchdays.length)
  return { homeGames: Math.max(1, Math.ceil(rounds / 2)), attendance: Math.max(1, crowd.attendance), occupancy: Math.min(1, crowd.attendance / Math.max(1, crowd.capacity)) }
}

/** Ein Angebot für eine Werbefläche (Variante 0 oder 1) */
export function sideOffer(state: GameState, slot: SideSlot, variant: number, name: string, noise = 1): SideDeal {
  const v = VARIANTS[slot][variant]
  const season = slotValue(state, slot) * v.value * noise
  const deal: SideDeal = { slot, name, perSeason: 0, seasons: v.seasons }
  const out = homeOutlook(state)
  if (slot === 'banden') {
    deal.perFan = Math.max(0.01, Math.round((season / (out.attendance * out.homeGames)) * 100) / 100)
  } else if (slot === 'vip') {
    // Variante 1: 40 % fest, Rest je Heimspiel
    const fixed = variant === 1 ? 0.4 : 0
    deal.perSeason = roundPerMatch(season * fixed)
    deal.perHome = roundPerMatch((season * (1 - fixed)) / (out.homeGames * (0.5 + 0.5 * out.occupancy)))
  } else {
    deal.perSeason = roundPerMatch(season)
  }
  if (slot === 'aermel' && variant === 1) deal.promotionBonus = roundMoney(slotValue(state, slot) * 0.8)
  if (slot === 'ausruester') deal.shopBonus = variant === 0 ? 0.25 : 0.05
  if (slot === 'stadion') {
    const team = teamById(state, state.userTeamId)
    deal.fanMood = -(4 + (team.reputation >= 60 ? 3 : 0))
    deal.stadiumName = userLeague(state).level <= 4 ? `${name} Arena` : `${name} Sportpark`
  }
  return deal
}

/** Zwei Angebote für jede freie Werbefläche (eigener Zufall je Saison und Verein) */
export function createSideOffers(state: GameState): SideDeal[] {
  if (state.gameOver) return []
  const rng = createRng(`nebensponsor:${state.seed}:${state.season.number}:${state.userTeamId}`)
  const taken = new Set<string>([state.sponsor?.name ?? '', ...state.sponsorOffers.map((o) => o.name), ...activeSideDeals(state).map((d) => d.name)])
  const out: SideDeal[] = []
  for (const slot of SIDE_ORDER) {
    if (sideDealOf(state, slot)) continue
    for (let v = 0; v < VARIANTS[slot].length; v++) out.push(sideOffer(state, slot, v, companyName(state, slot, rng, taken), 0.94 + rng.random() * 0.12))
  }
  return out
}

/** Was ein Vertrag über eine Saison einbringt (Banden und VIP bei der erwarteten Kulisse) */
export function seasonValue(state: GameState, d: SideDeal): number {
  const out = homeOutlook(state)
  return Math.round(
    d.perSeason + (d.perFan ?? 0) * out.attendance * out.homeGames + (d.perHome ?? 0) * out.homeGames * (0.5 + 0.5 * out.occupancy),
  )
}

/** Vertrag mit einem Nebensponsor unterschreiben (Index in state.sideOffers) */
export function signSideDeal(prev: GameState, index: number): TransferResult {
  if (prev.gameOver) return { state: prev, outcome: 'fehler', message: 'Du bist ohne Verein.' }
  const offer = prev.sideOffers?.[index]
  if (!offer) return { state: prev, outcome: 'fehler', message: 'Dieses Angebot gibt es nicht.' }
  if (sideDealOf(prev, offer.slot)) return { state: prev, outcome: 'fehler', message: `Für ${SIDE_SLOTS[offer.slot].label} gibt es schon einen Vertrag.` }
  const state = structuredClone(prev)
  const deal: SideDeal = { ...offer, until: state.season.number + offer.seasons - 1 }
  const team = teamById(state, state.userTeamId)
  if (deal.stadiumName) {
    deal.formerName = team.stadium.name
    team.stadium.name = deal.stadiumName
  }
  state.sideDeals = [...(state.sideDeals ?? []).filter((d) => d.slot !== deal.slot), deal]
  state.sideOffers = (state.sideOffers ?? []).filter((o) => o.slot !== deal.slot)
  const label = SIDE_SLOTS[deal.slot].label
  const years = deal.seasons === 1 ? 'eine Saison' : `${deal.seasons} Saisons`
  let message = `${deal.name} ist neuer Partner (${label}) für ${years}.`
  if (deal.stadiumName) {
    message = `Aus dem ${deal.formerName} wird die ${deal.stadiumName} (${years}).`
    if (deal.fanMood) shiftFans(state, deal.fanMood, `Stadion umbenannt: ${deal.stadiumName}`)
    message += ' Viele Fans sind verärgert.'
  }
  state.news.push({ id: `n${state.nextId++}`, season: state.season.number, matchday: state.season.played, text: message, kind: 'vorstand' })
  return { state, outcome: 'angenommen', message }
}

/** Stadion bekommt seinen alten Namen zurück (Vertragsende oder Vereinswechsel) */
function restoreName(state: GameState, d: SideDeal): void {
  if (!d.stadiumName || !d.formerName) return
  const team = state.teams.find((t) => t.stadium.name === d.stadiumName)
  if (team) team.stadium.name = d.formerName
}

/**
 * Zur neuen Saison (verändert state): Abgelaufene Verträge enden, freie Flächen
 * bekommen neue Angebote. Liefert Meldungen.
 */
export function renewSideDeals(state: GameState): string[] {
  const news: string[] = []
  const keep: SideDeal[] = []
  for (const d of state.sideDeals ?? []) {
    if ((d.until ?? 0) >= state.season.number) {
      keep.push(d)
      continue
    }
    restoreName(state, d)
    news.push(
      d.stadiumName && d.formerName
        ? `Der Vertrag mit ${d.name} ist ausgelaufen – das Stadion heißt wieder ${d.formerName}.`
        : `Der Vertrag mit ${d.name} (${SIDE_SLOTS[d.slot].label}) ist ausgelaufen.`,
    )
  }
  state.sideDeals = keep
  state.sideOffers = createSideOffers(state)
  const free = SIDE_ORDER.filter((s) => !keep.some((d) => d.slot === s)).length
  if (free > 0 && !state.gameOver) news.push(`Für ${free === 1 ? 'eine freie Werbefläche' : `${free} freie Werbeflächen`} liegen Angebote vor (Verein → Sponsoren).`)
  return news
}

/** Vereinswechsel: Die Verträge gehören zum alten Verein */
export function leaveSideDeals(state: GameState): void {
  for (const d of state.sideDeals ?? []) restoreName(state, d)
  state.sideDeals = []
  state.sideOffers = []
}

/** Saisonende: Aufstiegsprämien der Ärmelsponsoren */
export function payPromotionBonus(state: GameState, promoted: boolean): string | null {
  if (!promoted || state.gameOver) return null
  const deals = activeSideDeals(state).filter((d) => (d.promotionBonus ?? 0) > 0)
  if (deals.length === 0) return null
  const rounds = userLeague(state).matchdays.length
  let sum = 0
  for (const d of deals) {
    sum += d.promotionBonus!
    book(state, state.userTeamId, d.promotionBonus!, 'sponsor', `Aufstiegsprämie ${d.name}`, rounds)
  }
  return `Aufstiegsprämie: ${deals.map((d) => d.name).join(', ')} zahlt ${formatMoney(sum)}.`
}

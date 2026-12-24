// Privatleben des Trainers: ein eigenes Konto (Gehalt, Prämien, Abfindungen),
// Immobilien mit Mieteinnahmen, Aktien erfundener Firmen mit Kursen je
// Spieltag und Dividenden zum Saisonende, dazu Luxusgüter. Eigene
// Zufallsquellen – der Spielverlauf bleibt davon unberührt.
import type { GameState, OwnedAsset, PrivateLife } from '../types'
import { LUXURY, PROPERTIES, STOCKS, type LuxuryDef, type PropertyDef, type StockDef } from '../data/private'
import { unlockAchievements } from './achievements'
import { userLeague } from './query'
import { createRng } from './rng'
import type { TransferResult } from './transfers'
import { formatMoney } from './value'

export const START_CASH = 20_000
/** Kaufnebenkosten bei Immobilien (Steuer, Notar, Makler) */
export const PROPERTY_FEES = 0.08
/** Maklerkosten beim Verkauf */
export const PROPERTY_SALE_FEES = 0.03
/** Ordergebühr an der Börse */
export const ORDER_FEE = 0.0025
export const MIN_ORDER_FEE = 5
const LOG_SIZE = 60

export type PrivateKind = 'gehalt' | 'praemie' | 'abfindung' | 'miete' | 'unterhalt' | 'dividende' | 'kauf' | 'verkauf'

export const PRIVATE_LABEL: Record<PrivateKind, string> = {
  gehalt: 'Gehalt',
  praemie: 'Prämien',
  abfindung: 'Abfindungen',
  miete: 'Mieteinnahmen',
  unterhalt: 'Unterhalt',
  dividende: 'Dividenden',
  kauf: 'Käufe',
  verkauf: 'Verkäufe',
}

const cents = (x: number) => Math.round(x * 100) / 100

export function propertyDef(id: string): PropertyDef {
  return PROPERTIES.find((p) => p.id === id)!
}
export function stockDef(id: string): StockDef {
  return STOCKS.find((s) => s.id === id)!
}
export function luxuryDef(id: string): LuxuryDef {
  return LUXURY.find((l) => l.id === id)!
}

export function defaultPrivate(from = 0): PrivateLife {
  return {
    historyFrom: from,
    cash: START_CASH,
    properties: [],
    luxury: [],
    shares: {},
    prices: Object.fromEntries(STOCKS.map((s) => [s.id, s.start])),
    priceHistory: Object.fromEntries(STOCKS.map((s) => [s.id, [s.start]])),
    wealthHistory: [START_CASH],
    log: [],
    seasonSums: {},
  }
}

/** Privatleben lesen (ältere Spielstände: Startwerte) */
export function privateOf(state: Pick<GameState, 'privateLife'> & { season?: Pick<GameState['season'], 'played'> }): PrivateLife {
  return state.privateLife ?? defaultPrivate(state.season?.played ?? 0)
}

export function ensurePrivate(state: GameState): PrivateLife {
  state.privateLife ??= defaultPrivate(state.season.played)
  return state.privateLife
}

export function priceOf(pl: PrivateLife, id: string): number {
  return pl.prices[id] ?? stockDef(id).start
}

export function stockValue(pl: PrivateLife): number {
  return Object.entries(pl.shares).reduce((s, [id, h]) => s + h.count * priceOf(pl, id), 0)
}

export interface Wealth {
  cash: number
  properties: number
  stocks: number
  luxury: number
  total: number
}

export function wealthOf(state: Pick<GameState, 'privateLife'>): Wealth {
  const pl = privateOf(state)
  const properties = pl.properties.reduce((s, a) => s + a.value, 0)
  const stocks = Math.round(stockValue(pl))
  const luxury = pl.luxury.reduce((s, a) => s + a.value, 0)
  return { cash: Math.round(pl.cash), properties, stocks, luxury, total: Math.round(pl.cash) + properties + stocks + luxury }
}

export function netWorth(state: Pick<GameState, 'privateLife'>): number {
  return wealthOf(state).total
}

/** Buchung aufs Privatkonto (verändert state). Laufende Zahlungen erscheinen nur in den Summen. */
export function addPrivate(state: GameState, amount: number, text: string, kind: PrivateKind, log = true): void {
  const pl = ensurePrivate(state)
  pl.cash = cents(pl.cash + amount)
  const sums = (pl.seasonSums ??= {})
  sums[kind] = cents((sums[kind] ?? 0) + amount)
  if (!log) return
  pl.log.push({ season: state.season.number, matchday: state.season.played, amount: cents(amount), text })
  if (pl.log.length > LOG_SIZE) pl.log.splice(0, pl.log.length - LOG_SIZE)
}

/** Laufende Einnahmen und Kosten je Saison: Mieten, Unterhalt von Immobilien und Luxus */
export function runningPerSeason(pl: PrivateLife): { rent: number; upkeep: number } {
  const rent = pl.properties.reduce((s, a) => s + propertyDef(a.id).rent, 0)
  const upkeep = pl.properties.reduce((s, a) => s + propertyDef(a.id).upkeep, 0) + pl.luxury.reduce((s, a) => s + luxuryDef(a.id).upkeep, 0)
  return { rent, upkeep }
}

/** Normalverteilte Zufallszahl aus der eigenen Quelle */
function normal(rand: () => number): number {
  const u = Math.max(1e-9, rand())
  const v = rand()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/** Kurse einen Schritt weiter (Anteil `share` einer Saison) */
function moveMarket(pl: PrivateLife, rand: () => number, share: number): void {
  for (const s of STOCKS) {
    const p = priceOf(pl, s.id)
    const r = (s.drift - (s.vol * s.vol) / 2) * share + s.vol * Math.sqrt(share) * normal(rand)
    pl.prices[s.id] = Math.max(0.5, cents(p * Math.exp(r)))
  }
}

/**
 * Nach jedem Spieltag: Gehalt, Mieten und Unterhalt anteilig, Kurse bewegen
 * sich, Vermögen wird mitgeschrieben (verändert state).
 */
export function privateMatchday(state: GameState, salary: number): void {
  const pl = ensurePrivate(state)
  const rounds = Math.max(1, userLeague(state).matchdays.length)
  if (salary > 0 && !state.gameOver) addPrivate(state, salary / rounds, 'Gehalt', 'gehalt', false)
  const run = runningPerSeason(pl)
  if (run.rent > 0) addPrivate(state, run.rent / rounds, 'Mieteinnahmen', 'miete', false)
  if (run.upkeep > 0) addPrivate(state, -run.upkeep / rounds, 'Unterhalt', 'unterhalt', false)
  const rng = createRng(`boerse:${state.seed}:${state.season.number}:${state.season.played}`)
  moveMarket(pl, () => rng.random(), 1 / rounds)
  for (const s of STOCKS) (pl.priceHistory[s.id] ??= []).push(pl.prices[s.id])
  pl.wealthHistory.push(netWorth(state))
}

/** Saisonende: Dividenden aufs Konto (verändert state) */
export function payDividends(state: GameState): string | null {
  const pl = privateOf(state)
  let sum = 0
  for (const [id, h] of Object.entries(pl.shares)) sum += h.count * priceOf(pl, id) * stockDef(id).dividend
  sum = cents(sum)
  if (sum <= 0) return null
  addPrivate(state, sum, 'Dividenden', 'dividende')
  return `Dividenden: ${formatMoney(Math.round(sum))} aufs Privatkonto.`
}

/**
 * Neue Saison: Immobilien und Luxusgüter ändern ihren Wert, die Börse
 * bewegt sich über den Sommer, Verläufe beginnen neu (verändert state).
 */
export function privateNewSeason(state: GameState): void {
  const pl = ensurePrivate(state)
  const rng = createRng(`privat:${state.seed}:${state.season.number}`)
  const rand = () => rng.random()
  for (const a of pl.properties) a.value = Math.max(1, Math.round(a.value * (1 + 0.025 + 0.04 * normal(rand)) / 100) * 100)
  for (const a of pl.luxury) {
    const d = luxuryDef(a.id)
    a.value = Math.max(0, Math.round(a.value * (1 + d.drift + 0.03 * normal(rand)) / 100) * 100)
  }
  moveMarket(pl, rand, 0.15)
  pl.priceHistory = Object.fromEntries(STOCKS.map((s) => [s.id, [pl.prices[s.id]]]))
  pl.seasonSums = {}
  pl.wealthHistory = [netWorth(state)]
  pl.historyFrom = 0
}

// ---------------------------------------------------------------- Kaufen und Verkaufen

function fail(prev: GameState, message: string): TransferResult {
  return { state: prev, outcome: 'fehler', message }
}

function done(state: GameState, message: string): TransferResult {
  unlockAchievements(state)
  return { state, outcome: 'angenommen', message }
}

export function propertyCost(def: Pick<PropertyDef, 'price'>): number {
  return Math.round(def.price * (1 + PROPERTY_FEES))
}

export function buyProperty(prev: GameState, id: string): TransferResult {
  const def = PROPERTIES.find((p) => p.id === id)
  if (!def) return fail(prev, 'Unbekannte Immobilie.')
  const cost = propertyCost(def)
  if (privateOf(prev).cash < cost) return fail(prev, `Dafür fehlen ${formatMoney(Math.ceil(cost - privateOf(prev).cash))} auf dem Privatkonto.`)
  const state = structuredClone(prev)
  const pl = ensurePrivate(state)
  const asset: OwnedAsset = { uid: `pa${state.nextId++}`, id, price: def.price, value: def.price, season: state.season.number }
  pl.properties.push(asset)
  addPrivate(state, -cost, `Kauf: ${def.name}`, 'kauf')
  pl.wealthHistory[pl.wealthHistory.length - 1] = netWorth(state)
  return done(state, `${def.name} gekauft für ${formatMoney(def.price)} (plus ${formatMoney(cost - def.price)} Nebenkosten).`)
}

export function sellProperty(prev: GameState, uid: string): TransferResult {
  const a = privateOf(prev).properties.find((x) => x.uid === uid)
  if (!a) return fail(prev, 'Diese Immobilie gehört dir nicht.')
  const state = structuredClone(prev)
  const pl = ensurePrivate(state)
  pl.properties = pl.properties.filter((x) => x.uid !== uid)
  const proceeds = Math.round(a.value * (1 - PROPERTY_SALE_FEES))
  addPrivate(state, proceeds, `Verkauf: ${propertyDef(a.id).name}`, 'verkauf')
  pl.wealthHistory[pl.wealthHistory.length - 1] = netWorth(state)
  return done(state, `${propertyDef(a.id).name} verkauft für ${formatMoney(proceeds)} (nach Maklerkosten).`)
}

export function orderFee(amount: number): number {
  return cents(Math.max(MIN_ORDER_FEE, amount * ORDER_FEE))
}

/** Höchstzahl an Aktien, die das Konto hergibt */
export function affordableShares(state: Pick<GameState, 'privateLife'>, id: string): number {
  const pl = privateOf(state)
  const price = priceOf(pl, id)
  let n = Math.floor(Math.max(0, pl.cash) / (price * (1 + ORDER_FEE)))
  while (n > 0 && n * price + orderFee(n * price) > pl.cash) n--
  return n
}

export function buyShares(prev: GameState, id: string, count: number): TransferResult {
  const def = STOCKS.find((s) => s.id === id)
  const n = Math.floor(count)
  if (!def || n <= 0) return fail(prev, 'Bitte eine Stückzahl angeben.')
  const pl0 = privateOf(prev)
  const amount = cents(n * priceOf(pl0, id))
  const fee = orderFee(amount)
  if (pl0.cash < amount + fee) return fail(prev, `Dafür fehlen ${formatMoney(Math.ceil(amount + fee - pl0.cash))} auf dem Privatkonto.`)
  const state = structuredClone(prev)
  const pl = ensurePrivate(state)
  const h = (pl.shares[id] ??= { count: 0, cost: 0 })
  h.count += n
  h.cost = cents(h.cost + amount + fee)
  addPrivate(state, -(amount + fee), `Kauf: ${n} × ${def.name}`, 'kauf')
  pl.wealthHistory[pl.wealthHistory.length - 1] = netWorth(state)
  return done(state, `${n} Aktien ${def.name} gekauft für ${formatMoney(Math.round(amount))} (Gebühr ${formatMoney(Math.round(fee))}).`)
}

export function sellShares(prev: GameState, id: string, count: number): TransferResult {
  const h0 = privateOf(prev).shares[id]
  const n = Math.min(Math.floor(count), h0?.count ?? 0)
  if (!h0 || n <= 0) return fail(prev, 'Davon besitzt du keine Aktien.')
  const state = structuredClone(prev)
  const pl = ensurePrivate(state)
  const h = pl.shares[id]
  const amount = cents(n * priceOf(pl, id))
  const fee = orderFee(amount)
  // Einstandswert anteilig ausbuchen
  h.cost = cents(h.cost * (1 - n / h.count))
  h.count -= n
  if (h.count === 0) delete pl.shares[id]
  addPrivate(state, amount - fee, `Verkauf: ${n} × ${stockDef(id).name}`, 'verkauf')
  pl.wealthHistory[pl.wealthHistory.length - 1] = netWorth(state)
  return done(state, `${n} Aktien ${stockDef(id).name} verkauft für ${formatMoney(Math.round(amount - fee))}.`)
}

export function buyLuxury(prev: GameState, id: string): TransferResult {
  const def = LUXURY.find((l) => l.id === id)
  if (!def) return fail(prev, 'Unbekannter Gegenstand.')
  if (privateOf(prev).cash < def.price) return fail(prev, `Dafür fehlen ${formatMoney(Math.ceil(def.price - privateOf(prev).cash))} auf dem Privatkonto.`)
  const state = structuredClone(prev)
  const pl = ensurePrivate(state)
  pl.luxury.push({ uid: `pl${state.nextId++}`, id, price: def.price, value: Math.round((def.price * def.resale) / 100) * 100, season: state.season.number })
  addPrivate(state, -def.price, `Kauf: ${def.name}`, 'kauf')
  pl.wealthHistory[pl.wealthHistory.length - 1] = netWorth(state)
  return done(state, `${def.name} gekauft für ${formatMoney(def.price)}.`)
}

export function sellLuxury(prev: GameState, uid: string): TransferResult {
  const a = privateOf(prev).luxury.find((x) => x.uid === uid)
  if (!a) return fail(prev, 'Das gehört dir nicht.')
  const state = structuredClone(prev)
  const pl = ensurePrivate(state)
  pl.luxury = pl.luxury.filter((x) => x.uid !== uid)
  addPrivate(state, a.value, `Verkauf: ${luxuryDef(a.id).name}`, 'verkauf')
  pl.wealthHistory[pl.wealthHistory.length - 1] = netWorth(state)
  return done(state, `${luxuryDef(a.id).name} verkauft für ${formatMoney(a.value)}.`)
}

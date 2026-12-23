// Geld und Regeln der Akademie: Förderverträge (schützen Talente ab 15 vor
// Abwerbung und Frust über wenig Spielzeit), Abwerbeversuche größerer Vereine
// im Sommer (mit Ausbildungsentschädigung), Weiterverkäufe von Eigengewächsen
// in nicht simulierten Ligen und der Zuschuss des Verbands ab der 3. Liga.
import type { GameState, Player, Team } from '../types'
import { academyLevel, academyRep, hasDept, repEffects } from './academy'
import { clubLevel, COMPENSATION_AGE, trainedSeasons, trainingCompensation } from './claims'
import { euroPool } from './euro'
import { book } from './finance'
import { leagueOf, playerName, teamById, userLeague } from './query'
import { createRng } from './rng'
import type { TransferResult } from './transfers'
import { formatMoney, roundMoney } from './value'
import { levelMean } from './world'
import { groupOfAge, isOwnYouthTeam, YOUTH_MAX_AGE, youthSquad } from './youth'

/** Förderverträge ab diesem Alter */
export const DEAL_AGE = 15
/** Abwerbung: Potenzial so weit über dem Niveau der eigenen Klasse macht Talente interessant */
export const POACH_MARGIN = 14
/** höchstens so viele Abgänge durch Abwerbung je Sommer */
export const POACH_MAX = 2
/** Zuschuss des Verbands je Stufe der Akademie (Anteil der Wirtschaftskraft), nur 1. bis 3. Liga */
export const SUBSIDY_RATES = [0, 0, 0.004, 0.008, 0.012]
export const SUBSIDY_MAX_LEVEL = 3
/** Weiterverkauf außerhalb der simulierten Ligen: Chance je Sommer */
export const RESALE_CHANCE = 0.2

// ---------------------------------------------------------------- Förderverträge

/** Förderung je Saison: nach Wirtschaftskraft und Potenzial; die Partnerschule macht sie günstiger */
export function youthDealPay(state: GameState, p: Pick<Player, 'potential'>): number {
  const club = teamById(state, state.userTeamId)
  const raw = club.economy * 0.00015 * (1 + Math.max(0, p.potential - 50) / 10) * (hasDept(state, 'schule') ? 0.7 : 1)
  return Math.max(300, raw < 20_000 ? Math.round(raw / 100) * 100 : roundMoney(raw))
}

/** Letzte Saison eines neuen Fördervertrags: die letzte U19-Saison */
export function youthDealUntil(state: Pick<GameState, 'season'>, p: Pick<Player, 'age'>): number {
  return state.season.number + Math.max(0, YOUTH_MAX_AGE - p.age)
}

export function youthDealBlocker(state: GameState, p: Player): string | null {
  if (state.gameOver) return 'Nur als Trainer eines Vereins möglich.'
  if (!isOwnYouthTeam(state, p.teamId)) return 'Nur für Talente der eigenen Akademie.'
  if (p.youthDeal) return null
  if (p.age < DEAL_AGE) return `Förderverträge gibt es ab ${DEAL_AGE} Jahren.`
  if (teamById(state, state.userTeamId).balance < youthDealPay(state, p)) return 'Dafür fehlt das Geld.'
  return null
}

/** Fördervertrag anbieten (die erste Saison wird sofort bezahlt) */
export function signYouthDeal(prev: GameState, playerId: string): TransferResult {
  const p0 = prev.players[playerId]
  if (!p0) return { state: prev, outcome: 'fehler', message: 'Spieler nicht gefunden.' }
  if (p0.youthDeal) return { state: prev, outcome: 'fehler', message: 'Er hat schon einen Fördervertrag.' }
  const blocker = youthDealBlocker(prev, p0)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const p = state.players[playerId]
  const pay = youthDealPay(state, p)
  p.youthDeal = { until: youthDealUntil(state, p), pay }
  book(state, state.userTeamId, -pay, 'akademie', `Fördervertrag ${playerName(p)}`)
  const seasons = p.youthDeal.until - state.season.number + 1
  return {
    state,
    outcome: 'angenommen',
    message: `${playerName(p)} unterschreibt einen Fördervertrag über ${seasons} ${seasons === 1 ? 'Saison' : 'Saisons'} (${formatMoney(pay)} je Saison).`,
  }
}

/** Fördervertrag auflösen (ohne Erstattung) */
export function cancelYouthDeal(prev: GameState, playerId: string): TransferResult {
  const p0 = prev.players[playerId]
  if (!p0?.youthDeal || !isOwnYouthTeam(prev, p0.teamId)) return { state: prev, outcome: 'fehler', message: 'Kein Fördervertrag vorhanden.' }
  const state = structuredClone(prev)
  delete state.players[playerId].youthDeal
  return { state, outcome: 'angenommen', message: `Der Fördervertrag mit ${playerName(p0)} ist aufgelöst.` }
}

/** Talente mit Fördervertrag */
export function dealHolders(state: GameState): Player[] {
  return youthSquad(state).filter((p) => p.youthDeal)
}

/** Neue Saison: Förderung für alle laufenden Verträge buchen, abgelaufene beenden (verändert state) */
export function payYouthDeals(state: GameState): string | null {
  if (state.gameOver) return null
  const holders = dealHolders(state)
  for (const p of holders) if (p.youthDeal!.until < state.season.number) delete p.youthDeal
  const active = holders.filter((p) => p.youthDeal)
  const sum = active.reduce((s, p) => s + p.youthDeal!.pay, 0)
  if (sum <= 0) return null
  const label = `${active.length} ${active.length === 1 ? 'Talent' : 'Talente'}`
  book(state, state.userTeamId, -sum, 'akademie', `Förderverträge (${label})`, 0)
  return `Förderverträge: ${formatMoney(sum)} für ${label} in dieser Saison.`
}

// ---------------------------------------------------------------- Abwerbung

/** Chance, dass ein größerer Verein das Talent im Sommer abwirbt (0 mit Fördervertrag) */
export function poachRisk(state: GameState, p: Player): number {
  if (p.youthDeal || !isOwnYouthTeam(state, p.teamId) || p.age < 14 || p.age >= YOUTH_MAX_AGE) return 0
  const threshold = levelMean(userLeague(state).level) + POACH_MARGIN
  const excess = p.potential - threshold
  if (excess <= 0) return 0
  const internat = hasDept(state, 'internat') ? 0.6 : 1
  return Math.min(0.4, excess * 0.04) * repEffects(academyRep(state)).snatch * internat
}

/** Ein Verein aus einer höheren Klasse (in der 1. Liga: ein größerer oder ein ausländischer) */
function poacherFor(state: GameState, rand: () => number): Team | undefined {
  const own = teamById(state, state.userTeamId)
  const level = userLeague(state).level
  const higher = state.teams.filter((t) => {
    if (t.youthOf || t.reserve || t.id === own.id || t.country) return false
    const l = leagueOf(state, t.id)
    return !!l && l.kind !== 'jugend' && l.level < level && l.level >= level - 3
  })
  const bigger =
    higher.length > 0
      ? higher
      : state.teams.filter((t) => !t.youthOf && !t.reserve && t.id !== own.id && !t.country && t.reputation > own.reputation + 5 && clubLevel(state, t.id) <= level)
  const pool = bigger.length > 0 ? bigger : euroPool(state).filter((t) => t.rating > own.rating)
  if (pool.length === 0) return undefined
  const best = [...pool].sort((a, b) => b.reputation - a.reputation || b.rating - a.rating).slice(0, 8)
  return best[Math.floor(rand() * best.length)]
}

/**
 * Sommer (vor der Entwicklung): Größere Vereine werben Talente ohne
 * Fördervertrag ab. Der Ausbildungsverein bekommt die Entschädigung.
 * Verändert state, gibt Meldungen zurück.
 */
export function poachYouth(state: GameState): string[] {
  if (state.gameOver) return []
  const rng = createRng(`abwerbung:${state.seed}:${state.season.number}:${state.userTeamId}`)
  const news: string[] = []
  const targets = youthSquad(state)
    .map((p) => ({ p, risk: poachRisk(state, p) }))
    .filter((x) => x.risk > 0)
    .sort((a, b) => b.risk - a.risk || b.p.potential - a.p.potential)
  for (const { p, risk } of targets) {
    if (news.length >= POACH_MAX) break
    if (!rng.chance(risk)) continue
    const club = poacherFor(state, () => rng.random())
    if (!club) break
    const comp = trainingCompensation(p.age, trainedSeasons(p, state.userTeamId), clubLevel(state, club.id))
    book(state, club.id, -comp, 'ablöse-aus', `Ausbildungsentschädigung ${playerName(p)}`)
    book(state, state.userTeamId, comp, 'akademie', `Ausbildungsentschädigung ${playerName(p)}`)
    news.push(
      `${playerName(p)} (${groupOfAge(p.age)}) wechselt ohne Fördervertrag in die Jugend von ${club.name}. Ausbildungsentschädigung: ${formatMoney(comp)}.`,
    )
    delete state.players[p.id]
    delete state.scouting[p.id]
  }
  return news
}

// ---------------------------------------------------------------- Weiterverkauf außerhalb der simulierten Ligen

/**
 * Sommer: Eigengewächse, die in eine nicht simulierte Liga verkauft wurden,
 * werden manchmal weiterverkauft. Der Ausbildungsverein erhält seine
 * Beteiligung (und bis 23 die Ausbildungsentschädigung). Verändert state.
 */
export function resellGraduates(state: GameState): string[] {
  const rng = createRng(`weiterverkauf:${state.seed}:${state.season.number}`)
  const news: string[] = []
  for (const [clubId, list] of Object.entries(state.graduates ?? {})) {
    if (!state.teams.some((t) => t.id === clubId)) continue
    for (const g of list) {
      if (!g.sold || !g.sellOn || g.resale || g.retired || state.players[g.id] || g.age > 30) continue
      if (!rng.chance(RESALE_CHANCE)) continue
      const ageFactor = g.age <= 24 ? 1.2 : g.age <= 27 ? 1 : 0.6
      const fee = roundMoney(g.sold.fee * (0.7 + rng.random() * 1.9) * ageFactor)
      const share = roundMoney(fee * g.sellOn)
      const comp = g.age <= COMPENSATION_AGE ? trainingCompensation(g.age, g.trained ?? 3, rng.int(1, 3)) : 0
      g.resale = { fee, season: state.season.number, share }
      delete g.sellOn
      const name = `${g.firstName} ${g.lastName}`
      book(state, clubId, share, 'akademie', `Weiterverkaufsbeteiligung ${name}`, 0)
      if (comp > 0) book(state, clubId, comp, 'akademie', `Ausbildungsentschädigung ${name}`, 0)
      if (clubId === state.userTeamId && !state.gameOver) {
        news.push(
          `Weiterverkauf: ${name} wechselt für ${formatMoney(fee)} den Verein – unsere Beteiligung: ${formatMoney(share)}${comp > 0 ? `, dazu ${formatMoney(comp)} Ausbildungsentschädigung` : ''}.`,
        )
      }
    }
  }
  return news
}

// ---------------------------------------------------------------- Zuschuss des Verbands

/** Zuschuss des Verbands für die Nachwuchsarbeit (nur 1. bis 3. Liga, ab dem Leistungszentrum) */
export function academySubsidy(state: GameState): number {
  if (userLeague(state).level > SUBSIDY_MAX_LEVEL) return 0
  const rate = SUBSIDY_RATES[academyLevel(state)] ?? 0
  return rate > 0 ? roundMoney(teamById(state, state.userTeamId).economy * rate) : 0
}

/** Neue Saison: Zuschuss buchen (verändert state) */
export function paySubsidy(state: GameState): string | null {
  if (state.gameOver) return null
  const amount = academySubsidy(state)
  if (amount <= 0) return null
  book(state, state.userTeamId, amount, 'akademie', 'Zuschuss des Verbands für die Nachwuchsarbeit', 0)
  return `Der Verband fördert die Nachwuchsarbeit mit ${formatMoney(amount)}.`
}

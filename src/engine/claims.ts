// Ansprüche des Ausbildungsvereins bei Transfers: Ausbildungsentschädigung
// (bis 23 Jahre, für jede Saison in der Akademie, nach der Spielklasse des
// aufnehmenden Vereins) und Weiterverkaufsbeteiligung (beim Verkauf eines
// Eigengewächses vereinbart, fällig beim nächsten Verkauf).
// Bewusst schlank (keine Jugend- oder Transfer-Module), damit transfers.ts es nutzen kann.
import type { GameState, Player } from '../types'
import { book } from './finance'
import { leagueOf, newsItem, playerName } from './query'
import { formatMoney, roundMoney } from './value'

/** Weiterverkaufsbeteiligung bei Eigengewächsen */
export const SELL_ON = 0.15
/** Ausbildungsentschädigung bis zu diesem Alter */
export const COMPENSATION_AGE = 23
/** Entschädigung je Ausbildungssaison nach Spielklasse des aufnehmenden Vereins (1. Liga zuerst) */
export const COMPENSATION_RATES = [90_000, 60_000, 30_000, 10_000, 5_000, 3_000, 1_500]
/** Saisons vor dem 16. Lebensjahr zählen höchstens so viel */
export const YOUNG_RATE = 10_000
/** ausgebildet wird von 12 bis 21 */
const TRAINING_AGES: [number, number] = [12, 21]

/** Spielklasse eines Vereins (ausländische Vereine wie die 1. Liga, sonst Regionalliga) */
export function clubLevel(state: Pick<GameState, 'leagues' | 'teams'>, teamId: string): number {
  const league = leagueOf(state, teamId)
  if (league && league.kind !== 'jugend') return league.level
  return state.teams.find((t) => t.id === teamId)?.country ? 1 : 4
}

export function compensationRate(level: number): number {
  return COMPENSATION_RATES[Math.max(0, Math.min(COMPENSATION_RATES.length - 1, level - 1))]
}

/** Ist das ein Jugendteam dieses Vereins (U15, U17, U19)? */
function isYouthOf(teamId: string, clubId: string): boolean {
  return /^y(15|17)?-/.test(teamId) && teamId.slice(teamId.indexOf('-') + 1) === clubId
}

/** Saisons in der Akademie eines Vereins laut Karrieredaten (die laufende zählt mit, solange er dort spielt) */
export function trainedSeasons(p: Pick<Player, 'career' | 'teamId'>, clubId: string): number {
  const seasons = new Set((p.career ?? []).filter((l) => isYouthOf(l[1], clubId)).map((l) => l[0]))
  const current = p.teamId && isYouthOf(p.teamId, clubId) ? 1 : 0
  return Math.max(1, seasons.size + current)
}

/**
 * Ausbildungsentschädigung: für jede Ausbildungssaison (bis 21) der Satz der
 * Spielklasse des aufnehmenden Vereins, vor dem 16. Lebensjahr höchstens 10.000 €.
 */
export function trainingCompensation(age: number, seasons: number, buyerLevel: number): number {
  if (age > COMPENSATION_AGE) return 0
  const rate = compensationRate(buyerLevel)
  // die Ausbildungssaisons liegen direkt vor dem Wechsel bzw. dem Aufrücken
  const last = Math.min(age, TRAINING_AGES[1])
  let sum = 0
  for (let i = 0; i < seasons; i++) {
    const a = last - i
    if (a < TRAINING_AGES[0]) break
    sum += a < 16 ? Math.min(rate, YOUNG_RATE) : rate
  }
  return roundMoney(sum)
}

export interface ClaimResult {
  sellOn?: number
  compensation?: number
}

/**
 * Bei einem Transfer (keine Leihe): Weiterverkaufsbeteiligung auszahlen bzw.
 * vereinbaren und die Ausbildungsentschädigung für ein Eigengewächs buchen.
 * Verändert state und den Spieler.
 */
export function settleClaims(state: GameState, p: Player, fromId: string | null, toId: string, fee: number): ClaimResult {
  const out: ClaimResult = {}
  const name = playerName(p)
  // 1. fällige Weiterverkaufsbeteiligung (der Verkäufer gibt einen Teil seiner Ablöse ab)
  if (p.sellOn && fee > 0 && fromId && fromId !== p.sellOn.teamId) {
    const share = roundMoney(fee * p.sellOn.pct)
    if (share > 0) {
      book(state, fromId, -share, 'ablöse-aus', `Weiterverkaufsbeteiligung ${name}`)
      book(state, p.sellOn.teamId, share, 'akademie', `Weiterverkaufsbeteiligung ${name}`)
      const g = state.graduates?.[p.sellOn.teamId]?.find((x) => x.id === p.id)
      if (g) {
        g.resale = { fee, season: state.season.number, share }
        delete g.sellOn
      }
      out.sellOn = share
      if (p.sellOn.teamId === state.userTeamId && !state.gameOver) {
        state.news.push(newsItem(state, `Weiterverkauf: ${name} wechselt für ${formatMoney(fee)} – ${Math.round(p.sellOn.pct * 100)} % davon (${formatMoney(share)}) gehen an uns.`, 'transfer'))
      }
    }
    delete p.sellOn
  }
  // 2. Ausbildungsentschädigung: der aufnehmende Verein zahlt dem Ausbildungsverein
  const school = p.homegrown
  if (school && fromId && fromId !== school && toId !== school && p.age <= COMPENSATION_AGE) {
    const g = state.graduates?.[school]?.find((x) => x.id === p.id)
    const comp = trainingCompensation(p.age, g?.trained ?? trainedSeasons(p, school), clubLevel(state, toId))
    if (comp > 0) {
      book(state, toId, -comp, 'ablöse-aus', `Ausbildungsentschädigung ${name}`)
      book(state, school, comp, 'akademie', `Ausbildungsentschädigung ${name}`)
      out.compensation = comp
      if (school === state.userTeamId && !state.gameOver) {
        state.news.push(newsItem(state, `Ausbildungsentschädigung: Für den Wechsel von ${name} erhalten wir ${formatMoney(comp)}.`, 'transfer'))
      }
    }
  }
  // 3. Verkauf durch den Ausbildungsverein: Beteiligung am nächsten Verkauf vereinbaren
  if (school && fromId === school && fee > 0 && toId !== school) {
    p.sellOn = { teamId: school, pct: SELL_ON }
    const g = state.graduates?.[school]?.find((x) => x.id === p.id)
    if (g) g.sellOn = SELL_ON
  }
  return out
}

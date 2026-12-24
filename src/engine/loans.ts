// Leihgeschäfte bis zum Saisonende. Eigene Spieler lassen sich an Vereine
// verleihen, bei denen sie spielen (Spielpraxis hilft der Entwicklung); der
// ausleihende Verein zahlt Gehalt und eine kleine Leihgebühr. Spieler anderer
// Vereine der eigenen Liga lassen sich ausleihen, auf Wunsch mit Kaufoption.
// Zur neuen Saison kehren alle Leihspieler zurück – außer die Kaufoption wurde gezogen.
import type { GameState, Loan, Player } from '../types'
import { aiLineup } from './ai'
import { book } from './finance'
import { planBlocker } from './etat'
import { autoLineup, repairLineup } from './lineup'
import { MORALE_DEFAULT, NEW_SIGNING } from './morale'
import { leagueById, newsItem, playerName, squadOf, teamById, userLeague } from './query'
import { hashSeed } from './rng'
import { askingPrice, isDetailed, MAX_SQUAD, MIN_SQUAD, newSalary, nextShirt, preSigned, recordTransfer, transferWindow, type TransferResult } from './transfers'
import { careerLine } from './stats'
import { roundMoney } from './value'
import { teamRating } from './world'
import { signingRule } from './scenariorules'

/** Leihgebühr beim Ausleihen: Anteil des Marktwerts für eine ganze Saison */
export const LOAN_FEE_SHARE = 0.08
/** Mit Kaufoption kostet die Leihe so viel mehr */
export const OPTION_FEE_FACTOR = 1.5
/** Kaufoption: Marktwert beim Abschluss mal diesem Faktor (mindestens die Forderung) */
export const OPTION_FACTOR = 1.15
/** Leihgebühr beim Verleihen (Anteil des Marktwerts für eine ganze Saison) */
export const LEND_FEE_SHARE = 0.04
export const MAX_LOANS_IN = 3
export const MAX_LOANS_OUT = 5
/** So viele Vereine melden sich für einen Leihspieler */
export const LEND_TARGETS = 3

const fail = (state: GameState, message: string): TransferResult => ({ state, outcome: 'fehler', message })

/** Anteil der Saison, der noch zu spielen ist */
function remaining(state: GameState): number {
  const total = userLeague(state).matchdays.length
  return total > 0 ? Math.max(0, (total - state.season.played) / total) : 1
}

export function isLoaned(p: Pick<Player, 'loan'>): boolean {
  return !!p.loan
}

/** Eigene Spieler, die gerade verliehen sind */
export function loanedOut(state: Pick<GameState, 'players' | 'userTeamId'>): Player[] {
  return Object.values(state.players).filter((p) => p.loan?.fromId === state.userTeamId && p.teamId !== state.userTeamId)
}

/** Ausgeliehene Spieler im eigenen Kader */
export function loanedIn(state: Pick<GameState, 'players' | 'userTeamId'>): Player[] {
  return Object.values(state.players).filter((p) => p.loan && p.teamId === state.userTeamId && p.loan.fromId !== state.userTeamId)
}

function refreshLineup(state: GameState, teamId: string | null): void {
  if (!teamId || !isDetailed(state, teamId)) return
  const team = teamById(state, teamId)
  const squad = squadOf(state, teamId)
  team.lineup = teamId === state.userTeamId ? repairLineup(team.lineup, team.tactics.formation, squad) : aiLineup(squad, team.tactics).lineup
}

/** Spieler wechselt für die Leihe bzw. zurück (ohne neuen Vertrag) */
function shift(state: GameState, p: Player, toId: string): void {
  const fromId = p.teamId
  p.teamId = toId
  delete p.u23
  p.shirt = nextShirt(state, toId, p.position)
  p.yellowCount = 0
  delete p.wantsOut
  if (toId === state.userTeamId) p.morale = p.loan && p.loan.fromId !== toId ? NEW_SIGNING : (p.morale ?? MORALE_DEFAULT)
  state.contractTalks = state.contractTalks.filter((t) => t.playerId !== p.id)
  state.promises = state.promises.filter((pr) => pr.playerId !== p.id)
  for (const o of state.offers) if (o.playerId === p.id && o.status === 'offen') o.status = 'abgelaufen'
  state.negotiations = state.negotiations.filter((n) => n.playerId !== p.id)
  refreshLineup(state, fromId)
  refreshLineup(state, toId)
}

// ---------------------------------------------------------------- Ausleihen

export interface LoanInTerms {
  fee: number
  /** Leihgebühr mit Kaufoption */
  feeWithOption: number
  option: number
}

/** Bedingungen für das Ausleihen eines Spielers */
export function loanInTerms(state: GameState, p: Player): LoanInTerms {
  const fee = roundMoney(Math.max(500, p.marketValue * LOAN_FEE_SHARE * remaining(state)))
  // Die Kaufoption liegt nie unter der aktuellen Forderung des Vereins
  const option = roundMoney(Math.max(p.marketValue * OPTION_FACTOR, askingPrice(state, p) ?? 0))
  return { fee, feeWithOption: roundMoney(fee * OPTION_FEE_FACTOR), option }
}

/** Warum der Spieler nicht ausgeliehen werden kann (oder null) */
export function loanInBlocker(state: GameState, p: Player, withOption = false): string | null {
  if (!transferWindow(state).open) return 'Das Transferfenster ist geschlossen.'
  const rule = signingRule(state)
  if (rule) return rule
  if (!p.teamId || p.teamId === state.userTeamId) return 'Ausleihen geht nur bei anderen Vereinen.'
  if (p.loan) return 'Der Spieler ist selbst nur ausgeliehen.'
  if (preSigned(state, p.id)) return 'Er hat bereits einen Vorabvertrag für die neue Saison unterschrieben.'
  const owner = teamById(state, p.teamId)
  if (owner.youthOf || !isDetailed(state, p.teamId)) return 'Der Verein verleiht den Spieler nicht.'
  if (squadOf(state, p.teamId).length <= MIN_SQUAD) return 'Der Verein hat zu wenige Spieler und verleiht nicht.'
  if (autoLineup(squadOf(state, p.teamId), owner.tactics.formation).includes(p.id)) return 'Stammspieler verleiht der Verein nicht.'
  if (loanedIn(state).length >= MAX_LOANS_IN) return `Höchstens ${MAX_LOANS_IN} Leihspieler gleichzeitig.`
  if (squadOf(state, state.userTeamId).length >= MAX_SQUAD) return `Dein Kader ist voll (max. ${MAX_SQUAD} Spieler).`
  const user = teamById(state, state.userTeamId)
  const terms = loanInTerms(state, p)
  const fee = withOption ? terms.feeWithOption : terms.fee
  if (fee > user.balance) return 'Dafür reicht dein Kontostand nicht.'
  // Leihspieler kosten nur bis Saisonende Gehalt
  return planBlocker(state, { pay: fee, salaryNow: p.salary })
}

/** Spieler bis zum Saisonende ausleihen; du zahlst Leihgebühr und Gehalt */
export function loanIn(prev: GameState, playerId: string, withOption = false): TransferResult {
  const p0 = prev.players[playerId]
  if (!p0) return fail(prev, 'Spieler nicht gefunden.')
  const blocker = loanInBlocker(prev, p0, withOption)
  if (blocker) return fail(prev, blocker)
  const state = structuredClone(prev)
  const p = state.players[playerId]
  const terms = loanInTerms(state, p)
  const fee = withOption ? terms.feeWithOption : terms.fee
  const fromId = p.teamId!
  book(state, state.userTeamId, -fee, 'ablöse-aus', `Leihgebühr ${playerName(p)}`)
  book(state, fromId, fee, 'ablöse-ein', `Leihgebühr ${playerName(p)}`)
  const loan: Loan = { fromId, fee, season: state.season.number, matchday: state.season.played }
  if (withOption) loan.option = terms.option
  p.loan = loan
  recordTransfer(state, p, fromId, state.userTeamId, fee, false, true)
  shift(state, p, state.userTeamId)
  const opt = withOption ? ` Kaufoption: ${roundMoney(terms.option).toLocaleString('de-DE')} €.` : ''
  return { state, outcome: 'angenommen', message: `${playerName(p)} kommt bis zum Saisonende auf Leihbasis.${opt}` }
}

/** Kaufoption ziehen: Der Leihspieler wird fest verpflichtet */
export function optionBlocker(state: GameState, p: Player): string | null {
  if (!p.loan || p.teamId !== state.userTeamId || p.loan.fromId === state.userTeamId) return 'Kein Leihspieler deines Vereins.'
  if (p.loan.option === undefined) return 'Die Leihe hat keine Kaufoption.'
  if (state.gameOver) return 'Du bist ohne Verein.'
  if (p.loan.option > teamById(state, state.userTeamId).balance) return 'Dafür reicht dein Kontostand nicht.'
  // Mit der Kaufoption bekommt er einen neuen Vertrag über drei Saisons
  const salary = newSalary(p)
  return planBlocker(state, { pay: p.loan.option, salaryNow: salary - p.salary, salaryNext: salary })
}

export function exerciseOption(prev: GameState, playerId: string): TransferResult {
  const p0 = prev.players[playerId]
  if (!p0) return fail(prev, 'Spieler nicht gefunden.')
  const blocker = optionBlocker(prev, p0)
  if (blocker) return fail(prev, blocker)
  const state = structuredClone(prev)
  const p = state.players[playerId]
  const { fromId, option } = p.loan!
  book(state, state.userTeamId, -option!, 'ablöse-aus', `Kaufoption ${playerName(p)}`)
  if (state.teams.some((t) => t.id === fromId)) book(state, fromId, option!, 'ablöse-ein', `Kaufoption ${playerName(p)}`)
  recordTransfer(state, p, fromId, state.userTeamId, option!)
  delete p.loan
  p.salary = newSalary(p)
  p.contractYears = 3
  return { state, outcome: 'angenommen', message: `Kaufoption gezogen: ${playerName(p)} unterschreibt für 3 Jahre.` }
}

// ---------------------------------------------------------------- Verleihen

export interface LendTarget {
  teamId: string
  level: number
  /** voraussichtliche Rolle beim ausleihenden Verein */
  role: 'Stammspieler' | 'Rotation'
  fee: number
}

/**
 * Vereine, die den Spieler gern ausleihen: gleiche oder tiefere Klasse, in der
 * er mindestens Rotationsspieler wäre. Fest je Spieler und Saison.
 */
export function lendTargets(state: GameState, p: Player): LendTarget[] {
  const own = userLeague(state)
  const fee = roundMoney(Math.max(0, p.marketValue * LEND_FEE_SHARE * remaining(state)))
  const candidates: (LendTarget & { gap: number })[] = []
  for (const t of state.teams) {
    if (t.id === state.userTeamId || t.youthOf || t.country) continue
    const l = leagueById(state, t.leagueId)
    if (!l || l.kind !== 'liga' || l.level < own.level || l.level > own.level + 2) continue
    if (isDetailed(state, t.id) && squadOf(state, t.id).length >= MAX_SQUAD) continue
    const rating = teamRating(state, t.id)
    const gap = p.strength - rating
    if (gap < -3 || gap > 8) continue
    candidates.push({ teamId: t.id, level: l.level, role: gap >= 1 ? 'Stammspieler' : 'Rotation', fee: l.level === own.level ? fee : roundMoney(fee / 2), gap })
  }
  // erst die, bei denen er spielt, dann nah an seiner Stärke; feste Reihenfolge je Spieler
  const key = (teamId: string) => hashSeed(`${p.id}:${teamId}`)
  return candidates
    .sort((a, b) => (a.role === b.role ? 0 : a.role === 'Stammspieler' ? -1 : 1) || Math.abs(a.gap - 3) - Math.abs(b.gap - 3) || key(a.teamId) - key(b.teamId))
    .slice(0, LEND_TARGETS)
    .map(({ gap: _gap, ...t }) => t)
}

export function lendBlocker(state: GameState, p: Player): string | null {
  if (!transferWindow(state).open) return 'Das Transferfenster ist geschlossen.'
  if (p.teamId !== state.userTeamId) return 'Nur eigene Spieler lassen sich verleihen.'
  if (p.loan) return 'Leihspieler lassen sich nicht weiterverleihen.'
  if (preSigned(state, p.id)) return 'Er wechselt im Sommer per Vorabvertrag.'
  if (squadOf(state, state.userTeamId).length <= MIN_SQUAD) return `Dein Kader braucht mindestens ${MIN_SQUAD} Spieler.`
  if (loanedOut(state).length >= MAX_LOANS_OUT) return `Höchstens ${MAX_LOANS_OUT} Spieler gleichzeitig verliehen.`
  if (p.position === 'TW' && squadOf(state, state.userTeamId).filter((x) => x.position === 'TW').length <= 2) return 'Du brauchst mindestens zwei Torhüter.'
  return null
}

/** Eigenen Spieler bis zum Saisonende verleihen; der Verein zahlt Gehalt und Leihgebühr */
export function lendPlayer(prev: GameState, playerId: string, teamId: string): TransferResult {
  const p0 = prev.players[playerId]
  if (!p0) return fail(prev, 'Spieler nicht gefunden.')
  const blocker = lendBlocker(prev, p0)
  if (blocker) return fail(prev, blocker)
  const target = lendTargets(prev, p0).find((t) => t.teamId === teamId)
  if (!target) return fail(prev, 'Dieser Verein möchte den Spieler nicht ausleihen.')
  const state = structuredClone(prev)
  const p = state.players[playerId]
  if (target.fee > 0) {
    book(state, state.userTeamId, target.fee, 'ablöse-ein', `Leihgebühr ${playerName(p)}`)
    book(state, teamId, -target.fee, 'ablöse-aus', `Leihgebühr ${playerName(p)}`)
  }
  p.loan = { fromId: state.userTeamId, fee: target.fee, season: state.season.number, matchday: state.season.played }
  recordTransfer(state, p, state.userTeamId, teamId, target.fee, false, true)
  shift(state, p, teamId)
  delete p.morale
  const team = teamById(state, teamId)
  return { state, outcome: 'angenommen', message: `${playerName(p)} wechselt bis zum Saisonende auf Leihbasis zu ${team.name} (${target.role}).` }
}

// ---------------------------------------------------------------- Saisonwechsel

/** Einsätze für Leihspieler bei Vereinen ohne Spielerdaten (dort wird nicht einzeln gespielt) */
function creditPractice(state: GameState, p: Player): void {
  if (!p.teamId || isDetailed(state, p.teamId)) return
  const league = leagueById(state, teamById(state, p.teamId).leagueId)
  const rounds = league?.matchdays.length ?? 30
  const share = p.loan && p.loan.season === state.season.number ? 1 - p.loan.matchday / Math.max(1, userLeague(state).matchdays.length) : 1
  const gap = p.strength - teamRating(state, p.teamId)
  const rate = gap >= 1 ? 0.8 : gap >= -3 ? 0.45 : 0.15
  p.stats.apps = Math.max(p.stats.apps, Math.round(rounds * share * rate))
}

export type LoanRole = 'Stammspieler' | 'Rotation' | 'Ergänzungsspieler'

/** Leihbericht: (geschätzte) Einsätze beim ausleihenden Verein und Rolle */
export function loanReport(state: GameState, p: Player): { apps: number; role: LoanRole; estimated: boolean } | null {
  if (!p.loan || !p.teamId) return null
  const team = state.teams.find((t) => t.id === p.teamId)
  const league = team ? leagueById(state, team.leagueId) : undefined
  if (!team || !league) return null
  const since = p.loan.season === state.season.number ? p.loan.matchday : 0
  const played = Math.max(0, state.season.played - since)
  const total = Math.max(1, userLeague(state).matchdays.length)
  // Spiele des ausleihenden Vereins seit Leihbeginn (andere Ligen laufen im gleichen Verhältnis mit)
  const games = Math.round((played / total) * league.matchdays.length)
  if (isDetailed(state, p.teamId)) {
    const share = games > 0 ? p.stats.apps / games : 0
    return { apps: p.stats.apps, role: share >= 0.6 ? 'Stammspieler' : share >= 0.3 ? 'Rotation' : 'Ergänzungsspieler', estimated: false }
  }
  const gap = p.strength - teamRating(state, p.teamId)
  const rate = gap >= 1 ? 0.8 : gap >= -3 ? 0.45 : 0.15
  return { apps: Math.round(games * rate), role: rate >= 0.8 ? 'Stammspieler' : rate >= 0.45 ? 'Rotation' : 'Ergänzungsspieler', estimated: true }
}

/** Leihberichte für junge eigene Leihspieler (bis 23), z. B. zur Winterpause */
export function loanReports(state: GameState): string[] {
  return loanedOut(state)
    .filter((p) => p.age <= 23)
    .map((p) => {
      const r = loanReport(state, p)
      if (!r) return null
      const club = teamById(state, p.teamId!).name
      const apps = `${r.estimated ? 'etwa ' : ''}${r.apps} ${r.apps === 1 ? 'Einsatz' : 'Einsätze'}`
      return `Leihbericht: ${playerName(p)} bei ${club} – ${r.role}, ${apps}.${r.role === 'Ergänzungsspieler' ? ' Er kommt kaum zum Zug – im Sommer bringt ihm die Leihe wenig.' : ''}`
    })
    .filter((x): x is string => !!x)
}

export interface LoanReturn {
  /** Meldungen für den eigenen Verein */
  news: string[]
  /** Einsätze während der Leihe (für die Entwicklung im Sommer) */
  practice: Map<string, number>
}

/**
 * Zur neuen Saison: Alle Leihspieler kehren zu ihrem Stammverein zurück. Die
 * Saisonstatistik der Leihe wandert dabei in die Karrieredaten des
 * ausleihenden Vereins; die Einsätze kommen zurück für die Entwicklung.
 */
export function endLoans(state: GameState): LoanReturn {
  const news: string[] = []
  const practice = new Map<string, number>()
  for (const p of Object.values(state.players)) {
    if (!p.loan) continue
    const { fromId } = p.loan
    creditPractice(state, p)
    if (p.stats.apps > 0 && p.teamId) {
      ;(p.career ??= []).push(careerLine(state.season.number, p.teamId, p.stats))
      practice.set(p.id, p.stats.apps)
    }
    const apps = p.stats.apps
    p.stats = { apps: 0, goals: 0, assists: 0, yellow: 0, red: 0 }
    const ownBack = fromId === state.userTeamId
    const ownLeaves = p.teamId === state.userTeamId
    const borrower = p.teamId ? state.teams.find((t) => t.id === p.teamId) : undefined
    delete p.loan
    if (!state.teams.some((t) => t.id === fromId)) {
      p.teamId = null
      delete p.releaseClause
      continue
    }
    shift(state, p, fromId)
    if (ownBack) {
      p.morale = MORALE_DEFAULT
      news.push(`${playerName(p)} kehrt von der Leihe${borrower ? ` bei ${borrower.name}` : ''} zurück (${apps} ${apps === 1 ? 'Einsatz' : 'Einsätze'}).`)
    } else if (ownLeaves) {
      delete p.morale
      news.push(`Die Leihe von ${playerName(p)} ist beendet – er kehrt zu ${teamById(state, fromId).name} zurück.`)
    }
  }
  return { news, practice }
}

/** Saisonende: Erinnerung an offene Kaufoptionen */
export function loanReminders(state: GameState): void {
  for (const p of loanedIn(state)) {
    if (p.loan?.option === undefined) continue
    state.news.push(newsItem(state, `Kaufoption für ${playerName(p)}: ${p.loan.option.toLocaleString('de-DE')} € – nur bis zum Start der neuen Saison, danach kehrt er zurück.`, 'transfer'))
  }
}

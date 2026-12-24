// Transfermarkt: Kaufen, Verkaufen, Gegenangebote, KI-Angebote, Transferfenster.
import type { ContractTalk, GameState, IncomingOffer, Player, TransferRecord } from '../types'
import { aiLineup } from './ai'
import { fansOnTransfer } from './fans'
import { noteGraduateSale } from './graduates'
import { settleClaims } from './claims'
import { book } from './finance'
import { extensionChange, planBlocker } from './etat'
import { autoLineup, repairLineup } from './lineup'
import { changeMorale, moraleOf, MORALE_DEFAULT, NEW_SIGNING } from './morale'
import { createRng, hashSeed, type Rng } from './rng'
import { leagueById, playerName, squadOf, teamById, userLeague, winterBreak } from './query'
import { formatMoney, roundMoney, roundSalary, salaryFor } from './value'
import { signingRule } from './scenariorules'

export const MIN_SQUAD = 18
export const MAX_SQUAD = 30
export const MAX_FAILED_BIDS = 3

export interface WindowInfo {
  open: boolean
  label: string
}

/** Transferfenster: vor Saisonstart und in der Winterpause */
export function transferWindow(state: GameState): WindowInfo {
  if (state.seasonEnded) return { open: false, label: 'Saison beendet – das Fenster öffnet mit der neuen Saison.' }
  if (state.gameOver) return { open: false, label: 'Du bist derzeit ohne Verein.' }
  const wb = winterBreak(state)
  if (state.season.played === 0) return { open: true, label: 'Sommer-Transferfenster: schließt mit dem 1. Spieltag.' }
  if (state.season.played === wb) return { open: true, label: `Winter-Transferfenster: schließt mit dem ${wb + 1}. Spieltag.` }
  if (state.season.played < wb) return { open: false, label: `Geschlossen – öffnet in der Winterpause nach dem ${wb}. Spieltag.` }
  return { open: false, label: 'Geschlossen – öffnet wieder vor der nächsten Saison.' }
}

/** Ist der Spieler Stammspieler seines Vereins? */
function isKeyPlayer(state: GameState, p: Player): boolean {
  if (!p.teamId) return false
  const squad = squadOf(state, p.teamId)
  const best = autoLineup(squad, teamById(state, p.teamId).tactics.formation)
  return best.includes(p.id)
}

/** Verhandlungslaune des Vereins: fester Faktor je Spieler und Saison */
function mood(state: GameState, p: Player): number {
  return 0.95 + (hashSeed(`${state.seed}:${state.season.number}:${p.id}`) % 1000) / 1000 * 0.15
}

/**
 * Forderung des abgebenden Vereins in Euro.
 * null = unverkäuflich (Kader zu klein). Vereinslose kosten keine Ablöse.
 */
export function askingPrice(state: GameState, p: Player): number | null {
  if (p.teamId === null) return 0
  if (p.teamId === state.userTeamId || p.loan) return null
  // Jugendspieler sind nicht zu haben
  if (state.teams.find((t) => t.id === p.teamId)?.youthOf) return null
  if (squadOf(state, p.teamId).length <= MIN_SQUAD) return null
  const importance = isKeyPlayer(state, p) ? 1.35 : 1.05
  const contract = [0.75, 0.88, 1, 1.1, 1.16][Math.min(4, p.contractYears)]
  const talent = p.age <= 22 && p.potential - p.strength >= 8 ? 1.1 : 1
  return roundMoney(p.marketValue * importance * contract * talent * mood(state, p))
}

/** Handgeld für vereinslose Spieler */
export function signingFee(p: Player): number {
  return roundMoney(Math.max(500, p.marketValue * 0.15))
}

/**
 * Gehalt im neuen Vertrag: Marktgehalt plus 10 %, nie weniger als bisher.
 * Jede Saison Abstand zur Wunschlaufzeit kostet 6 % Aufschlag.
 */
export function newSalary(p: Player, years?: number): number {
  const base = Math.max(p.salary, roundSalary(salaryFor(p.strength, p.age) * 1.1))
  const factor = years === undefined ? 1 : lengthFactor(years, signingWish(p))
  return factor === 1 ? base : roundSalary(base * factor)
}

/** Prüft, ob der eigene Verein den Spieler holen darf. Fehlermeldung oder null. */
export function buyBlocker(state: GameState, p: Player, cost: number, years?: number): string | null {
  if (!transferWindow(state).open) return 'Das Transferfenster ist geschlossen.'
  if (p.teamId === state.userTeamId) return 'Der Spieler gehört bereits zu deinem Kader.'
  const rule = signingRule(state)
  if (rule) return rule
  if (p.loan) return 'Leihspieler sind nicht zu verkaufen.'
  const pre = preSigned(state, p.id)
  if (pre) return `${playerName(p)} hat bereits einen Vorabvertrag bei ${teamById(state, pre.toId).name} unterschrieben.`
  if (squadOf(state, state.userTeamId).length >= MAX_SQUAD) return `Dein Kader ist voll (max. ${MAX_SQUAD} Spieler).`
  const user = teamById(state, state.userTeamId)
  if (cost > user.balance) return 'Dafür reicht dein Kontostand nicht.'
  if (years !== undefined && !signingYears(p).includes(years)) return 'Diese Vertragslaufzeit ist nicht möglich.'
  const salary = newSalary(p, years)
  const plan = planBlocker(state, { pay: cost, salaryNow: salary, salaryNext: salary })
  if (plan) return plan
  if (p.teamId && squadOf(state, p.teamId).length <= MIN_SQUAD) return 'Der Verein hat zu wenige Spieler und verkauft nicht.'
  return null
}

export function nextShirt(state: GameState, teamId: string, pos: Player['position']): number {
  const used = new Set(squadOf(state, teamId).map((p) => p.shirt))
  const preferred = pos === 'TW' ? [1, 12, 22, 30, 33] : []
  for (const n of preferred) if (!used.has(n)) return n
  for (let n = 2; n < 100; n++) if (!used.has(n) && !(pos !== 'TW' && [1, 12, 22].includes(n))) return n
  return 99
}

/** Vorabvertrag eines Spielers (gelesen ohne Import, precontract.ts baut auf diesem Modul auf) */
export function preSigned(state: Pick<GameState, 'preContracts'>, playerId: string) {
  return state.preContracts?.find((c) => c.playerId === playerId)
}

/** Gehalt, das ein KI-Verein einem eigenen Auslaufenden für einen Vorabvertrag bietet */
export function rivalSalary(state: Pick<GameState, 'preInterest'>, playerId: string): number {
  return state.preInterest?.find((c) => c.playerId === playerId)?.salary ?? 0
}

function news(state: GameState, text: string) {
  state.news.push({ id: `n${state.nextId++}`, season: state.season.number, matchday: state.season.played, text, kind: 'transfer' })
}

/** Spielt der Verein in der Liga, die mit Spielern simuliert wird? */
export function isDetailed(state: GameState, teamId: string): boolean {
  return userLeague(state).teamIds.includes(teamId)
}

/** Eintrag im Transferticker (verändert state) */
export function recordTransfer(
  state: GameState,
  p: Pick<Player, 'firstName' | 'lastName' | 'position' | 'age' | 'strength' | 'homegrown'> & { id?: string },
  fromId: string | null,
  toId: string,
  fee: number,
  flavor = false,
  loan = false,
): TransferRecord {
  const rec: TransferRecord = {
    id: `tr${state.nextId++}`,
    season: state.season.number,
    matchday: state.season.played,
    player: playerName(p),
    position: p.position,
    age: p.age,
    strength: p.strength,
    fromId,
    toId,
    fee,
    ...(flavor ? { flavor: true } : {}),
    ...(loan ? { loan: true } : {}),
  }
  ;(state.transferLog ??= []).push(rec)
  if (!state.gameOver) noteUserTransfer(state, rec, p.homegrown === state.userTeamId)
  // Ehrentafel: Verkauf eines Eigengewächses durch seinen Ausbildungsverein
  if (!loan && fee > 0 && p.id && p.homegrown && p.homegrown === fromId) {
    noteGraduateSale(state, p.id, fromId, state.teams.find((t) => t.id === toId)?.name ?? 'einen anderen Verein', fee)
  }
  // Ausbildungsentschädigung und Weiterverkaufsbeteiligung
  if (!loan && p.id && state.players[p.id]) settleClaims(state, state.players[p.id], fromId, toId, fee)
  return rec
}

/** Transferzähler des Trainers (für Erfolge) */
function noteUserTransfer(state: GameState, rec: TransferRecord, homegrown: boolean): void {
  const s = state.stats
  const user = state.userTeamId
  if (rec.toId === user) {
    s.seasonSignings = (s.seasonSignings ?? 0) + 1
    if (rec.loan) s.loans = (s.loans ?? 0) + 1
    else if (rec.fromId === null) s.freeSignings = (s.freeSignings ?? 0) + 1
    else if (rec.fee > 0) {
      s.buys = (s.buys ?? 0) + 1
      s.bestBuy = Math.max(s.bestBuy ?? 0, rec.fee)
    }
  } else if (rec.fromId === user) {
    if (rec.loan) s.loans = (s.loans ?? 0) + 1
    else if (rec.fee > 0) {
      s.sales = (s.sales ?? 0) + 1
      s.bestSale = Math.max(s.bestSale ?? 0, rec.fee)
      if (homegrown) s.homegrownSale = Math.max(s.homegrownSale ?? 0, rec.fee)
    }
  }
}

/**
 * Wechselt einen Spieler den Verein (verändert state). Wechselt er zu einem
 * Verein einer anderen Liga, verschwindet er aus dem Spielstand. `years`:
 * vereinbarte Laufzeit (sonst drei Saisons zum Wunschgehalt).
 */
export function movePlayer(state: GameState, playerId: string, toTeamId: string | null, fee: number, years?: number): void {
  const p = state.players[playerId]
  const fromId = p.teamId
  fansOnTransfer(state, p, fromId, toTeamId)
  if (toTeamId) recordTransfer(state, p, fromId, toTeamId, fee)
  if (toTeamId && !isDetailed(state, toTeamId)) {
    if (fee > 0) {
      book(state, toTeamId, -fee, 'ablöse-aus', `Ablöse ${playerName(p)}`)
      if (fromId) book(state, fromId, fee, 'ablöse-ein', `Verkauf ${playerName(p)}`)
    }
    delete state.players[playerId]
    delete state.scouting[playerId]
    state.contractTalks = state.contractTalks.filter((t) => t.playerId !== playerId)
    state.promises = state.promises.filter((pr) => pr.playerId !== playerId)
    if (fromId) {
      const team = teamById(state, fromId)
      const squad = squadOf(state, fromId)
      team.lineup = fromId === state.userTeamId ? repairLineup(team.lineup, team.tactics.formation, squad) : aiLineup(squad, team.tactics).lineup
    }
    for (const o of state.offers) if (o.playerId === playerId && o.status === 'offen') o.status = 'abgelaufen'
    state.negotiations = state.negotiations.filter((n) => n.playerId !== playerId)
    return
  }
  if (fee > 0 && toTeamId) book(state, toTeamId, -fee, 'ablöse-aus', `Ablöse ${playerName(p)}`)
  if (fee > 0 && fromId) book(state, fromId, fee, 'ablöse-ein', `Verkauf ${playerName(p)}`)
  p.teamId = toTeamId
  delete p.u23
  // Moral nur für eigene Spieler: Neuzugänge starten gut gelaunt
  delete p.wantsOut
  if (toTeamId === state.userTeamId) p.morale = NEW_SIGNING
  else delete p.morale
  state.contractTalks = state.contractTalks.filter((t) => t.playerId !== playerId)
  state.promises = state.promises.filter((pr) => pr.playerId !== playerId)
  p.salary = toTeamId ? newSalary(p, years) : p.salary
  p.contractYears = toTeamId ? (years ?? DEFAULT_CONTRACT_YEARS) : 0
  delete p.releaseClause
  p.shirt = toTeamId ? nextShirt(state, toTeamId, p.position) : 0
  p.yellowCount = 0
  for (const id of [fromId, toTeamId]) {
    if (!id) continue
    const team = teamById(state, id)
    const squad = squadOf(state, id)
    team.lineup =
      id === state.userTeamId ? repairLineup(team.lineup, team.tactics.formation, squad) : aiLineup(squad, team.tactics).lineup
  }
  // offene Angebote und Verhandlungen zu diesem Spieler erledigen
  for (const o of state.offers) if (o.playerId === playerId && o.status === 'offen') o.status = 'abgelaufen'
  state.negotiations = state.negotiations.filter((n) => n.playerId !== playerId)
}

export type Outcome = 'angenommen' | 'abgelehnt' | 'gegenangebot' | 'fehler'

export interface TransferResult {
  state: GameState
  outcome: Outcome
  message: string
  counter?: number
}

/** Gebot für einen Spieler eines KI-Vereins (`years`: Laufzeit des neuen Vertrags) */
export function makeBid(prev: GameState, playerId: string, bid: number, years?: number): TransferResult {
  const state = structuredClone(prev)
  const p = state.players[playerId]
  if (!p || p.teamId === null) return { state: prev, outcome: 'fehler', message: 'Vereinslose Spieler werden direkt verpflichtet.' }
  const blocker = buyBlocker(state, p, bid, years)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const asking = askingPrice(state, p)
  if (asking === null) return { state: prev, outcome: 'fehler', message: 'Der Verein gibt den Spieler nicht ab.' }
  const seller = teamById(state, p.teamId)
  let neg = state.negotiations.find((n) => n.playerId === playerId)
  if (!neg) {
    neg = { playerId, fromTeamId: seller.id, bid, status: 'offen', attempts: 0 }
    state.negotiations.push(neg)
  }
  if (neg.attempts >= MAX_FAILED_BIDS) {
    return { state: prev, outcome: 'abgelehnt', message: `${seller.name} hat die Verhandlungen abgebrochen.` }
  }
  neg.bid = bid
  if (bid >= asking) {
    movePlayer(state, playerId, state.userTeamId, bid, years)
    news(state, `${playerName(p)} wechselt für ${fmt(bid)} von ${seller.name} zu dir.`)
    return { state, outcome: 'angenommen', message: `${seller.name} nimmt an: ${playerName(p)} gehört jetzt zu deinem Kader.` }
  }
  if (bid >= asking * 0.75) {
    neg.status = 'gegenangebot'
    neg.counter = asking
    return { state, outcome: 'gegenangebot', counter: asking, message: `${seller.name} macht ein Gegenangebot: ${fmt(asking)}.` }
  }
  // Abgelehnt; nach drei Versuchen bricht der Verein ab
  neg.status = 'abgelehnt'
  neg.attempts++
  const msg =
    neg.attempts >= MAX_FAILED_BIDS
      ? `${seller.name} fühlt sich nicht ernst genommen und bricht die Gespräche ab.`
      : `${seller.name} lehnt ab – das Gebot ist viel zu niedrig.`
  return { state, outcome: 'abgelehnt', message: msg }
}

/** Gegenangebot annehmen */
export function acceptCounter(prev: GameState, playerId: string, years?: number): TransferResult {
  const neg = prev.negotiations.find((n) => n.playerId === playerId && n.status === 'gegenangebot')
  if (!neg?.counter) return { state: prev, outcome: 'fehler', message: 'Es liegt kein Gegenangebot vor.' }
  return makeBid(prev, playerId, neg.counter, years)
}

/** Ist der Verein nach zu vielen Absagen nicht mehr gesprächsbereit? */
export function talksBroken(state: GameState, playerId: string): boolean {
  const neg = state.negotiations.find((n) => n.playerId === playerId)
  return !!neg && neg.attempts >= MAX_FAILED_BIDS
}

/** Vereinslosen Spieler verpflichten (nur Handgeld; `years`: Vertragslaufzeit) */
export function signFreeAgent(prev: GameState, playerId: string, years?: number): TransferResult {
  const state = structuredClone(prev)
  const p = state.players[playerId]
  if (!p || p.teamId !== null) return { state: prev, outcome: 'fehler', message: 'Der Spieler ist nicht vereinslos.' }
  const fee = signingFee(p)
  const blocker = buyBlocker(state, p, fee, years)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  book(state, state.userTeamId, -fee, 'handgeld', `Handgeld ${playerName(p)}`)
  movePlayer(state, playerId, state.userTeamId, 0, years)
  news(state, `${playerName(p)} unterschreibt als vereinsloser Spieler bei dir.`)
  return { state, outcome: 'angenommen', message: `${playerName(p)} ist verpflichtet (Handgeld ${fmt(fee)}).` }
}

/** Verein, der einen Spieler kaufen könnte, und sein Angebot */
function findBuyer(state: GameState, p: Player, rng: Rng): { teamId: string; amount: number } | null {
  const amount = roundMoney(p.marketValue * (0.8 + rng.random() * 0.45))
  const own = userLeague(state)
  // Interessenten: Vereine, zu deren Niveau der Spieler passt (auch aus anderen Ligen)
  const candidates = state.teams.filter((t) => {
    if (t.id === state.userTeamId || t.youthOf || t.balance < amount) return false
    const league = leagueById(state, t.leagueId)
    if (!league || league.kind !== 'liga' || Math.abs(league.level - own.level) > 2) return false
    if (t.rating > p.strength + 8 || t.rating < p.strength - 12) return false
    return !isDetailed(state, t.id) || squadOf(state, t.id).length < MAX_SQUAD
  })
  if (candidates.length === 0) return null
  const buyer = rng.weighted(candidates, (t) => Math.max(1, t.reputation) ** 2)
  return { teamId: buyer.id, amount }
}

/**
 * Erzeugt Angebote von KI-Vereinen für eigene Spieler (bei geöffnetem Fenster).
 * Verändert state und nutzt dessen Zufallszustand.
 */
export function generateIncomingOffers(state: GameState, count?: number, external?: Rng): IncomingOffer[] {
  if (!transferWindow(state).open) return []
  const rng = external ?? createRng(state.rngState)
  const n = count ?? rng.weighted([0, 1, 2, 3], (k) => [1, 3, 3, 1][k])
  const squad = squadOf(state, state.userTeamId).filter((p) => p.marketValue > 0 && !p.loan && !preSigned(state, p.id))
  const created: IncomingOffer[] = []
  for (let i = 0; i < n && squad.length > 0; i++) {
    const rumored = (id: string) => state.rumors?.some((r) => r.status === 'offen' && r.playerId === id && r.fromId === state.userTeamId)
    const p = rng.weighted(squad, (x) => Math.sqrt(x.marketValue) * (x.age < 27 ? 1.3 : 1) * (x.wantsOut ? 4 : 1) * (rumored(x.id) ? 4 : 1))
    if (state.offers.some((o) => o.playerId === p.id && o.status === 'offen')) continue
    // Ein Gerücht wird wahr, wenn sich der genannte Verein das leisten kann
    const rumor = state.rumors?.find((r) => r.status === 'offen' && r.playerId === p.id && r.fromId === state.userTeamId)
    const amount = roundMoney(p.marketValue * (0.9 + rng.random() * 0.4))
    const rumorBuyer = rumor ? state.teams.find((t) => t.id === rumor.toId && t.balance >= amount) : undefined
    const buyer = rumorBuyer ? { teamId: rumorBuyer.id, amount } : findBuyer(state, p, rng)
    if (!buyer) continue
    if (rumor) rumor.status = rumorBuyer ? 'wahr' : 'geplatzt'
    const offer: IncomingOffer = {
      id: `o${state.nextId++}`,
      playerId: p.id,
      fromTeamId: buyer.teamId,
      amount: buyer.amount,
      expiresAfter: state.season.played,
      status: 'offen',
    }
    state.offers.push(offer)
    created.push(offer)
    news(state, `${teamById(state, buyer.teamId).name} bietet ${fmt(buyer.amount)} für ${playerName(p)}.`)
  }
  if (!external) state.rngState = rng.getState()
  return created
}

/** Eigenen Spieler anbieten: ein KI-Verein meldet sich (oder keiner). */
export function requestOffer(prev: GameState, playerId: string): TransferResult {
  const state = structuredClone(prev)
  const p = state.players[playerId]
  if (!transferWindow(state).open) return { state: prev, outcome: 'fehler', message: 'Das Transferfenster ist geschlossen.' }
  if (!p || p.teamId !== state.userTeamId) return { state: prev, outcome: 'fehler', message: 'Nur eigene Spieler können angeboten werden.' }
  if (p.loan) return { state: prev, outcome: 'fehler', message: 'Leihspieler gehören ihrem Stammverein.' }
  if (preSigned(state, playerId)) return { state: prev, outcome: 'fehler', message: `${playerName(p)} wechselt im Sommer per Vorabvertrag.` }
  if (state.offers.some((o) => o.playerId === playerId && o.status === 'offen'))
    return { state: prev, outcome: 'fehler', message: 'Für diesen Spieler liegt schon ein Angebot vor.' }
  const rng = createRng(state.rngState)
  const buyer = findBuyer(state, p, rng)
  const interested = rng.chance(0.85)
  state.rngState = rng.getState()
  if (!buyer || !interested) return { state, outcome: 'abgelehnt', message: `Kein Verein interessiert sich derzeit für ${playerName(p)}.` }
  state.offers.push({ id: `o${state.nextId++}`, playerId, fromTeamId: buyer.teamId, amount: buyer.amount, expiresAfter: state.season.played, status: 'offen' })
  return { state, outcome: 'angenommen', message: `${teamById(state, buyer.teamId).name} bietet ${fmt(buyer.amount)}.` }
}

/** Auf ein Angebot für einen eigenen Spieler antworten */
export function respondToOffer(prev: GameState, offerId: string, accept: boolean): TransferResult {
  const state = structuredClone(prev)
  const offer = state.offers.find((o) => o.id === offerId)
  if (!offer || offer.status !== 'offen') return { state: prev, outcome: 'fehler', message: 'Das Angebot liegt nicht mehr vor.' }
  const p = state.players[offer.playerId]
  if (!accept) {
    offer.status = 'abgelehnt'
    // Wer weg will oder von einem größeren Verein umworben wird, ist enttäuscht
    const buyerLevel = leagueById(state, teamById(state, offer.fromTeamId).leagueId)?.level ?? 99
    const bigger = buyerLevel < userLeague(state).level
    const hit = p.wantsOut ? 10 : bigger ? 4 : 0
    if (hit > 0) changeMorale(state, p, -hit)
    return {
      state,
      outcome: 'abgelehnt',
      message: `Angebot für ${playerName(p)} abgelehnt.${hit > 0 ? ` ${playerName(p)} ist enttäuscht.` : ''}`,
    }
  }
  if (!transferWindow(state).open) return { state: prev, outcome: 'fehler', message: 'Das Transferfenster ist geschlossen.' }
  if (squadOf(state, state.userTeamId).length <= MIN_SQUAD)
    return { state: prev, outcome: 'fehler', message: `Dein Kader braucht mindestens ${MIN_SQUAD} Spieler.` }
  const buyer = state.teams.find((t) => t.id === offer.fromTeamId)
  if (!buyer) return { state: prev, outcome: 'fehler', message: 'Der Verein ist nicht mehr interessiert.' }
  if (buyer.balance < offer.amount || (isDetailed(state, buyer.id) && squadOf(state, buyer.id).length >= MAX_SQUAD))
    return { state: prev, outcome: 'fehler', message: `${buyer.name} kann den Transfer nicht mehr stemmen.` }
  movePlayer(state, p.id, buyer.id, offer.amount)
  offer.status = 'angenommen'
  news(state, `${playerName(p)} wechselt für ${fmt(offer.amount)} zu ${buyer.name}.`)
  return { state, outcome: 'angenommen', message: `${playerName(p)} ist verkauft.` }
}

/** Ab diesem Alter nehmen Spieler bei der Verlängerung auch weniger als bisher */
export const VETERAN_AGE = 30
/** … höchstens so viel weniger */
export const VETERAN_CUT = 0.2

/**
 * Untergrenze einer Verlängerung: Jüngere verdienen nie weniger als bisher,
 * Spieler ab 30 akzeptieren bis zu 20 % weniger, wenn ihr Marktgehalt gesunken ist.
 */
export function salaryFloor(p: Pick<Player, 'age' | 'salary'>): number {
  return p.age >= VETERAN_AGE ? p.salary * (1 - VETERAN_CUT) : p.salary
}

/** Gehaltsforderung bei einer Vertragsverlängerung (Marktgehalt, ohne Moral und Laufzeit) */
export function extensionSalary(p: Player): number {
  return roundSalary(Math.max(salaryFloor(p), salaryFor(p.strength, p.age) * 1.05))
}

/** Spieler darf höchstens bis zu diesem Alter unter Vertrag stehen */
export const MAX_CONTRACT_AGE = 36
/** Längste Vertragslaufzeit (Restlaufzeit plus Verlängerung) in Saisons */
export const MAX_CONTRACT_YEARS = 5
/** Verlängern geht ab dieser Restlaufzeit (in Saisons) */
export const EXTEND_FROM = 2
/** Laufzeit, wenn nichts anderes vereinbart ist (KI-Wechsel, Kaufoption) */
export const DEFAULT_CONTRACT_YEARS = 3
/** Gehaltsaufschlag je Saison Abstand zur Wunschlaufzeit */
export const LENGTH_PREMIUM = 0.06
/** Gescheiterte Angebote, bevor der Spieler die Gespräche abbricht */
export const MAX_CONTRACT_OFFERS = 3
/** Ab diesem Anteil der Forderung kommt eine Gegenforderung statt einer Absage */
export const COUNTER_SHARE = 0.92

/**
 * Mögliche Laufzeiten in Saisons: begrenzt durch das Karriereende und die
 * Höchstdauer samt Restlaufzeit (`remaining`).
 */
export function contractOptions(age: number, remaining = 0): number[] {
  const left = Math.min(MAX_CONTRACT_AGE - age, MAX_CONTRACT_YEARS - remaining)
  return Array.from({ length: Math.max(0, left) }, (_, i) => i + 1)
}

/** Mögliche Verlängerungen in Saisons */
export function extensionYears(p: Player): number[] {
  return contractOptions(p.age, p.contractYears)
}

/** Mögliche Laufzeiten eines neuen Vertrags (beim Wechsel mindestens eine Saison) */
export function signingYears(p: Pick<Player, 'age'>): number[] {
  const options = contractOptions(p.age)
  return options.length > 0 ? options : [1]
}

/**
 * Wunschlaufzeit: Ältere wollen Sicherheit für drei Saisons, junge Talente
 * sich nicht zu lange binden, alle anderen drei oder vier Saisons.
 */
function wishYears(p: Pick<Player, 'id' | 'age' | 'strength' | 'potential'>, options: number[]): number {
  if (options.length === 0) return 0
  const want = p.age >= 30 ? 3 : p.age <= 23 && p.potential - p.strength >= 6 ? 2 : 3 + (hashSeed(p.id) % 2)
  return Math.min(want, options[options.length - 1])
}

/** Wunschlaufzeit einer Verlängerung */
export function preferredYears(p: Player): number {
  return wishYears(p, extensionYears(p))
}

/** Wunschlaufzeit eines neuen Vertrags */
export function signingWish(p: Player): number {
  return wishYears(p, signingYears(p))
}

/** Gehaltsfaktor für die Laufzeit: 6 % je Saison Abstand zur Wunschlaufzeit */
export function lengthFactor(years: number, wish: number): number {
  return 1 + LENGTH_PREMIUM * Math.abs(years - wish)
}

/** Ausstiegsklauseln im Vertrag: Faktor auf den Marktwert und Gehaltsnachlass */
export const CLAUSE_OPTIONS: { factor: number; discount: number }[] = [
  { factor: 0, discount: 0 },
  { factor: 3, discount: 0.05 },
  { factor: 2, discount: 0.1 },
  { factor: 1.5, discount: 0.15 },
]

/** Gehaltsnachlass für eine Ausstiegsklausel mit diesem Faktor (0 = keine Klausel) */
export function clauseDiscount(factor: number): number {
  return CLAUSE_OPTIONS.find((o) => o.factor === factor)?.discount ?? 0
}

/** Höhe der Ausstiegsklausel beim Abschluss */
export function clauseAmount(p: Pick<Player, 'marketValue'>, factor: number): number {
  return factor > 0 ? roundMoney(Math.max(1_000, p.marketValue * factor)) : 0
}

/**
 * Mindestgehalt, für das der Spieler unterschreibt: Marktgehalt, unzufriedene
 * Spieler wollen mehr (bis +16 %), sehr zufriedene geben etwas nach (bis −8 %),
 * jede Saison Abstand zur Wunschlaufzeit kostet 6 %. Nie weniger als bisher –
 * außer ab 30 Jahren (bis −20 %, wenn das Marktgehalt gesunken ist) und mit
 * Ausstiegsklausel (5/10/15 % Nachlass).
 */
export function contractDemand(p: Player, years: number, clause = 0): number {
  const mood = 1 + Math.max(-0.08, Math.min(0.16, (MORALE_DEFAULT - moraleOf(p)) / 250))
  const base = Math.max(salaryFloor(p), salaryFor(p.strength, p.age) * 1.05 * mood)
  return roundSalary(base * lengthFactor(years, preferredYears(p)) * (1 - clauseDiscount(clause)))
}

/** Erste Forderung des Beraters: 5–13 % über dem Mindestgehalt (fest je Spieler und Saison) */
export function contractAsk(state: Pick<GameState, 'season' | 'preInterest'>, p: Player, years: number, clause = 0): number {
  const spread = 0.05 + (hashSeed(`${p.id}:${state.season.number}`) % 9) / 100
  return roundSalary(Math.max(contractDemand(p, years, clause), rivalSalary(state, p.id)) * (1 + spread))
}

export function contractTalk(state: Pick<GameState, 'contractTalks'>, playerId: string): ContractTalk | undefined {
  return state.contractTalks.find((t) => t.playerId === playerId)
}

export function extensionBlocker(state: GameState, p: Player, years: number, salary?: number): string | null {
  if (p.teamId !== state.userTeamId) return 'Nur eigene Spieler können verlängert werden.'
  if (p.loan) return 'Leihspieler: Der Vertrag läuft bei seinem Stammverein.'
  if (p.contractYears > EXTEND_FROM) return `Der Vertrag läuft noch lange genug – verlängern geht ab ${EXTEND_FROM} Saisons Restlaufzeit.`
  if (!Number.isInteger(years) || years < 1 || years > MAX_CONTRACT_AGE - p.age) return 'Der Spieler möchte seine Karriere bald beenden.'
  if (p.contractYears + years > MAX_CONTRACT_YEARS) return `Verträge laufen höchstens ${MAX_CONTRACT_YEARS} Saisons.`
  const pre = preSigned(state, p.id)
  if (pre) return `${playerName(p)} hat bei ${teamById(state, pre.toId).name} einen Vorabvertrag unterschrieben und wechselt im Sommer.`
  if (p.wantsOut) return `${playerName(p)} will den Verein verlassen und verlängert nicht.`
  if (contractTalk(state, p.id)?.closed) return `${playerName(p)} hat die Gespräche bis Saisonende abgebrochen.`
  const pay = salary ?? contractAsk(state, p, years)
  return planBlocker(state, extensionChange(p, pay))
}

function sign(state: GameState, p: Player, salary: number, years: number, clause = 0): string {
  p.salary = salary
  p.contractYears += years
  // Wer verlängert, ist für Interessenten nicht mehr ablösefrei zu haben
  if (state.preInterest) state.preInterest = state.preInterest.filter((c) => c.playerId !== p.id)
  // Der neue Vertrag ersetzt eine alte Klausel
  if (clause > 0) p.releaseClause = clauseAmount(p, clause)
  else delete p.releaseClause
  state.contractTalks = state.contractTalks.filter((t) => t.playerId !== p.id)
  changeMorale(state, p, 8)
  const extra = p.releaseClause ? `, Ausstiegsklausel ${fmt(p.releaseClause)}` : ''
  return `${playerName(p)} verlängert um ${years === 1 ? 'eine Saison' : `${years} Saisons`} (${fmt(salary)} pro Saison${extra}).`
}

/**
 * Vertragsangebot an einen eigenen Spieler: angenommen ab seiner
 * Mindestforderung, darunter Gegenforderung (ab 92 %) oder Absage.
 * Nach drei gescheiterten Angeboten bricht er die Gespräche ab.
 */
export function offerContract(prev: GameState, playerId: string, salary: number, years: number, clause = 0): TransferResult {
  const p0 = prev.players[playerId]
  if (!p0) return { state: prev, outcome: 'fehler', message: 'Spieler nicht gefunden.' }
  const blocker = extensionBlocker(prev, p0, years, salary)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  const p = state.players[playerId]
  // Liegt ein Angebot für einen Vorabvertrag vor, verlängert er nicht für weniger
  const demand = Math.max(contractDemand(p, years, clause), rivalSalary(state, playerId))
  if (salary >= demand) return { state, outcome: 'angenommen', message: sign(state, p, salary, years, clause) }
  let talk = contractTalk(state, playerId)
  if (!talk) {
    talk = { playerId, season: state.season.number, attempts: 0 }
    state.contractTalks.push(talk)
  }
  talk.attempts++
  const last = talk.attempts >= MAX_CONTRACT_OFFERS
  if (salary >= demand * COUNTER_SHARE) {
    talk.counter = clause > 0 ? { salary: demand, years, clause } : { salary: demand, years }
    if (last) talk.closed = true
    return {
      state,
      outcome: 'gegenangebot',
      counter: demand,
      message: `${playerName(p)} fordert ${fmt(demand)} pro Saison bei ${years === 1 ? 'einer Saison' : `${years} Saisons`}${last ? ' – sein letztes Wort' : ''}.`,
    }
  }
  delete talk.counter
  if (last) {
    talk.closed = true
    changeMorale(state, p, -5)
    news(state, `${playerName(p)} bricht die Vertragsgespräche ab.`)
    return { state, outcome: 'abgelehnt', message: `${playerName(p)} fühlt sich nicht wertgeschätzt und bricht die Gespräche bis Saisonende ab.` }
  }
  changeMorale(state, p, -2)
  return { state, outcome: 'abgelehnt', message: `${playerName(p)} lehnt ab – das Angebot ist ihm deutlich zu niedrig.` }
}

/** Gegenforderung des Spielers annehmen (auch nach seinem letzten Wort) */
export function acceptContractCounter(prev: GameState, playerId: string): TransferResult {
  const talk = contractTalk(prev, playerId)
  const p0 = prev.players[playerId]
  if (!talk?.counter || !p0) return { state: prev, outcome: 'fehler', message: 'Es liegt keine Forderung vor.' }
  const { salary, years, clause = 0 } = talk.counter
  const open = { ...prev, contractTalks: prev.contractTalks.map((t) => (t.playerId === playerId ? { ...t, closed: false } : t)) }
  const blocker = extensionBlocker(open, p0, years, salary)
  if (blocker) return { state: prev, outcome: 'fehler', message: blocker }
  const state = structuredClone(prev)
  return { state, outcome: 'angenommen', message: sign(state, state.players[playerId], salary, years, clause) }
}

/** Verlängerung zur ersten Forderung des Beraters (wird immer angenommen) */
export function extendContract(prev: GameState, playerId: string, years: number, clause = 0): TransferResult {
  const p = prev.players[playerId]
  if (!p) return { state: prev, outcome: 'fehler', message: 'Spieler nicht gefunden.' }
  return offerContract(prev, playerId, contractAsk(prev, p, years, clause), years, clause)
}

/** Fenster schließt: offene Angebote verfallen, Verhandlungen enden */
export function closeWindow(state: GameState): void {
  for (const o of state.offers) if (o.status === 'offen') o.status = 'abgelaufen'
  state.negotiations = []
}

const fmt = formatMoney

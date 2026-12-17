// Zentrale Typen des Kick Managers. Reine Daten, keine Logik.

export type Position = 'TW' | 'IV' | 'AV' | 'ZM' | 'OM' | 'FL' | 'ST'
export type PositionGroup = 'Tor' | 'Abwehr' | 'Mittelfeld' | 'Sturm'
export type Formation = '4-4-2' | '4-3-3' | '3-5-2' | '4-2-3-1' | '5-3-2'
export type PlayStyle = 'defensiv' | 'ausgewogen' | 'offensiv'
export type Pressing = 'niedrig' | 'mittel' | 'hoch'
export type Side = 'home' | 'away'

export interface PlayerSeasonStats {
  apps: number
  goals: number
  assists: number
  yellow: number
  red: number
}

export interface Player {
  id: string
  firstName: string
  lastName: string
  position: Position
  /** Stärke 1–100 */
  strength: number
  /** Höchststärke, die der Spieler erreichen kann */
  potential: number
  /** Alter 17–36 */
  age: number
  /** Form 1–10 */
  form: number
  /** Marktwert in Euro */
  marketValue: number
  /** Gehalt in Euro pro Saison */
  salary: number
  /** Restlaufzeit in Saisons (0 = läuft am Saisonende aus) */
  contractYears: number
  /** null = vereinslos */
  teamId: string | null
  shirt: number
  /** Noch verletzt für so viele Spiele */
  injuredMatches: number
  /** Noch gesperrt für so viele Spiele */
  suspendedMatches: number
  /** Gelbe Karten seit der letzten Gelbsperre */
  yellowCount: number
  stats: PlayerSeasonStats
}

export interface Tactics {
  formation: Formation
  style: PlayStyle
  pressing: Pressing
}

export type CrestShape = 'shield' | 'round' | 'diamond' | 'badge'
export type CrestPattern = 'plain' | 'stripes' | 'half' | 'band' | 'cross' | 'hoops'

export interface Crest {
  shape: CrestShape
  pattern: CrestPattern
}

export interface TeamColors {
  primary: string
  secondary: string
}

export interface Team {
  id: string
  /** z. B. "FC Waldbach" */
  name: string
  /** z. B. "Waldbach" */
  shortName: string
  /** drei Buchstaben, z. B. "WAL" */
  abbr: string
  colors: TeamColors
  crest: Crest
  /** Ansehen 1–100: bestimmt Zuschauer, Budget und Saisonziel */
  reputation: number
  tactics: Tactics
  /** Spieler-IDs je Slot der Formation (11 Einträge, null = leer) */
  lineup: (string | null)[]
  /** Kontostand in Euro */
  balance: number
  /** Erlaubte Gehaltssumme pro Saison */
  salaryBudget: number
  stadium: { name: string; capacity: number }
}

export type MatchEventType =
  | 'kickoff'
  | 'goal'
  | 'chance'
  | 'save'
  | 'miss'
  | 'post'
  | 'yellow'
  | 'secondYellow'
  | 'red'
  | 'injury'
  | 'sub'
  | 'halftime'
  | 'fulltime'

export interface MatchEvent {
  minute: number
  type: MatchEventType
  side: Side | null
  playerId?: string
  /** Vorlagengeber bei Toren */
  assistId?: string
  /** eingewechselter Spieler bei Auswechslungen */
  inId?: string
  /** Spielstand nach dem Ereignis */
  score: [number, number]
}

export interface MatchStats {
  /** Ballbesitz in Prozent */
  possession: [number, number]
  shots: [number, number]
  onTarget: [number, number]
  yellow: [number, number]
  red: [number, number]
}

export interface MatchResult {
  homeGoals: number
  awayGoals: number
  events: MatchEvent[]
  stats: MatchStats
  attendance: number
}

export interface Match {
  id: string
  /** 1–18 */
  matchday: number
  homeId: string
  awayId: string
  result?: MatchResult
}

export interface TableRow {
  teamId: string
  played: number
  won: number
  drawn: number
  lost: number
  goalsFor: number
  goalsAgainst: number
  goalDiff: number
  points: number
  /** letzte Ergebnisse, neueste zuletzt: S/U/N */
  formGuide: ('S' | 'U' | 'N')[]
}

export interface Objective {
  /** Zielplatz oder besser */
  targetPlace: number
  label: string
}

export interface Season {
  /** 1 = erste Saison */
  number: number
  /** z. B. "2026/27" */
  label: string
  /** 18 Spieltage mit je 5 Spielen */
  matchdays: Match[][]
  /** Anzahl gespielter Spieltage (0–18) */
  played: number
  objective: Objective
}

export type LedgerKind =
  | 'zuschauer'
  | 'tv'
  | 'praemie'
  | 'sponsor'
  | 'gehalt'
  | 'ablöse-ein'
  | 'ablöse-aus'
  | 'handgeld'

export interface LedgerEntry {
  season: number
  matchday: number
  kind: LedgerKind
  amount: number
  text: string
}

export type OfferStatus = 'offen' | 'gegenangebot' | 'angenommen' | 'abgelehnt' | 'abgelaufen'

/** Angebot eines KI-Vereins für einen eigenen Spieler */
export interface IncomingOffer {
  id: string
  playerId: string
  fromTeamId: string
  amount: number
  /** verfällt nach diesem Spieltag (Anzahl gespielter Spieltage) */
  expiresAfter: number
  status: OfferStatus
}

/** Laufende Verhandlung um einen fremden Spieler */
export interface Negotiation {
  playerId: string
  fromTeamId: string | null
  /** letztes eigenes Gebot */
  bid: number
  /** Forderung des Vereins beim Gegenangebot */
  counter?: number
  status: OfferStatus
  /** abgelehnte Gebote */
  attempts: number
}

export interface NewsItem {
  id: string
  season: number
  matchday: number
  text: string
  kind: 'info' | 'transfer' | 'vorstand' | 'verletzung' | 'sperre'
}

export interface SeasonSummary {
  season: number
  label: string
  place: number
  points: number
  goalsFor: number
  goalsAgainst: number
  champion: string
  topScorer: { name: string; team: string; goals: number } | null
  objective: Objective
  objectiveMet: boolean
}

export interface GameState {
  version: number
  /** Start-Seed der Karriere */
  seed: number
  /** Zustand des Zufallsgenerators */
  rngState: number
  userTeamId: string
  managerName: string
  teams: Team[]
  players: Record<string, Player>
  season: Season
  /** Laufende Nummer für neue IDs */
  nextId: number
  ledger: LedgerEntry[]
  offers: IncomingOffer[]
  negotiations: Negotiation[]
  news: NewsItem[]
  history: SeasonSummary[]
  /** Vorstandsvertrauen 0–100 */
  boardConfidence: number
  gameOver: boolean
  /** Saisonabschluss liegt vor und wartet auf "Neue Saison" */
  seasonEnded: boolean
}

// Zentrale Typen des Kick Managers. Reine Daten, keine Logik.

export type Position = 'TW' | 'IV' | 'AV' | 'ZM' | 'OM' | 'FL' | 'ST'
export type PositionGroup = 'Tor' | 'Abwehr' | 'Mittelfeld' | 'Sturm'
export type StandardFormation = '4-4-2' | '4-3-3' | '3-5-2' | '4-2-3-1' | '5-3-2'
/** Eigene Formation: die zehn Feldspieler-Positionen stecken im Code (src/engine/formations.ts) */
export type CustomFormation = `eigen:${string}`
export type Formation = StandardFormation | CustomFormation
export type PlayStyle = 'defensiv' | 'ausgewogen' | 'offensiv'
export type Pressing = 'niedrig' | 'mittel' | 'hoch'
/** Spielanweisung: wie die Mannschaft angreift */
export type Instruction = 'normal' | 'konter' | 'fluegel' | 'lang' | 'ballbesitz'
/** Feste Rollen im Team: Kapitän, Elfmeter- und Freistoßschütze */
export type RoleKey = 'captain' | 'penalty' | 'freekick'
export type Roles = Partial<Record<RoleKey, string>>
/** Standardsituation bei einem Abschluss */
export type SetPiece = 'penalty' | 'freekick'
export type Side = 'home' | 'away'
/** Wochenschwerpunkt im Training des eigenen Vereins */
export type TrainingFocus = 'ausgewogen' | 'kondition' | 'taktik' | 'spielvorbereitung' | 'talente'

export interface PlayerSeasonStats {
  apps: number
  goals: number
  assists: number
  yellow: number
  red: number
  /** Summe der Noten (1–6) in der Liga */
  gradeSum?: number
  /** Anzahl benoteter Ligaspiele */
  graded?: number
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
  /** Alter 15–36 (unter 17 nur in der U19) */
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
  /** Frische 0–100 vor dem nächsten Spiel (fehlt = 100) */
  fitness?: number
  /** Moral 0–100, nur bei eigenen Spielern (fehlt = 60) */
  morale?: number
  /** bittet um seine Freigabe */
  wantsOut?: boolean
  stats: PlayerSeasonStats
  /** abgeschlossene Saisons mit Einsätzen */
  career?: CareerLine[]
  /** Stärke und Marktwert am Ende jeder abgeschlossenen Saison */
  growth?: GrowthPoint[]
  /** Werte nach jedem Ligaspieltag der laufenden Saison (nur eigener Kader und U19) */
  dev?: DevPoint[]
  /** ausgeliehen bis zum Saisonende (teamId = ausleihender Verein) */
  /** spielt in der eigenen zweiten Mannschaft (U23) dieses Vereins, nicht im Profikader */
  u23?: string
  loan?: Loan
  /** Länderspiele (fehlt = nie nominiert) */
  intl?: IntlRecord
  /** Ausstiegsklausel in Euro: Für diese Ablöse darf er im offenen Fenster wechseln */
  releaseClause?: number
  /** Nationalität (Länderkürzel, fehlt in alten Spielständen) */
  nation?: string
  /** Herkunft der Familie, wenn sie von der Nationalität abweicht (bestimmt Name und Gesicht) */
  origin?: string
  /** Verein, aus dessen U19 er in die erste Mannschaft aufgerückt ist */
  homegrown?: string
  /** Talent der eigenen Jugend, das bei den Profis mittrainiert */
  proTraining?: boolean
  /** Fördervertrag eines Talents der eigenen Akademie */
  youthDeal?: YouthDeal
  /** Weiterverkaufsbeteiligung des Ausbildungsvereins beim nächsten Verkauf */
  sellOn?: { teamId: string; pct: number }
}

/** Fördervertrag: schützt vor Abwerbung, bis zur letzten U19-Saison */
export interface YouthDeal {
  /** letzte Saison (Nummer) des Vertrags */
  until: number
  /** Förderung je Saison */
  pay: number
}

export type IntlLevel = 'A' | 'U21' | 'U19'

export interface IntlRecord {
  /** A-Länderspiele und Tore dabei */
  caps: number
  goals: number
  /** Junioren-Länderspiele (U21, U19) */
  youth: number
  /** Nominierungen für die A-Nationalmannschaft */
  calls?: number
  /** letzte Nominierung */
  last?: { season: number; level: IntlLevel }
  /** Saison, nach der er bei WM oder EM war */
  tournament?: number
}

/** Leihgeschäft bis zum Saisonende */
export interface Loan {
  /** Stammverein, zu dem der Spieler zurückkehrt */
  fromId: string
  /** bezahlte Leihgebühr */
  fee: number
  /** Kaufoption in Euro (fehlt = ohne) */
  option?: number
  /** Beginn: Saison und Spieltag der eigenen Liga */
  season: number
  matchday: number
}

/**
 * Stand eines Spielers nach einem Ligaspieltag:
 * [Spieltag (0 = Saisonstart), Stärke, Marktwert in Euro, Form, Moral, Note (0 = keine)]
 */
export type DevPoint = [number, number, number, number, number, number]

/** Entwicklung eines Spielers: [Saison-Nummer, Stärke, Marktwert in Euro] am Saisonende */
export type GrowthPoint = [number, number, number]

/** Vereinslegende: Einsätze und Tore für einen Verein (bleibt nach Karriereende erhalten) */
export interface Legend {
  id: string
  firstName: string
  lastName: string
  position: Position
  /** Alter beim letzten Stand (für das Gesicht) */
  age: number
  apps: number
  goals: number
  /** erste und letzte Saison mit Einsätzen für den Verein */
  from: number
  to: number
  /** Nationalität und Herkunft (für das Gesicht; fehlt in alten Spielständen) */
  nation?: string
  origin?: string
}

/** Karriere-Zeile eines Spielers: [Saison-Nummer, Vereins-ID, Einsätze, Tore, Vorlagen, Notenschnitt × 100] */
export type CareerLine = [number, string, number, number, number, number?]

export interface Tactics {
  formation: Formation
  style: PlayStyle
  pressing: Pressing
  /** fehlt = normal */
  instruction?: Instruction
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
  /** feste Rollen (nur eigener Verein; sonst automatisch) */
  roles?: Roles
  /** Kontostand in Euro */
  balance: number
  /**
   * Wirtschaftskraft in Euro: Maßstab für Fernsehgeld, Prämien, Fanartikel und Kosten.
   * Beim eigenen Verein wächst sie mit Erfolg und Klasse, nicht mit den Ausgaben;
   * KI-Vereine liegen 12 % über ihren Gehältern.
   */
  economy: number
  stadium: Stadium
  /** Liga, in der der Verein spielt ('extern'/'extern-ol' = außerhalb des modellierten Ligensystems) */
  leagueId: string
  /** Stärke der ersten Elf, solange der Verein keinen ausgespielten Kader hat */
  rating: number
  /** Landesverband (Kürzel, z. B. 'by' oder 'wf'); fehlt bei europäischen Vereinen */
  verband?: string
  /** Oberliga unterhalb der Regionalliga (bestimmt Regionalliga und Abstiegsziel) */
  oberliga?: string
  /** Zweite Mannschaft eines Profivereins */
  reserve: boolean
  /** Jugendmannschaft eines Vereins (Jahrgang in ageGroup, fehlt = U19) */
  youthOf?: string
  ageGroup?: YouthGroup
  /** Europäischer Verein (nur Europapokal): Länderkürzel */
  country?: string
  /** Ausbaustufe der Jugendakademie (0–4); fehlt = Standard der Spielklasse */
  academy?: number
  /** gebaute Abteilungen der Akademie */
  academyDepts?: AcademyDept[]
  /** Ruf der Akademie 0–100; fehlt = Standard nach Ausbaustufe */
  academyRep?: number
  /** Ausbaustufen von Trainingsgelände und Fanshop (0–4); fehlt = Standard der Spielklasse */
  facilities?: Partial<Record<FacilityKind, number>>
}

export type FacilityKind = 'training' | 'shop'

export interface Stadium {
  name: string
  capacity: number
  /** davon selbst ausgebaute Plätze (zählen nicht für Fernsehgeld und Grundsponsoring) */
  built?: number
}

/** Laufender Stadionausbau des eigenen Vereins */
export interface StadiumBuild {
  teamId: string
  label: string
  seats: number
  cost: number
  /** Dauer in Ligaspieltagen */
  total: number
  /** noch verbleibende Ligaspieltage */
  left: number
  /** Neubau: Das alte Stadion bleibt bis zum Umzug ganz nutzbar */
  newStadium?: boolean
}

export type SponsorKind = 'fest' | 'sieg' | 'ziel'

/** Vertrag mit dem Hauptsponsor (eine Saison) */
export interface SponsorDeal {
  name: string
  kind: SponsorKind
  /** Betrag je Ligaspiel */
  perMatch: number
  /** Prämie je Ligasieg */
  winBonus: number
  /** Prämie bei erreichtem Saisonziel */
  goalBonus: number
}

/** Weitere Werbeflächen neben dem Hauptsponsor (Trikotbrust) */
export type SideSlot = 'stadion' | 'banden' | 'aermel' | 'ausruester' | 'training' | 'vip'

/** Vertrag bzw. Angebot eines Nebensponsors (Beträge in Euro) */
export interface SideDeal {
  slot: SideSlot
  name: string
  /** fester Betrag je Saison, verteilt auf die Ligaspieltage */
  perSeason: number
  /** je Zuschauer eines Liga-Heimspiels (Bandenwerbung) */
  perFan?: number
  /** je Liga-Heimspiel, halb fest und halb nach Auslastung (VIP-Logen) */
  perHome?: number
  /** Aufschlag auf den Fanartikel-Umsatz (Ausrüster) */
  shopBonus?: number
  /** Prämie bei Aufstieg (Ärmel) */
  promotionBonus?: number
  /** Laufzeit in Saisons */
  seasons: number
  /** letzte Saison des Vertrags (erst beim Abschluss gesetzt) */
  until?: number
  /** Fanstimmung beim Abschluss (Stadionname) */
  fanMood?: number
  /** neuer Stadionname und der bisherige */
  stadiumName?: string
  formerName?: string
}

/** Eine Liga mit Spielplan. Nur die Liga des eigenen Vereins wird mit Spielern simuliert. */
export interface League {
  id: string
  /** 1 = Bundesliga … 10 = unterste Kreisklasse (in Bayern A-Klasse); Jugendliga: Stufe des eigenen Vereins */
  level: number
  name: string
  short: string
  kind: 'liga' | 'jugend' | 'u23'
  teamIds: string[]
  matchdays: Match[][]
  /** gespielte Spieltage */
  played: number
  /** Punktabzüge der laufenden Saison je Verein */
  deductions?: Record<string, number>
  /** Jahrgang einer Jugendliga (fehlt = U19) */
  ageGroup?: YouthGroup
}

/** Jahrgänge der Jugendakademie */
export type YouthGroup = 'U19' | 'U17' | 'U15'

/** Abteilungen der Jugendakademie */
export type AcademyDept = 'athletik' | 'torwart' | 'medizin' | 'schule' | 'video' | 'internat'

/** Eintrag der Ehrentafel „Eigengewächse“ */
export interface Graduate {
  id: string
  firstName: string
  lastName: string
  position: Position
  /** Alter beim letzten Stand (für das Gesicht) */
  age: number
  nation?: string
  origin?: string
  /** Saison, in der er in den Kader aufgerückt ist, und seine Stärke damals */
  season: number
  start: number
  /** höchste Stärke bisher */
  peak: number
  /** Einsätze und Tore für den Verein (abgeschlossene Saisons) */
  apps: number
  goals: number
  /** A-Länderspiele */
  caps?: number
  /** verkauft: an wen, für wie viel, wann */
  sold?: { to: string; fee: number; season: number }
  /** Saisons in der Akademie (für die Ausbildungsentschädigung) */
  trained?: number
  /** vereinbarte Weiterverkaufsbeteiligung, solange der Spieler nicht weiterverkauft wurde */
  sellOn?: number
  /** Weiterverkauf durch den neuen Verein: Ablöse und eigener Anteil */
  resale?: { fee: number; season: number; share: number }
  /** nicht mehr im Spiel: Karriereende bzw. Wechsel außer Sichtweite */
  retired?: boolean
  gone?: boolean
}

/** Kandidat beim Sichtungstag: noch kein Spieler des Vereins */
export interface TrialCandidate {
  /** vollständiger Spieler (teamId null), kommt erst bei einer Zusage in den Spielstand */
  player: Player
  /** Schätzung der Scouts zum Potenzial */
  potLo: number
  potHi: number
  /** einmalige Förderprämie bei Zusage */
  bonus: number
  /** ein anderer Verein wirbt um das Talent (Name) */
  rival?: string
}

/** Sichtungstag zum Saisonstart: Kandidaten für die freien Plätze der Akademie */
export interface YouthTrial {
  season: number
  /** Zusagen bis einschließlich zu diesem Ligaspieltag (gespielte Spieltage) */
  deadline: number
  candidates: TrialCandidate[]
  /** Zugesagt (Namen) und an andere Vereine verloren (Name, Verein) */
  signed: string[]
  lost: { name: string; club: string }[]
  /** Frist abgelaufen, Jahrgänge aufgefüllt */
  closed?: boolean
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
  | 'extratime'
  | 'shootout'
  | 'penScored'
  | 'penMissed'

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
  /** Stand im Elfmeterschießen */
  pens?: [number, number]
  /** Abschluss nach Elfmeter oder direktem Freistoß */
  setPiece?: SetPiece
  /** Eigenschaft, die das Ereignis geprägt hat (Ticker) */
  trait?: TraitId
}

/** Spielereigenschaften (src/engine/traits.ts) */
export type TraitId =
  | 'kopfball'
  | 'schnell'
  | 'techniker'
  | 'torjaeger'
  | 'spielmacher'
  | 'zweikampf'
  | 'fuehrung'
  | 'standard'
  | 'ausdauer'
  | 'robust'
  | 'fleissig'
  | 'reflexe'
  | 'elfmeterkiller'
  | 'anfaellig'
  | 'heissporn'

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
  /** nur bei ausgespielten Partien */
  events?: MatchEvent[]
  stats?: MatchStats
  attendance?: number
  /** K.-o.-Spiele: Verlängerung, Elfmeterschießen, Sieger */
  extraTime?: boolean
  penalties?: [number, number]
  winnerId?: string
  /** Noten der Spieler (nur Spiele des eigenen Vereins) */
  grades?: Record<string, number>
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
  /** abgezogene Punkte (schon in points eingerechnet) */
  deducted?: number
}

export interface Objective {
  /** Zielplatz oder besser */
  targetPlace: number
  label: string
  /** Klassenerhalt zählt als erreicht, solange der Verein nicht absteigt */
  kind?: 'titel' | 'aufstieg' | 'platz' | 'klassenerhalt'
}

export interface Season {
  /** 1 = erste Saison */
  number: number
  /** z. B. "2025/26" */
  label: string
  /** gespielte Spieltage der eigenen Liga (gleich League.played) */
  played: number
  objective: Objective
  /** Entlassung während der Saison nach so vielen Spieltagen */
  sackedAt?: number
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
  | 'pokal'
  | 'jugend'
  | 'scouting'
  | 'stadion'
  | 'strafe'
  | 'personal'
  | 'europa'
  | 'akademie'
  | 'umbuchung'
  | 'fans'
  | 'fanartikel'
  | 'anlagen'
  | 'schulden'
  | 'u23'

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
  kind: 'info' | 'transfer' | 'vorstand' | 'verletzung' | 'sperre' | 'erfolg'
}

export interface SeasonSummary {
  season: number
  label: string
  /** Liga des eigenen Vereins */
  league: string
  level: number
  teamId: string
  place: number
  points: number
  goalsFor: number
  goalsAgainst: number
  champion: string
  topScorer: { name: string; team: string; goals: number } | null
  objective: Objective
  objectiveMet: boolean
  /** Auf- oder Abstieg des eigenen Vereins */
  move?: 'auf' | 'ab' | null
  /** erreichte Pokalrunde */
  cup?: string
  /** Abschneiden im Europapokal, z. B. "Meisterpokal: Viertelfinale" */
  euro?: string
  /** Trainer wurde entlassen bzw. Vertrag endete */
  dismissed?: boolean
  /** Entlassung während der Saison nach so vielen Spieltagen */
  dismissedAt?: number
  /** beste Elf der eigenen Liga */
  teamOfSeason?: XiEntry[]
  /** bester Torschütze des eigenen Vereins */
  ownTopScorer?: { name: string; goals: number } | null
}

/** Spieler in der Elf der Saison */
export interface XiEntry {
  playerId: string
  name: string
  teamId: string
  position: Position
  apps: number
  goals: number
  assists: number
  /** Notenschnitt */
  grade?: number
}

/** Spieler des Spieltags in der eigenen Liga */
export interface PotmEntry {
  matchday: number
  playerId: string
  name: string
  teamId: string
  position: Position
  goals: number
  assists: number
  grade?: number
}

/** Besonderes Spiel des eigenen Vereins (Namen statt IDs, weil Vereine verschwinden können) */
export interface MatchRecord {
  season: string
  team: string
  opponent: string
  /** eigene Tore, Gegentore */
  score: [number, number]
  /** Wettbewerb, z. B. "Bayernliga Süd" oder "DFB-Pokal" */
  comp: string
  attendance?: number
}

/** Bilanz und Rekorde der Trainerkarriere */
export interface ManagerStats {
  /** Spielklasse beim Karrierestart */
  startLevel: number
  /** Pflichtspiele (Liga und Pokal; Elfmeterschießen zählt als Unentschieden) */
  matches: number
  wins: number
  draws: number
  losses: number
  goalsFor: number
  goalsAgainst: number
  /** laufende Serien in der Liga */
  winStreak: number
  unbeaten: number
  bestWinStreak: number
  bestUnbeaten: number
  /** Ligaspiele ohne Gegentor in der laufenden Saison */
  cleanSheets: number
  /** ausverkaufte Liga-Heimspiele in der laufenden Saison */
  soldOut: number
  /** eigene Spieler des Spieltags in der laufenden Saison */
  ownPotm: number
  biggestWin: MatchRecord | null
  biggestLoss: MatchRecord | null
  recordCrowd: MatchRecord | null
  /** Siege nach mindestens zwei Toren Rückstand */
  comebacks: number
  shootoutWins: number
  /** Pokalsiege gegen Vereine, die mindestens drei Klassen höher spielen */
  giantKills: number
  promotedYouth: number
  cupWins: number
  /** Europapokalspiele und -titel (ganze Karriere) */
  euroMatches: number
  euroTitles: number
  meisterTitles: number
  /** Hattricks eigener Spieler und die meisten Tore eines eigenen Spielers in einem Pflichtspiel */
  hatTricks: number
  maxPlayerGoals: number
  /** Siege mit dem entscheidenden Tor ab der 88. Minute */
  lateWinners: number
  /** Tore eingewechselter Spieler */
  jokerGoals: number
  /** die meisten Tore (beide Seiten) in einem eigenen Pflichtspiel */
  maxMatchGoals: number
  /** größter aufgeholter Rückstand bei einem Sieg */
  bestComeback: number
  /** Ligaspiele in Folge ohne Gegentor */
  cleanStreak: number
  bestCleanStreak: number
  /** laufende Saison (Liga): Spiele, Remis, Niederlagen, Heimspiele, Heimniederlagen, Auswärtssiege */
  seasonGames: number
  seasonDraws: number
  seasonLosses: number
  homeGames: number
  homeLosses: number
  awayWins: number
  /** Transfers: Zugänge gegen Ablöse, Abgänge gegen Ablöse, Rekorde, ablösefreie Zugänge, Leihen */
  buys: number
  bestBuy: number
  sales: number
  bestSale: number
  freeSignings: number
  loans: number
  /** Zugänge in der laufenden Saison (Sommer und Winter) */
  seasonSignings: number
  /** höchste Ablöse für ein Eigengewächs */
  homegrownSale: number
  /** Entwicklung im eigenen Kader zum Saisonstart: größter Sprung, Spieler neu in der Weltklasse */
  bestGrowth: number
  worldClass: number
  /** höchstes Potenzial eines hochgezogenen Talents */
  bestPromotedPotential: number
  /** Nominierungen eigener Spieler für die A-Nationalmannschaft (gesamt, meiste in einer Pause, Eigengewächse) */
  intlCalls: number
  maxIntlCalls: number
  homegrownIntl: number
  /** Titel der eigenen Jugend: Meisterschaft (Endrunde), Junioren-Pokal, Junioren-Meisterpokal */
  youthChampion?: number
  youthCupWins?: number
  youthEuro?: number
  /** Trainerverträge mit mindestens marktüblichem Gehalt ausgehandelt */
  coachDeals?: number
  /** U23: Meisterschaften in der U23-Runde */
  u23Titles?: number
  /** Vereinslegenden in den Trainerstab geholt */
  legendHires?: number
  /** Derbys gespielt und gewonnen, Saisons mit beiden Liga-Derbys gegen denselben Rivalen gewonnen */
  derbies?: number
  derbyWins?: number
  derbyDoubles?: number
  /** längste Serie ohne Derbyniederlage gegen einen Rivalen */
  bestDerbyRun?: number
  /** eigene Spieler bei großen Turnieren */
  tournamentPlayers: number
}

/** Ewige Tabelle: [Name, Saisons, Siege, Unentschieden, Niederlagen, Tore, Gegentore, Meisterschaften] */
export type AllTimeRow = [string, number, number, number, number, number, number, number]

/** Freigeschalteter Erfolg */
export interface Unlock {
  season: string
  matchday: number
}

export interface CupTie {
  id: string
  homeId: string
  awayId: string
  /** neutraler Ort (DFB-Pokal-Finale in Berlin) */
  neutral?: boolean
  result?: MatchResult
}

export interface CupRound {
  name: string
  /** wird vor diesem Liga-Spieltag (Anzahl gespielter Spieltage der eigenen Liga) ausgetragen */
  at: number
  /** leer, solange die Runde noch nicht ausgelost ist */
  ties: CupTie[]
}

export type CupKind = 'dfb' | 'toto' | 'bezirk'

export interface Cup {
  kind: CupKind
  name: string
  rounds: CupRound[]
  /** Index der nächsten Runde (= rounds.length, wenn der Pokal entschieden ist) */
  current: number
  winnerId?: string
}

export type EuroKind = 'meister' | 'europa' | 'konferenz'

/** K.-o.-Duell im Europapokal: Hin- und Rückspiel, das Finale als einzelnes Spiel */
export interface EuroTie {
  id: string
  /** in der Ligaphase besser platziert: Rückspiel zu Hause */
  seedId: string
  otherId: string
  legs: CupTie[]
  winnerId?: string
}

/** Europapokal-Wettbewerb einer Saison (36 Vereine, Ligaphase mit 8 Spielen, dann K.-o.) */
export interface EuroComp {
  kind: EuroKind
  name: string
  teamIds: string[]
  /** Ligaphase: 8 Spieltage mit je 18 Spielen */
  league: CupTie[][]
  /** K.-o.-Runden: Play-offs, Achtelfinale, Viertelfinale, Halbfinale, Finale (leer, solange nicht ausgelost) */
  ko: EuroTie[][]
  /** Termine (gespielte Liga-Spieltage der eigenen Liga) der 17 Spieltage */
  at: number[]
  /** nächster Termin (= at.length, wenn entschieden) */
  current: number
  winnerId?: string
}

/** Relegationsduell (Hin- und Rückspiel) */
export interface PlayoffResult {
  label: string
  upperId: string
  lowerId: string
  legs: [number, number][]
  penalties?: [number, number]
  winnerId: string
}

/** Auf- und Abstiege zum Saisonende (werden mit der neuen Saison wirksam) */
export interface Transition {
  /** Team-ID → neue Liga-ID ('extern' = verlässt das Ligensystem, 'raus' = aufgelöst) */
  moves: Record<string, string>
  /** neue Vereine aus unteren Klassen bzw. anderen Regionalligen: Liga-ID → Anzahl */
  newcomers: Record<string, number>
  playoffs: PlayoffResult[]
  userMove: 'auf' | 'ab' | null
}

export interface JobOffer {
  teamId: string
  text: string
}

export interface ScoutReport {
  /** fertig, sobald so viele Spieltage gespielt sind */
  readyAt: number
  season: number
  /** Meldung wurde schon verschickt */
  delivered?: boolean
}

export type PressTopic = 'sieg' | 'remis' | 'niederlage' | 'serie' | 'krise' | 'vorschau' | 'unzufrieden' | 'wechsel' | 'druck'

/** Frage auf der Pressekonferenz; Text und Antworten entstehen aus Thema und Variante */
export interface PressQuestion {
  id: string
  topic: PressTopic
  variant: number
  playerId?: string
  opponentId?: string
  /** Serienlänge bei Sieges- und Niederlagenserien */
  count?: number
  /** gewählte Antwort */
  answered?: number
  reaction?: string
}

/** Pressekonferenz vor dem nächsten Ligaspiel */
export interface PressConference {
  season: number
  /** nach so vielen gespielten Spieltagen */
  matchday: number
  questions: PressQuestion[]
}

/** Ankündigung auf der Pressekonferenz, die später überprüft wird */
export interface PressPromise {
  kind: 'sieg' | 'aussenseiter' | 'ungeschlagen' | 'einsatz'
  playerId?: string
  opponentId?: string
  /** wird spätestens mit diesem Ligaspieltag (Nummer) entschieden */
  due: number
}

/** Laufende Vertragsgespräche mit einem eigenen Spieler */
export type LicenseStatus = 'erteilt' | 'auflagen' | 'verweigert'

export interface License {
  season: number
  status: LicenseStatus
  /** geforderte Liquidität bis zur Winterpause (bei Auflagen; 0 = keine) */
  reserve: number
  /** geforderte Stufe der Akademie bis zur Winterpause (Nachwuchsleistungszentrum in der 1. und 2. Liga) */
  academy?: number
  /** Auflage geprüft und erfüllt? */
  checked?: boolean
  met?: boolean
}

export interface ContractTalk {
  playerId: string
  season: number
  /** gescheiterte Angebote */
  attempts: number
  /** Gegenforderung des Spielers (clause: Faktor der Ausstiegsklausel, 0 = keine) */
  counter?: { salary: number; years: number; clause?: number }
  /** Gespräche bis Saisonende abgebrochen */
  closed?: boolean
}

/** Vorabvertrag: Der Spieler wechselt zur neuen Saison ablösefrei */
export interface PreContract {
  playerId: string
  /** Name für Meldungen und Listen */
  name: string
  position: Position
  /** Verein bei der Unterschrift */
  fromId: string
  /** neuer Verein */
  toId: string
  /** Gehalt pro Saison im neuen Vertrag */
  salary: number
  /** Laufzeit ab der neuen Saison */
  years: number
  season: number
}

/** Ein KI-Verein will einen eigenen Spieler mit auslaufendem Vertrag per Vorabvertrag holen */
export interface PreContractInterest {
  playerId: string
  teamId: string
  salary: number
  years: number
  /** Nach diesem Ligaspieltag unterschreibt er, wenn bis dahin nicht verlängert ist */
  deadline: number
}

export type StaffRole = 'co' | 'torwart' | 'physio' | 'scout' | 'jugend'

/** Mitarbeiter im Trainerstab (Stufe 1–3) */
export interface StaffMember {
  name: string
  level: number
  /** Vereinslegende (ID aus src/engine/legends.ts) */
  legendId?: string
}

/** Eintrag im Transferticker */
export interface TransferRecord {
  id: string
  season: number
  /** gespielte Spieltage der eigenen Liga beim Wechsel (0 = Sommerpause) */
  matchday: number
  player: string
  position: Position
  age: number
  strength: number
  /** null = vereinslos */
  fromId: string | null
  toId: string
  fee: number
  /** Topwechsel aus anderen Ligen (Spieler ohne Datensatz) */
  flavor?: boolean
  /** Leihgeschäft (fee = Leihgebühr) */
  loan?: boolean
  /** abgebender Verein ohne Datensatz (z. B. im Ausland) */
  fromName?: string
}

/** Gerücht vor einem Transferfenster */
export interface TransferRumor {
  id: string
  season: number
  matchday: number
  /** Spieler mit Datensatz (fehlt bei Topwechsel-Gerüchten) */
  playerId?: string
  player: string
  position: Position
  fromId: string
  toId: string
  status: 'offen' | 'wahr' | 'geplatzt'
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
  /** Region für die Amateurligen (in Bayern der Bezirk) */
  bezirk: string
  /** alle Ligen inklusive Jugendliga */
  leagues: League[]
  /** Pokalwettbewerbe der Saison (DFB-Pokal, Landespokal, Kreis- bzw. Bezirkspokal) */
  cups: Cup[]
  transition: Transition | null
  jobOffers: JobOffer[]
  /** Scout-Aufträge: Spieler-ID → Bericht */
  scouting: Record<string, ScoutReport>
  /** Jugendscouting-Stufe 0–3 */
  youthScout: number
  /** Sichtungstag der laufenden Saison */
  youthTrial?: YouthTrial
  /** Ehrentafel: aus der eigenen Jugend aufgerückte Spieler je Verein */
  graduates?: Record<string, Graduate[]>
  /** letzte Änderung am Ruf der Akademie (zum Saisonstart) */
  repChange?: { season: number; delta: number; reasons: string[] }
  /** Wettbewerbe der eigenen Jugend (laufende und vorige Saison) */
  youthCups?: YouthCup[]
  /** Vertrag des Trainers mit dem aktuellen Verein */
  coachContract?: CoachContract
  /** Privatleben des Trainers: Konto, Immobilien, Aktien, Luxus */
  privateLife?: PrivateLife
  /** Derbybilanzen je "eigener Verein:Gegner" */
  derbies?: Record<string, DerbyRecord>
  /** zuletzt angekündigtes Derby ("Saison:Spiel-ID") */
  /** eigene zweite Mannschaft (U23) */
  second?: SecondTeam
  /** Auslandsscouting */
  abroad?: AbroadState
  /** Schwierigkeitsgrad (fehlt = normal) */
  difficulty?: Difficulty
  /** Szenario dieser Karriere */
  scenario?: ScenarioRun
  /** Meilensteine für die Vereinschronik (Stadion, Anlagen, Akademie …) */
  milestones?: Milestone[]
  derbyAnnounced?: string
  /** Anteil des Kaderetats für Gehälter (0,5–1; der Rest ist für Ablösen) */
  wageShare: number
  /** Stufe der letzten Vorstandsmahnung zum Etat (für Meldungen ohne Wiederholung) */
  etatWarning?: number
  /**
   * Schonfrist nach Abstieg oder Vereinswechsel: Gehälter bis zu diesem Betrag
   * akzeptiert der Vorstand in dieser Saison (die übernommenen Verträge)
   */
  etatGrace?: number
  /** Vorabverträge (in beide Richtungen), erledigt zum Saisonstart */
  preContracts?: PreContract[]
  /** Anfragen von KI-Vereinen für eigene Spieler mit auslaufendem Vertrag */
  preInterest?: PreContractInterest[]
  /** Verbindlichkeiten des eigenen Vereins (unbezahlte Rechnungen) */
  debt?: number
  /** Saison der letzten Insolvenz */
  insolvency?: number
  /** Lizenz für die Saison `season` (nur 1. bis 3. Liga) */
  license?: License
  /** Trainingsschwerpunkt des eigenen Vereins */
  training: TrainingFocus
  /** Preisstufe der Eintrittskarten (Index in TICKET_LEVELS, 2 = normal) */
  ticket: number
  stadiumBuild: StadiumBuild | null
  /** gewählter Hauptsponsor der Saison */
  sponsor: SponsorDeal | null
  /** Angebote, solange noch kein Hauptsponsor gewählt ist */
  sponsorOffers: SponsorDeal[]
  /** Nebensponsoren mit Vertrag (Stadionname, Banden, Ärmel, Ausrüster, Trainingsanzug, VIP) */
  sideDeals?: SideDeal[]
  /** Angebote für freie Werbeflächen (gelten bis Saisonende) */
  sideOffers?: SideDeal[]
  /** Pokalsieger der Vorsaison: Landespokalsieger spielt im DFB-Pokal, Kreispokalsieger im Landespokal */
  cupWinners: Partial<Record<CupKind, string>>
  /** Bilanz und Rekorde des Trainers */
  stats: ManagerStats
  /** Spieler des Spieltags der laufenden Saison */
  potm: PotmEntry[]
  /** Ewige Tabellen: Liga-ID → Team-ID → Zeile */
  allTime: Record<string, Record<string, AllTimeRow>>
  /** Erfolg-ID → Zeitpunkt der Freischaltung */
  achievements: Record<string, Unlock>
  /** Pressekonferenz vor dem nächsten Ligaspiel */
  press: PressConference | null
  /** offene Ankündigungen aus Pressekonferenzen */
  promises: PressPromise[]
  /** Vertragsgespräche der laufenden Saison */
  contractTalks: ContractTalk[]
  /** Trainerstab des eigenen Vereins */
  staff: Partial<Record<StaffRole, StaffMember>>
  /** Transferticker (laufende und letzte Saison) */
  transferLog: TransferRecord[]
  /** Gerüchte vor den Transferfenstern */
  rumors: TransferRumor[]
  /** Europapokal-Wettbewerbe der Saison */
  euro: EuroComp[]
  /** Titelträger der Vorsaison (Startplätze für die nächste) */
  euroWinners: Partial<Record<EuroKind, string>>
  /** Vereinsmuseum: Team-ID → Rekordspieler aller Vereine, die du trainiert hast */
  legends?: Record<string, Legend[]>
  /** Fans des eigenen Vereins (fehlt = Ausgangsstimmung) */
  fans?: FanState
  /** Saisonvorschau der eigenen Liga, zum Saisonstart erstellt */
  preview?: SeasonPreview
  /** gespeicherte eigene Formationen */
  formations?: SavedFormation[]
  /** erfundene Trainer der anderen Vereine (fehlt = wird aus den Vereinen erzeugt) */
  coaches?: CoachRecord[]
  /** Trainerkarussell der laufenden und letzten Saison */
  coachMoves?: CoachMove[]
}

/** Erfundener Trainer eines anderen Vereins mit eigener Karriere */
export interface CoachRecord {
  id: string
  name: string
  age: number
  /** null = vereinslos */
  teamId: string | null
  /** Spielklasse der letzten Station */
  level: number
  /** höchste bisher trainierte Klasse */
  peak: number
  /** Ruf aus der Karriere ohne Grundruf der Klasse, gealtert wie beim eigenen Ruf */
  points: number
  /** Meisterschaften, Pokal- und Europapokalsiege */
  titles: number
  /** Ruf vor der letzten Saisonbilanz (für ▲▼) */
  prev?: number
  /** im Amt seit dieser Saison … */
  since: number
  /** … und diesem Spieltag der eigenen Liga (0 = Sommerpause) */
  sinceMatchday: number
  /** vereinslos seit so vielen Sommern */
  idle?: number
  /** letzter Verein nach einer Entlassung (stellt ihn nicht wieder ein) */
  formerTeamId?: string
}

/** Ereignis im Trainerkarussell */
export interface CoachMove {
  id: string
  season: number
  /** gespielte Spieltage der eigenen Liga (0 = Sommerpause) */
  matchday: number
  coach: string
  kind: 'entlassen' | 'ruhestand' | 'neu'
  /** betroffener Verein (bei „neu“ der neue Verein) */
  teamId: string
  /** bei „neu“: vorheriger Verein (null = vereinslos oder neu im Geschäft) */
  fromId?: string | null
}

export interface SavedFormation {
  name: string
  code: CustomFormation
}

/** Prognose der Experten zum Saisonstart */
export interface SeasonPreview {
  season: number
  leagueId: string
  /** getippte Reihenfolge, Favorit zuerst */
  order: string[]
  /** Anzahl der Abstiegskandidaten am Ende von order */
  danger: number
  /** Geheimtipp aus dem Mittelfeld der Prognose */
  tip: string | null
}

/** Stimmung der Fans des eigenen Vereins */
export interface FanState {
  /** 0–100, Ausgangswert 60 */
  mood: number
  /** Fanprotest läuft (beginnt unter 25, endet ab 35) */
  protest: boolean
  /** jüngste Gründe für Stimmungswechsel, neueste zuerst */
  log: FanEntry[]
  /** noch nicht verbuchter Bruchteil der Wirkung auf das Vorstandsvertrauen */
  carry?: number
  /** Halbserie des letzten Fantags, z. B. "3-1" */
  fanDay?: string
  /** Stimmung nach jedem Ligaspieltag (Spieltag 0 = Saisonstart), laufende und letzte Saison */
  trend?: FanPoint[]
}

export interface FanPoint {
  season: number
  matchday: number
  mood: number
}

export interface FanEntry {
  season: number
  matchday: number
  delta: number
  text: string
}

/** Wettbewerbe der eigenen Jugend */
export type YouthCupKind = 'pokal' | 'endrunde' | 'europa'

export interface YouthCupTeam {
  id: string
  name: string
  short: string
  /** Stärke (das eigene Team wird aus dem Kader berechnet) */
  rating: number
  own?: boolean
}

export interface YouthCupMatch {
  a: string
  b: string
  ga?: number
  gb?: number
  /** Elfmeterschießen nach Unentschieden */
  pens?: [number, number]
  /** Tore (nur im Spiel des eigenen Teams) */
  events?: MatchEvent[]
}

export interface YouthCupRound {
  name: string
  /** gespielt nach diesem Spieltag der eigenen Liga */
  at: number
  matches: YouthCupMatch[]
}

export interface YouthCup {
  id: string
  kind: YouthCupKind
  season: number
  group: YouthGroup
  name: string
  teams: YouthCupTeam[]
  rounds: YouthCupRound[]
  /** nächste Runde (= rounds.length, wenn entschieden) */
  current: number
  winnerId?: string
}

/** Prämien im Trainervertrag (je Saison, beim Eintreten) */
export interface CoachBonuses {
  promotion: number
  title: number
  objective: number
}

export interface CoachContract {
  teamId: string
  /** Gehalt je Saison */
  salary: number
  /** letzte Saison des Vertrags */
  until: number
  bonuses: CoachBonuses
  /** Abfindung bei Entlassung: Anteil der restlichen Gehälter (0–1) */
  severance: number
  /** Verhandlungen in dieser Saison */
  talks?: { season: number; attempts: number }
}

/** Gewünschte Bedingungen beim Verhandeln */
export interface CoachTerms {
  salary: number
  years: number
  bonuses: CoachBonuses
  severance: number
}

export interface OwnedAsset {
  /** eindeutige Nummer */
  uid: string
  /** Eintrag im Katalog */
  id: string
  /** Kaufpreis */
  price: number
  /** aktueller Wert */
  value: number
  season: number
}

export interface PrivateEntry {
  season: number
  matchday: number
  amount: number
  text: string
}

export interface PrivateLife {
  cash: number
  properties: OwnedAsset[]
  luxury: OwnedAsset[]
  /** Aktien: Stückzahl und Einstandswert */
  shares: Record<string, { count: number; cost: number }>
  /** aktuelle Kurse */
  prices: Record<string, number>
  /** Kursverlauf der Saison je Aktie (Index = Spieltag, 0 = Saisonstart) */
  priceHistory: Record<string, number[]>
  /** Vermögen je Spieltag dieser Saison */
  wealthHistory: number[]
  /** Spieltag des ersten Eintrags in den Verläufen (älterer Spielstand: mitten in der Saison) */
  historyFrom?: number
  /** letzte Buchungen */
  log: PrivateEntry[]
  /** Summen der laufenden Saison nach Art */
  seasonSums?: Record<string, number>
}

/** Bilanz in Derbys gegen einen Rivalen */
/** Meilenstein für die Vereinschronik */
export interface Milestone {
  season: number
  /** gespielte Ligaspieltage */
  matchday: number
  teamId: string
  kind: 'verein' | 'spieler'
  title: string
  text?: string
  /** 3 = großer Meilenstein, 1 = Randnotiz */
  weight: 1 | 2 | 3
}

/** Schwierigkeitsgrad einer Karriere */
export type Difficulty = 'leicht' | 'normal' | 'schwer'

/** Laufendes Szenario (Herausforderung) dieser Karriere */
export interface ScenarioRun {
  /** Szenario (src/engine/scenarios.ts) */
  id: string
  /** eindeutig je Karriere: für den spielstandübergreifenden Fortschritt */
  runId: string
  difficulty: Difficulty
  /** Das Szenario gilt für diesen Verein */
  clubId: string
  clubName: string
  startSeason: number
  /** letzte erlaubte Saison (Nummer) */
  deadline: number
  status: 'laeuft' | 'geschafft' | 'gescheitert'
  /** Saison, in der es entschieden wurde */
  ended?: string
  /** gebrauchte Saisons */
  seasons?: number
  /** Grund des Scheiterns */
  reason?: string
}

/** Auslandsscouting */
export type AbroadFocus = 'talente' | 'schnaeppchen' | 'verstaerkung'

export interface AbroadMission {
  id: string
  /** Länderkürzel (src/data/abroad.ts) */
  country: string
  focus: AbroadFocus
  position?: Position
  season: number
  /** Bericht nach diesem Ligaspieltag */
  readyAt: number
  cost: number
}

export interface AbroadFind {
  id: string
  missionId: string
  country: string
  focus: AbroadFocus
  /** Verein im Ausland (Name) */
  club: string
  /** Spieler, erst mit der Verpflichtung in state.players */
  player: Player
  fee: number
  salary: number
  /** geschätzte Spannen */
  strength: [number, number]
  potential: [number, number]
  season: number
  /** bis zu diesem Stand zu haben (Ende des nächsten Transferfensters) */
  expires: { season: number; played: number }
}

export interface AbroadState {
  missions: AbroadMission[]
  finds: AbroadFind[]
  /** bereiste Länder */
  visited: string[]
  /** aus dem Ausland verpflichtete Spieler */
  signed?: number
}

/** Einsätze in der U23 (laufende Saison) */
export interface SecondStats {
  apps: number
  goals: number
  assists: number
}

/** Eigene zweite Mannschaft */
export interface SecondTeam {
  clubId: string
  /** gegründet in dieser Saison */
  founded: number
  stats: Record<string, SecondStats>
  /** in den Profikader hochgezogene U23-Spieler (je Spieler einmal) */
  promoted: string[]
  history: { season: number; league: string; place: number; size: number; points: number }[]
}

export interface DerbyRecord {
  name: string
  played: number
  won: number
  drawn: number
  lost: number
  goalsFor: number
  goalsAgainst: number
  /** Spiele ohne Niederlage in Folge */
  unbeaten?: number
  last?: { season: number; own: number; opp: number; home: boolean; comp: string }
  /** Ligasiege der Saison zu Hause und auswärts */
  seasonWins?: { season: number; home: boolean; away: boolean; double?: boolean }
}

// Erfolge: werden nach jedem Spieltag, zum Saisonstart, beim Jobwechsel und
// beim Hochziehen von Talenten geprüft und bleiben dauerhaft freigeschaltet.
// Erfolge zum Kader, zum Stadion und zu den Finanzen zählen nur, was in der
// eigenen Amtszeit passiert ist: Wer bei einem großen Verein anfängt, bekommt
// sie nicht schon beim Start geschenkt.
import type { GameState, Player, SeasonSummary, TableRow } from '../types'
import { academyRep, activeDepts, DEPTS, MAX_ACADEMY } from './academy'
import { coachRanking } from './coaches'
import { cupResultText } from './cup'
import { EURO_NAMES, euroResultText, KO_NAMES } from './euro'
import { facilityLevel, MAX_FACILITY } from './facilities'
import { clubRecord, fansOf } from './fans'
import { activeSideDeals, seasonFinances } from './finance'
import { squadOf, teamById, userLeague, winterBreak } from './query'
import { STAFF_ROLES, staffLevel } from './staff'
import { LAST_PLACE_GOAL, leagueTable } from './table'
import { youthLeague, youthTeam } from './youth'
import { netWorth, privateOf } from './privatelife'
import { legendsOnStaff } from './legends'

export type AchievementGroup = 'Spiele' | 'Saison' | 'Pokal' | 'Europa' | 'Spieler' | 'Nachwuchs' | 'Transfers' | 'Finanzen' | 'Verein' | 'Karriere'

export interface Achievement {
  id: string
  title: string
  text: string
  group: AchievementGroup
  done: (s: GameState) => boolean
  /** Fortschritt bei Zähl-Erfolgen: [erreicht, Ziel] */
  progress?: (s: GameState) => [number, number]
}

export const ACHIEVEMENT_GROUPS: AchievementGroup[] = ['Spiele', 'Saison', 'Pokal', 'Europa', 'Spieler', 'Nachwuchs', 'Transfers', 'Finanzen', 'Verein', 'Karriere']

// ---------------------------------------------------------------- Hilfen

/** Zwischenspeicher für einen Prüflauf (Tabelle, Kader, Rangliste werden nur einmal berechnet) */
let run: { state: GameState; cache: Map<string, unknown> } | null = null

function memo<T>(s: GameState, key: string, fn: () => T): T {
  if (run?.state !== s) return fn()
  if (!run.cache.has(key)) run.cache.set(key, fn())
  return run.cache.get(key) as T
}

/** Saisons, die der Trainer bis zum Ende betreut hat */
function managed(s: GameState): SeasonSummary[] {
  return s.history.filter((h) => !h.dismissedAt)
}

/** Längste Folge aufeinanderfolgender Saisons, die eine Bedingung erfüllen */
function longestRun(list: SeasonSummary[], ok: (h: SeasonSummary) => boolean): number {
  let best = 0
  let len = 0
  let prev: SeasonSummary | undefined
  for (const h of list) {
    const follows = prev && h.season === prev.season + 1
    len = ok(h) ? (follows && ok(prev!) ? len + 1 : 1) : 0
    best = Math.max(best, len)
    prev = h
  }
  return best
}

/** Zwei direkt aufeinanderfolgende betreute Saisons, die zusammen eine Bedingung erfüllen */
function followedBy(s: GameState, ok: (a: SeasonSummary, b: SeasonSummary) => boolean): boolean {
  const list = managed(s)
  return list.some((a, i) => i + 1 < list.length && list[i + 1].season === a.season + 1 && ok(a, list[i + 1]))
}

/** Abgeschlossene Saisons in Folge beim aktuellen Verein */
export function seasonsAtClub(s: Pick<GameState, 'history' | 'userTeamId'>): number {
  let n = 0
  for (let i = s.history.length - 1; i >= 0; i--) {
    const h = s.history[i]
    if (h.teamId !== s.userTeamId || h.dismissed) break
    n++
  }
  return n
}

/** Spielklasse, die der Trainer mindestens erreicht hat (1 = Bundesliga) */
function reached(s: GameState, level: number): boolean {
  return s.history.some((h) => h.level <= level) || (!s.gameOver && userLeague(s).level <= level)
}

function reachedBundesliga(s: GameState): boolean {
  return reached(s, 1)
}

/** Meister, obwohl der Vorstand nur den Klassenerhalt erwartet hat */
function underdogTitle(h: SeasonSummary): boolean {
  return h.place === 1 && (h.objective.kind === 'klassenerhalt' || h.objective.label === LAST_PLACE_GOAL)
}

const won = (text?: string) => !!text && text.endsWith(': Sieger')
const titles = (s: GameState) => managed(s).filter((h) => h.place === 1)

/** Eigener Kader (leer ohne Verein) */
function squad(s: GameState): Player[] {
  return memo(s, 'squad', () => (s.gameOver ? [] : squadOf(s, s.userTeamId)))
}

const most = (s: GameState, get: (p: Player) => number) => Math.max(0, ...squad(s).map(get))

interface OwnRow {
  row: TableRow
  place: number
  table: TableRow[]
  rounds: number
}

/** Eigene Zeile in der Ligatabelle der laufenden Saison */
function ownRow(s: GameState): OwnRow | null {
  return memo(s, 'row', () => {
    if (s.gameOver) return null
    const league = userLeague(s)
    const table = leagueTable(s, league)
    const i = table.findIndex((r) => r.teamId === s.userTeamId)
    return i < 0 ? null : { row: table[i], place: i + 1, table, rounds: league.matchdays.length }
  })
}

/** Saison ist vorbei und der Trainer hat alle Ligaspiele selbst betreut */
function fullSeason(s: GameState): OwnRow | null {
  if (!s.seasonEnded) return null
  const r = ownRow(s)
  return r && (s.stats.seasonGames ?? 0) >= r.rounds ? r : null
}

/** Vorsprung des Meisters auf den Zweiten nach einer ganz betreuten Saison (null = nicht Meister) */
function titleMargin(s: GameState): number | null {
  const r = fullSeason(s)
  return r && r.place === 1 && r.table.length > 1 ? r.row.points - r.table[1].points : null
}

/** Schnitt pro Ligaspiel nach einer ganz betreuten Saison */
function perGame(s: GameState, get: (r: TableRow) => number): number | null {
  const r = fullSeason(s)
  return r && r.row.played > 0 ? get(r.row) / r.row.played : null
}

/** Pokal- und Europapokal-Ergebnisse aller betreuten Saisons und der laufenden */
function cupTexts(s: GameState): string[] {
  const current = s.seasonEnded || s.gameOver ? undefined : cupResultText(s)
  return [...managed(s).map((h) => h.cup), current].filter((t): t is string => !!t)
}

function euroTexts(s: GameState): string[] {
  const current = s.seasonEnded || s.gameOver ? undefined : euroResultText(s)
  return [...managed(s).map((h) => h.euro), current].filter((t): t is string => !!t)
}

/** Erreichte Runde im Europapokal: 0 Play-offs … 4 Finale, 5 Sieger, -1 Ligaphase */
export function euroStage(text: string): number {
  if (won(text)) return KO_NAMES.length
  return KO_NAMES.indexOf(text.slice(text.lastIndexOf(': ') + 2))
}

const bestEuroStage = (s: GameState) => Math.max(-1, ...euroTexts(s).map(euroStage))

/** Platz des Trainers in der Gesamtrangliste (sie ändert sich nur zum Saisonwechsel) */
function rank(s: GameState): number {
  return memo(s, 'rank', () => {
    if (s.gameOver || !(s.seasonEnded || s.season.played === 0)) return Infinity
    return coachRanking(s).findIndex((c) => c.you) + 1 || Infinity
  })
}

/** Stadion über eine Marke ausgebaut (die Marke wurde durch eigene Ausbauten überschritten) */
export function stadiumBuilt(s: GameState, seats: number): boolean {
  if (s.gameOver) return false
  const st = teamById(s, s.userTeamId).stadium
  return st.capacity >= seats && st.capacity - (st.built ?? 0) < seats
}

/** Überschuss der abgeschlossenen Saison (nur bei ganz betreuter Saison) */
function seasonProfit(s: GameState): number {
  if (!fullSeason(s)) return -Infinity
  const f = seasonFinances(s)
  return f.totalIncome + f.totalExpenses
}

/** Vereine, die der Trainer betreut hat, in zeitlicher Folge (direkte Wiederholungen zusammengefasst) */
export function clubPath(s: Pick<GameState, 'history' | 'gameOver' | 'userTeamId'>): string[] {
  const ids = [...s.history.map((h) => h.teamId), ...(s.gameOver ? [] : [s.userTeamId])]
  return ids.filter((id, i) => i === 0 || id !== ids[i - 1])
}

/** Zähl-Erfolg: erfüllt ab `target`, mit Fortschritt */
function counter(get: (s: GameState) => number, target: number): Pick<Achievement, 'done' | 'progress'> {
  return { done: (s) => get(s) >= target, progress: (s) => [Math.min(get(s), target), target] }
}

const activeDeals = (s: GameState) => (s.gameOver ? 0 : activeSideDeals(s).length)

// ---------------------------------------------------------------- Liste

export const ACHIEVEMENTS: Achievement[] = [
  // Spiele
  { id: 'erster-sieg', group: 'Spiele', title: 'Erster Sieg', text: 'Gewinne dein erstes Pflichtspiel.', done: (s) => s.stats.wins >= 1 },
  { id: 'serie', group: 'Spiele', title: 'Siegesserie', text: 'Gewinne 5 Ligaspiele in Folge.', ...counter((s) => s.stats.bestWinStreak, 5) },
  { id: 'siegeslauf', group: 'Spiele', title: 'Siegeslauf', text: 'Gewinne 10 Ligaspiele in Folge.', ...counter((s) => s.stats.bestWinStreak, 10) },
  { id: 'ungeschlagen', group: 'Spiele', title: 'Ungeschlagen', text: 'Bleibe 10 Ligaspiele in Folge ohne Niederlage.', ...counter((s) => s.stats.bestUnbeaten, 10) },
  { id: 'unaufhaltsam', group: 'Spiele', title: 'Unaufhaltsam', text: 'Bleibe 25 Ligaspiele in Folge ohne Niederlage.', ...counter((s) => s.stats.bestUnbeaten, 25) },
  {
    id: 'kantersieg',
    group: 'Spiele',
    title: 'Kantersieg',
    text: 'Gewinne ein Spiel mit mindestens 5 Toren Unterschied.',
    done: (s) => !!s.stats.biggestWin && s.stats.biggestWin.score[0] - s.stats.biggestWin.score[1] >= 5,
  },
  {
    id: 'schuetzenfest',
    group: 'Spiele',
    title: 'Schützenfest',
    text: 'Gewinne ein Spiel mit mindestens 8 Toren Unterschied.',
    done: (s) => !!s.stats.biggestWin && s.stats.biggestWin.score[0] - s.stats.biggestWin.score[1] >= 8,
  },
  { id: 'torfestival', group: 'Spiele', title: 'Torfestival', text: 'Bestreite ein Pflichtspiel mit mindestens 8 Toren.', done: (s) => (s.stats.maxMatchGoals ?? 0) >= 8 },
  { id: 'comeback', group: 'Spiele', title: 'Comeback', text: 'Gewinne ein Spiel nach zwei Toren Rückstand.', done: (s) => s.stats.comebacks >= 1 },
  { id: 'wunder', group: 'Spiele', title: 'Das Wunder', text: 'Gewinne ein Spiel nach drei Toren Rückstand.', done: (s) => (s.stats.bestComeback ?? 0) >= 3 },
  { id: 'last-minute', group: 'Spiele', title: 'Last-Minute-Sieg', text: 'Erziele das Siegtor ab der 88. Minute.', done: (s) => (s.stats.lateWinners ?? 0) >= 1 },
  { id: 'nervenkitzel', group: 'Spiele', title: 'Nervenkitzel', text: 'Gewinne 5 Spiele mit einem Siegtor ab der 88. Minute.', ...counter((s) => s.stats.lateWinners ?? 0, 5) },
  { id: 'joker', group: 'Spiele', title: 'Goldenes Händchen', text: 'Ein Einwechselspieler trifft.', done: (s) => (s.stats.jokerGoals ?? 0) >= 1 },
  { id: 'jokerbank', group: 'Spiele', title: 'Bank mit Biss', text: 'Deine Einwechselspieler treffen 15-mal.', ...counter((s) => s.stats.jokerGoals ?? 0, 15) },
  { id: 'mauer', group: 'Spiele', title: 'Die Mauer', text: 'Spiele in einer Saison 8-mal zu null in der Liga.', ...counter((s) => s.stats.cleanSheets, 8) },
  { id: 'zu-null-serie', group: 'Spiele', title: 'Bollwerk', text: 'Spiele 5 Ligaspiele in Folge zu null.', ...counter((s) => s.stats.bestCleanStreak ?? 0, 5) },
  { id: 'zweite-mannschaft', group: 'Verein', title: 'Unterbau', text: 'Gründe eine zweite Mannschaft (U23).', done: (s) => !!s.second },
  { id: 'u23-meister', group: 'Verein', title: 'Reservemeister', text: 'Gewinne mit der U23 ihre Runde.', done: (s) => (s.stats.u23Titles ?? 0) >= 1 },
  { id: 'sprungbrett', group: 'Verein', title: 'Sprungbrett', text: 'Hole fünf Spieler aus der U23 in den Profikader.', ...counter((s) => s.second?.promoted.length ?? 0, 5) },
  { id: 'heimkehr', group: 'Verein', title: 'Heimkehr', text: 'Hole eine Vereinslegende in den Trainerstab.', done: (s) => (s.stats.legendHires ?? 0) >= 1 },
  { id: 'legendenstab', group: 'Verein', title: 'Stab der Legenden', text: 'Beschäftige drei Vereinslegenden gleichzeitig im Trainerstab.', ...counter((s) => legendsOnStaff(s), 3) },
  { id: 'derbysieger', group: 'Spiele', title: 'Derbysieger', text: 'Gewinne ein Derby.', done: (s) => (s.stats.derbyWins ?? 0) >= 1 },
  { id: 'derbyheld', group: 'Spiele', title: 'Derbyheld', text: 'Gewinne 10 Derbys.', ...counter((s) => s.stats.derbyWins ?? 0, 10) },
  { id: 'herr-der-stadt', group: 'Spiele', title: 'Herr der Stadt', text: 'Gewinne in einer Saison beide Ligaderbys gegen denselben Rivalen.', done: (s) => (s.stats.derbyDoubles ?? 0) >= 1 },
  { id: 'derby-serie', group: 'Spiele', title: 'Angstgegner', text: 'Bleibe gegen einen Rivalen 5 Derbys in Folge ungeschlagen.', ...counter((s) => s.stats.bestDerbyRun ?? 0, 5) },

  // Saison
  {
    id: 'tabellenfuehrer',
    group: 'Saison',
    title: 'Ganz oben',
    text: 'Stehe nach einem Ligaspieltag auf Platz 1.',
    done: (s) => (s.stats.seasonGames ?? 0) >= 1 && ownRow(s)?.place === 1,
  },
  {
    id: 'herbstmeister',
    group: 'Saison',
    title: 'Herbstmeister',
    text: 'Stehe zur Winterpause auf Platz 1.',
    done: (s) => !s.gameOver && s.season.played === winterBreak(s) && (s.stats.seasonGames ?? 0) >= 1 && ownRow(s)?.place === 1,
  },
  { id: 'aufstieg', group: 'Saison', title: 'Aufsteiger', text: 'Steige in die nächsthöhere Liga auf.', done: (s) => managed(s).some((h) => h.move === 'auf') },
  {
    id: 'durchmarsch',
    group: 'Saison',
    title: 'Durchmarsch',
    text: 'Steige zweimal in Folge auf.',
    done: (s) => longestRun(managed(s), (h) => h.move === 'auf') >= 2,
  },
  {
    id: 'durchmarsch-3',
    group: 'Saison',
    title: 'Durchmarsch hoch drei',
    text: 'Steige dreimal in Folge auf.',
    done: (s) => longestRun(managed(s), (h) => h.move === 'auf') >= 3,
  },
  { id: 'aufstiege-5', group: 'Saison', title: 'Fahrstuhl nach oben', text: 'Steige insgesamt 5-mal auf.', ...counter((s) => managed(s).filter((h) => h.move === 'auf').length, 5) },
  {
    id: 'relegation',
    group: 'Saison',
    title: 'Nachsitzen bestanden',
    text: 'Gewinne ein Relegationsduell.',
    done: (s) => s.seasonEnded && !!s.transition?.playoffs.some((p) => p.winnerId === s.userTeamId),
  },
  {
    id: 'wiederaufstieg',
    group: 'Saison',
    title: 'Direkter Wiederaufstieg',
    text: 'Steige direkt nach einem Abstieg wieder auf.',
    done: (s) => followedBy(s, (a, b) => a.move === 'ab' && b.move === 'auf'),
  },
  {
    id: 'etabliert',
    group: 'Saison',
    title: 'Angekommen',
    text: 'Halte nach einem Aufstieg mit demselben Verein die Klasse.',
    done: (s) => followedBy(s, (a, b) => a.move === 'auf' && b.teamId === a.teamId && b.move !== 'ab' && !b.dismissed),
  },
  { id: 'meister', group: 'Saison', title: 'Meister', text: 'Werde Meister deiner Liga.', done: (s) => titles(s).length >= 1 },
  { id: 'meister-3', group: 'Saison', title: 'Serienmeister', text: 'Werde 3-mal Meister.', ...counter((s) => titles(s).length, 3) },
  {
    id: 'meister-klassen',
    group: 'Saison',
    title: 'Meister aller Klassen',
    text: 'Werde in drei verschiedenen Spielklassen Meister.',
    ...counter((s) => new Set(titles(s).map((h) => h.level)).size, 3),
  },
  {
    id: 'underdog',
    group: 'Saison',
    title: 'Meister mit dem Abstiegskandidaten',
    text: 'Werde Meister, obwohl der Vorstand nur den Klassenerhalt erwartet.',
    done: (s) => managed(s).some(underdogTitle),
  },
  { id: 'souveraen', group: 'Saison', title: 'Souverän', text: 'Werde Meister mit mindestens 10 Punkten Vorsprung.', done: (s) => (titleMargin(s) ?? -1) >= 10 },
  { id: 'herzschlag', group: 'Saison', title: 'Herzschlagfinale', text: 'Werde Meister mit höchstens einem Punkt Vorsprung.', done: (s) => (titleMargin(s) ?? 99) <= 1 },
  { id: 'unbesiegt', group: 'Saison', title: 'Die Unbesiegbaren', text: 'Bleibe eine ganze Saison in der Liga ohne Niederlage.', done: (s) => !!fullSeason(s) && (s.stats.seasonLosses ?? 0) === 0 },
  {
    id: 'festung',
    group: 'Saison',
    title: 'Festung',
    text: 'Verliere in einer ganzen Saison kein Liga-Heimspiel.',
    done: (s) => !!fullSeason(s) && (s.stats.homeGames ?? 0) > 0 && (s.stats.homeLosses ?? 0) === 0,
  },
  { id: 'reisekoenig', group: 'Saison', title: 'Reisekönig', text: 'Gewinne in einer Saison 10 Auswärtsspiele in der Liga.', ...counter((s) => s.stats.awayWins ?? 0, 10) },
  { id: 'remiskoenig', group: 'Saison', title: 'Remiskönig', text: 'Spiele in einer Saison 12-mal unentschieden in der Liga.', ...counter((s) => s.stats.seasonDraws ?? 0, 12) },
  {
    id: 'punktejaeger',
    group: 'Saison',
    title: 'Punktejäger',
    text: 'Hole in einer ganzen Saison im Schnitt mindestens 2,4 Punkte pro Ligaspiel.',
    done: (s) => (perGame(s, (r) => r.points) ?? 0) >= 2.4,
  },
  {
    id: 'torfabrik',
    group: 'Saison',
    title: 'Torfabrik',
    text: 'Erziele in einer ganzen Saison im Schnitt mindestens 2,5 Tore pro Ligaspiel.',
    done: (s) => (perGame(s, (r) => r.goalsFor) ?? 0) >= 2.5,
  },
  {
    id: 'abwehrbollwerk',
    group: 'Saison',
    title: 'Abwehrbollwerk',
    text: 'Kassiere in einer ganzen Saison im Schnitt höchstens 0,6 Gegentore pro Ligaspiel.',
    done: (s) => (perGame(s, (r) => r.goalsAgainst) ?? 9) <= 0.6,
  },
  {
    id: 'torjaeger',
    group: 'Saison',
    title: 'Torjägerkanone',
    text: 'Stelle den Torschützenkönig deiner Liga.',
    done: (s) => managed(s).some((h) => !!h.topScorer && !!h.ownTopScorer && h.topScorer.name === h.ownTopScorer.name && h.topScorer.goals === h.ownTopScorer.goals),
  },
  {
    id: 'zielstrebig',
    group: 'Saison',
    title: 'Zielstrebig',
    text: 'Erreiche dreimal in Folge das Saisonziel.',
    done: (s) => longestRun(managed(s), (h) => h.objectiveMet && !h.dismissed) >= 3,
  },
  {
    id: 'starensemble',
    group: 'Saison',
    title: 'Starensemble',
    text: 'Stelle mindestens 4 Spieler der Elf der Saison.',
    done: (s) => managed(s).some((h) => (h.teamOfSeason ?? []).filter((x) => x.teamId === h.teamId).length >= 4),
  },
  {
    id: 'double',
    group: 'Saison',
    title: 'Das Double',
    text: 'Werde Meister und gewinne in derselben Saison den Pokal.',
    done: (s) => managed(s).some((h) => h.place === 1 && won(h.cup)),
  },
  {
    id: 'triple',
    group: 'Saison',
    title: 'Das Triple',
    text: 'Werde Meister und gewinne in derselben Saison Pokal und Europapokal.',
    done: (s) => managed(s).some((h) => h.place === 1 && won(h.cup) && won(h.euro)),
  },

  // Pokal
  {
    id: 'pokalschreck',
    group: 'Pokal',
    title: 'Pokalschreck',
    text: 'Schlage im Pokal einen Verein, der mindestens drei Klassen höher spielt.',
    done: (s) => s.stats.giantKills >= 1,
  },
  {
    id: 'riesentoeter',
    group: 'Pokal',
    title: 'Riesentöter',
    text: 'Schlage im Pokal 3-mal einen Verein, der mindestens drei Klassen höher spielt.',
    ...counter((s) => s.stats.giantKills, 3),
  },
  { id: 'nervenstark', group: 'Pokal', title: 'Nervenstark', text: 'Gewinne ein Elfmeterschießen.', done: (s) => s.stats.shootoutWins >= 1 },
  { id: 'eiskalt', group: 'Pokal', title: 'Eiskalt', text: 'Gewinne 3 Elfmeterschießen.', ...counter((s) => s.stats.shootoutWins, 3) },
  { id: 'pokalfinale', group: 'Pokal', title: 'Endspiel', text: 'Erreiche ein Pokalfinale.', done: (s) => cupTexts(s).some((t) => t.endsWith(': Finale') || won(t)) },
  { id: 'pokalsieger', group: 'Pokal', title: 'Pokalsieger', text: 'Gewinne einen Pokal.', done: (s) => s.stats.cupWins >= 1 },
  { id: 'pokal-3', group: 'Pokal', title: 'Pokalspezialist', text: 'Gewinne 3 Pokale.', ...counter((s) => s.stats.cupWins, 3) },
  {
    id: 'titelverteidiger',
    group: 'Pokal',
    title: 'Titelverteidiger',
    text: 'Gewinne den Pokal zweimal in Folge.',
    done: (s) => longestRun(managed(s), (h) => won(h.cup)) >= 2,
  },
  { id: 'dfb-pokal', group: 'Pokal', title: 'Nach Berlin', text: 'Gewinne den DFB-Pokal.', done: (s) => cupTexts(s).includes('DFB-Pokal: Sieger') },

  // Europa
  { id: 'europareise', group: 'Europa', title: 'Europareise', text: 'Bestreite ein Spiel im Europapokal.', done: (s) => s.stats.euroMatches >= 1 },
  { id: 'euro-ko', group: 'Europa', title: 'K.-o.-Runde', text: 'Erreiche das Achtelfinale eines europäischen Wettbewerbs.', done: (s) => bestEuroStage(s) >= 1 },
  { id: 'euro-halbfinale', group: 'Europa', title: 'Europas Elite', text: 'Erreiche das Halbfinale eines europäischen Wettbewerbs.', done: (s) => bestEuroStage(s) >= 3 },
  { id: 'euro-finale', group: 'Europa', title: 'Europäisches Endspiel', text: 'Erreiche das Finale eines europäischen Wettbewerbs.', done: (s) => bestEuroStage(s) >= 4 },
  { id: 'europas-krone', group: 'Europa', title: 'Europas Krone', text: 'Gewinne einen europäischen Wettbewerb.', done: (s) => s.stats.euroTitles >= 1 },
  {
    id: 'konferenzpokal',
    group: 'Europa',
    title: 'Konferenzpokalsieger',
    text: 'Gewinne den Konferenzpokal.',
    done: (s) => euroTexts(s).includes(`${EURO_NAMES.konferenz}: Sieger`),
  },
  {
    id: 'europapokal',
    group: 'Europa',
    title: 'Europapokalsieger',
    text: 'Gewinne den Europapokal.',
    done: (s) => euroTexts(s).includes(`${EURO_NAMES.europa}: Sieger`),
  },
  { id: 'koenigsklasse', group: 'Europa', title: 'Königsklasse', text: 'Gewinne den Meisterpokal.', done: (s) => s.stats.meisterTitles >= 1 },
  { id: 'euro-3', group: 'Europa', title: 'Europas Nummer eins', text: 'Gewinne 3 europäische Titel.', ...counter((s) => s.stats.euroTitles, 3) },
  { id: 'euro-50', group: 'Europa', title: 'Stammgast', text: 'Bestreite 50 Spiele im Europapokal.', ...counter((s) => s.stats.euroMatches, 50) },

  // Spieler
  { id: 'hattrick', group: 'Spieler', title: 'Hattrick', text: 'Ein Spieler trifft in einem Pflichtspiel dreimal.', done: (s) => (s.stats.hatTricks ?? 0) >= 1 },
  { id: 'viererpack', group: 'Spieler', title: 'Viererpack', text: 'Ein Spieler trifft in einem Pflichtspiel viermal.', done: (s) => (s.stats.maxPlayerGoals ?? 0) >= 4 },
  { id: 'hattricks-5', group: 'Spieler', title: 'Hattrick-Spezialisten', text: 'Deine Spieler erzielen 5 Hattricks.', ...counter((s) => s.stats.hatTricks ?? 0, 5) },
  { id: 'knipser', group: 'Spieler', title: 'Knipser', text: 'Ein Spieler erzielt in einer Saison 20 Ligatore.', ...counter((s) => most(s, (p) => p.stats.goals), 20) },
  { id: 'tormaschine', group: 'Spieler', title: 'Tormaschine', text: 'Ein Spieler erzielt in einer Saison 30 Ligatore.', ...counter((s) => most(s, (p) => p.stats.goals), 30) },
  {
    id: 'vorlagenkoenig',
    group: 'Spieler',
    title: 'Vorlagenkönig',
    text: 'Ein Spieler bereitet in einer Saison 15 Ligatore vor.',
    ...counter((s) => most(s, (p) => p.stats.assists), 15),
  },
  {
    id: 'ausgezeichnet',
    group: 'Spieler',
    title: 'Ausgezeichnet',
    text: 'Deine Spieler werden in einer Saison dreimal Spieler des Spieltags.',
    ...counter((s) => s.stats.ownPotm, 3),
  },
  {
    id: 'abonnement',
    group: 'Spieler',
    title: 'Abonnement',
    text: 'Deine Spieler werden in einer Saison 8-mal Spieler des Spieltags.',
    ...counter((s) => s.stats.ownPotm, 8),
  },
  {
    id: 'elf-der-saison',
    group: 'Spieler',
    title: 'Ausgewählt',
    text: 'Stelle einen Spieler der Elf der Saison.',
    done: (s) => managed(s).some((h) => (h.teamOfSeason ?? []).some((x) => x.teamId === h.teamId)),
  },
  {
    id: 'nationalspieler',
    group: 'Spieler',
    title: 'Nationalspieler',
    text: 'Ein Spieler deines Kaders wird für die A-Nationalmannschaft nominiert.',
    done: (s) => (s.stats.intlCalls ?? 0) >= 1,
  },
  { id: 'auswahlkader', group: 'Spieler', title: 'Auswahlkader', text: 'Stelle in einer Länderspielpause 5 A-Nationalspieler.', ...counter((s) => s.stats.maxIntlCalls ?? 0, 5) },
  { id: 'turnierfahrer', group: 'Spieler', title: 'Turnierfahrer', text: 'Ein Spieler deines Kaders fährt zu einer WM oder EM.', done: (s) => (s.stats.tournamentPlayers ?? 0) >= 1 },
  {
    id: 'entwicklungshelfer',
    group: 'Spieler',
    title: 'Entwicklungshelfer',
    text: 'Ein Spieler deines Kaders verbessert sich zum Saisonstart um 8 Stärkepunkte.',
    ...counter((s) => s.stats.bestGrowth ?? 0, 8),
  },
  { id: 'weltklasse', group: 'Spieler', title: 'Weltklasse', text: 'Ein Spieler entwickelt sich in deinem Kader auf Stärke 85.', done: (s) => (s.stats.worldClass ?? 0) >= 1 },
  {
    id: 'treue-seele',
    group: 'Spieler',
    title: 'Treue Seele',
    text: 'Ein Spieler bestreitet 8 Saisons für deinen Verein.',
    ...counter((s) => most(s, (p) => clubRecord(s, p).seasons), 8),
  },
  {
    id: 'klub-ikone',
    group: 'Spieler',
    title: 'Klub-Ikone',
    text: 'Ein Spieler erzielt 100 Ligatore für deinen Verein.',
    ...counter((s) => most(s, (p) => clubRecord(s, p).goals), 100),
  },

  // Nachwuchs
  { id: 'eigengewaechs', group: 'Nachwuchs', title: 'Eigengewächs', text: 'Ziehe einen Spieler aus der eigenen Jugend hoch.', done: (s) => s.stats.promotedYouth >= 1 },
  { id: 'talentschmiede', group: 'Nachwuchs', title: 'Talentschmiede', text: 'Ziehe 5 Spieler aus der eigenen Jugend hoch.', ...counter((s) => s.stats.promotedYouth, 5) },
  { id: 'ausbildungsverein', group: 'Nachwuchs', title: 'Ausbildungsverein', text: 'Ziehe 15 Spieler aus der eigenen Jugend hoch.', ...counter((s) => s.stats.promotedYouth, 15) },
  {
    id: 'jugendakademie',
    group: 'Nachwuchs',
    title: 'Nachwuchsfabrik',
    text: 'Baue die Jugendakademie auf die höchste Stufe aus.',
    done: (s) => s.teams.find((t) => t.id === s.userTeamId)?.academy === MAX_ACADEMY,
  },
  {
    id: 'komplettes-nlz',
    group: 'Nachwuchs',
    title: 'Alles unter einem Dach',
    text: 'Betreibe alle sechs Abteilungen der Akademie gleichzeitig.',
    ...counter((s) => (s.gameOver ? 0 : activeDepts(s).length), DEPTS.length),
  },
  {
    id: 'akademie-ruf',
    group: 'Nachwuchs',
    title: 'Erste Adresse',
    text: 'Bringe den Ruf der Akademie auf 80.',
    ...counter((s) => (s.gameOver ? 0 : academyRep(s)), 80),
  },
  { id: 'jugendmeister', group: 'Nachwuchs', title: 'Meister von morgen', text: 'Gewinne mit der U19 oder U17 die Endrunde um die Meisterschaft.', done: (s) => (s.stats.youthChampion ?? 0) >= 1 },
  { id: 'juniorenpokal', group: 'Nachwuchs', title: 'Pokalkinder', text: 'Gewinne mit der U19 den Junioren-Pokal.', done: (s) => (s.stats.youthCupWins ?? 0) >= 1 },
  { id: 'junioren-europa', group: 'Nachwuchs', title: 'Europas beste Talente', text: 'Gewinne mit der U19 den Junioren-Meisterpokal.', done: (s) => (s.stats.youthEuro ?? 0) >= 1 },
  { id: 'wunderkind', group: 'Nachwuchs', title: 'Wunderkind', text: 'Ziehe ein Talent mit Potenzial 85 oder mehr hoch.', done: (s) => (s.stats.bestPromotedPotential ?? 0) >= 85 },
  {
    id: 'u19-meister',
    group: 'Nachwuchs',
    title: 'Junge Meister',
    text: 'Deine U19 wird Meister ihrer Liga.',
    done: (s) => {
      const league = youthLeague(s)
      const own = youthTeam(s)
      if (s.gameOver || !league || !own || league.matchdays.length === 0 || league.played < league.matchdays.length) return false
      return leagueTable(s, league)[0]?.teamId === own.id
    },
  },
  {
    id: 'jugendstil',
    group: 'Nachwuchs',
    title: 'Jugendstil',
    text: 'Stelle 5 Eigengewächse in die Startelf.',
    ...counter((s) => (s.gameOver ? 0 : teamById(s, s.userTeamId).lineup.filter((id) => !!id && s.players[id]?.homegrown === s.userTeamId).length), 5),
  },
  {
    id: 'eigengewaechs-elf',
    group: 'Nachwuchs',
    title: 'Aus der eigenen Schule',
    text: 'Ein Eigengewächs kommt in die Elf der Saison.',
    done: (s) => managed(s).some((h) => (h.teamOfSeason ?? []).some((x) => x.teamId === h.teamId && s.players[x.playerId]?.homegrown === h.teamId)),
  },
  {
    id: 'eigengewaechs-a',
    group: 'Nachwuchs',
    title: 'Vom Nachwuchs in die Nationalelf',
    text: 'Ein Eigengewächs wird für die A-Nationalmannschaft nominiert.',
    done: (s) => (s.stats.homegrownIntl ?? 0) >= 1,
  },
  {
    id: 'ausbildung-lohnt',
    group: 'Nachwuchs',
    title: 'Ausbildung lohnt sich',
    text: 'Verkaufe ein Eigengewächs für mindestens 1 Mio. €.',
    done: (s) => (s.stats.homegrownSale ?? 0) >= 1_000_000,
  },

  // Transfers
  { id: 'erster-einkauf', group: 'Transfers', title: 'Neuzugang', text: 'Verpflichte einen Spieler gegen Ablöse.', done: (s) => (s.stats.buys ?? 0) >= 1 },
  { id: 'auslandstransfer', group: 'Transfers', title: 'Fündig geworden', text: 'Verpflichte einen Spieler, den deine Scouts im Ausland entdeckt haben.', done: (s) => (s.abroad?.signed ?? 0) >= 1 },
  { id: 'weltenbummler', group: 'Transfers', title: 'Weltenbummler', text: 'Schicke Scouts in fünf verschiedene Länder.', ...counter((s) => s.abroad?.visited.length ?? 0, 5) },
  { id: 'ablosefrei', group: 'Transfers', title: 'Zum Nulltarif', text: 'Verpflichte einen vereinslosen Spieler.', done: (s) => (s.stats.freeSignings ?? 0) >= 1 },
  {
    id: 'vorabvertrag',
    group: 'Transfers',
    title: 'Früher Vogel',
    text: 'Gewinne einen Spieler mit auslaufendem Vertrag per Vorabvertrag.',
    done: (s) => !s.gameOver && (s.preContracts ?? []).some((c) => c.toId === s.userTeamId),
  },
  { id: 'leihgeschaeft', group: 'Transfers', title: 'Leihgeschäft', text: 'Leihe einen Spieler aus oder verleihe einen.', done: (s) => (s.stats.loans ?? 0) >= 1 },
  { id: 'koenigstransfer', group: 'Transfers', title: 'Königstransfer', text: 'Zahle für einen Spieler mindestens 5 Mio. € Ablöse.', done: (s) => (s.stats.bestBuy ?? 0) >= 5_000_000 },
  { id: 'rekordtransfer', group: 'Transfers', title: 'Rekordtransfer', text: 'Zahle für einen Spieler mindestens 25 Mio. € Ablöse.', done: (s) => (s.stats.bestBuy ?? 0) >= 25_000_000 },
  { id: 'geschaeftssinn', group: 'Transfers', title: 'Geschäftssinn', text: 'Verkaufe einen Spieler für mindestens 1 Mio. €.', done: (s) => (s.stats.bestSale ?? 0) >= 1_000_000 },
  { id: 'goldgrube', group: 'Transfers', title: 'Goldgrube', text: 'Verkaufe einen Spieler für mindestens 20 Mio. €.', done: (s) => (s.stats.bestSale ?? 0) >= 20_000_000 },
  { id: 'umbruch', group: 'Transfers', title: 'Großer Umbruch', text: 'Hole zwischen zwei Saisonenden 10 Neuzugänge.', ...counter((s) => s.stats.seasonSignings ?? 0, 10) },
  {
    id: 'transferkoenig',
    group: 'Transfers',
    title: 'Transferkönig',
    text: 'Schließe 25 Transfers mit Ablöse ab (Käufe und Verkäufe).',
    ...counter((s) => (s.stats.buys ?? 0) + (s.stats.sales ?? 0), 25),
  },

  // Finanzen
  { id: 'schwarze-zahlen', group: 'Finanzen', title: 'Schwarze Zahlen', text: 'Beende eine ganze Saison mit Überschuss.', done: (s) => seasonProfit(s) > 0 },
  { id: 'gewinn-1mio', group: 'Finanzen', title: 'Gut gewirtschaftet', text: 'Erwirtschafte in einer Saison 1 Mio. € Überschuss.', done: (s) => seasonProfit(s) >= 1_000_000 },
  { id: 'gewinn-20mio', group: 'Finanzen', title: 'Gelddruckmaschine', text: 'Erwirtschafte in einer Saison 20 Mio. € Überschuss.', done: (s) => seasonProfit(s) >= 20_000_000 },
  {
    id: 'stadionname',
    group: 'Finanzen',
    title: 'Namensrechte',
    text: 'Verkaufe den Namen deines Stadions an einen Sponsor.',
    done: (s) => !s.gameOver && activeSideDeals(s).some((d) => d.slot === 'stadion'),
  },
  { id: 'werbepartner', group: 'Finanzen', title: 'Werbepartner', text: 'Vergib drei Werbeflächen gleichzeitig.', ...counter(activeDeals, 3) },
  { id: 'vollvermarktet', group: 'Finanzen', title: 'Voll vermarktet', text: 'Vergib alle sechs Werbeflächen gleichzeitig.', ...counter(activeDeals, 6) },
  { id: 'lizenz', group: 'Finanzen', title: 'Lizenz erteilt', text: 'Erhalte die Lizenz für den Profifußball ohne Auflagen.', done: (s) => !s.gameOver && s.license?.status === 'erteilt' },

  // Verein
  { id: 'ausverkauft', group: 'Verein', title: 'Ausverkauft', text: 'Spiele in einer Saison 5-mal vor ausverkauftem Haus.', ...counter((s) => s.stats.soldOut, 5) },
  {
    id: 'hexenkessel',
    group: 'Verein',
    title: 'Hexenkessel',
    text: 'Spiele eine ganze Saison jedes Liga-Heimspiel vor ausverkauftem Haus.',
    done: (s) => !!fullSeason(s) && (s.stats.homeGames ?? 0) > 0 && s.stats.soldOut >= (s.stats.homeGames ?? 0),
  },
  { id: 'gaensehaut', group: 'Verein', title: 'Gänsehaut', text: 'Spiele vor 50.000 Zuschauern im eigenen Stadion.', done: (s) => (s.stats.recordCrowd?.attendance ?? 0) >= 50_000 },
  {
    id: 'bauherr',
    group: 'Verein',
    title: 'Bauherr',
    text: 'Schließe einen Stadionausbau ab.',
    done: (s) => (s.teams.find((t) => t.id === s.userTeamId)?.stadium.built ?? 0) > 0,
  },
  { id: 'stadion-10k', group: 'Verein', title: 'Schmuckkästchen', text: 'Baue dein Stadion auf 10.000 Plätze aus.', done: (s) => stadiumBuilt(s, 10_000) },
  { id: 'stadion-40k', group: 'Verein', title: 'Fußballtempel', text: 'Baue dein Stadion auf 40.000 Plätze aus.', done: (s) => stadiumBuilt(s, 40_000) },
  { id: 'stadion-75k', group: 'Verein', title: 'Arena der Superlative', text: 'Baue dein Stadion auf 75.000 Plätze aus.', done: (s) => stadiumBuilt(s, 75_000) },
  {
    id: 'campus',
    group: 'Verein',
    title: 'Hightech-Campus',
    text: 'Baue das Trainingsgelände auf die höchste Stufe aus.',
    done: (s) => !s.gameOver && facilityLevel(s, 'training') >= MAX_FACILITY,
  },
  { id: 'fanshop', group: 'Verein', title: 'Fanartikel-Imperium', text: 'Baue den Fanshop auf die höchste Stufe aus.', done: (s) => !s.gameOver && facilityLevel(s, 'shop') >= MAX_FACILITY },
  {
    id: 'bester-stab',
    group: 'Verein',
    title: 'Bester Stab',
    text: 'Besetze alle Stellen im Trainerstab mit Spitzenkräften.',
    done: (s) => !s.gameOver && STAFF_ROLES.every((r) => staffLevel(s, r) >= 3),
  },
  { id: 'fanliebling', group: 'Verein', title: 'Fanliebling', text: 'Bringe die Fanstimmung auf 90.', done: (s) => !s.gameOver && s.stats.matches > 0 && fansOf(s).mood >= 90 },

  // Karriere
  { id: 'szenario', group: 'Karriere', title: 'Mission erfüllt', text: 'Schaffe ein Szenario.', done: (s) => s.scenario?.status === 'geschafft' },
  {
    id: 'szenario-schwer',
    group: 'Karriere',
    title: 'Ohne Netz',
    text: 'Schaffe ein Szenario auf dem Schwierigkeitsgrad Schwer.',
    done: (s) => s.scenario?.status === 'geschafft' && s.scenario.difficulty === 'schwer',
  },
  { id: 'spiele-100', group: 'Karriere', title: 'Hundert', text: 'Bestreite 100 Pflichtspiele als Trainer.', ...counter((s) => s.stats.matches, 100) },
  { id: 'spiele-500', group: 'Karriere', title: 'Fünfhundert', text: 'Bestreite 500 Pflichtspiele als Trainer.', ...counter((s) => s.stats.matches, 500) },
  { id: 'siege-100', group: 'Karriere', title: 'Siegertyp', text: 'Gewinne 100 Pflichtspiele.', ...counter((s) => s.stats.wins, 100) },
  { id: 'siege-250', group: 'Karriere', title: 'Erfolgstrainer', text: 'Gewinne 250 Pflichtspiele.', ...counter((s) => s.stats.wins, 250) },
  { id: 'tore-500', group: 'Karriere', title: 'Offensivgeist', text: 'Deine Mannschaften erzielen 500 Pflichtspieltore.', ...counter((s) => s.stats.goalsFor, 500) },
  { id: 'erfahren', group: 'Karriere', title: 'Erfahren', text: 'Betreue 10 Saisons bis zum Ende.', ...counter((s) => managed(s).length, 10) },
  { id: 'altmeister', group: 'Karriere', title: 'Altmeister', text: 'Betreue 20 Saisons bis zum Ende.', ...counter((s) => managed(s).length, 20) },
  { id: 'profi', group: 'Karriere', title: 'Profifußball', text: 'Trainiere einen Verein der 3. Liga oder höher.', done: (s) => reached(s, 3) },
  { id: 'zweite-liga', group: 'Karriere', title: 'Unterhaus', text: 'Trainiere einen Verein der 2. Bundesliga oder höher.', done: (s) => reached(s, 2) },
  { id: 'oberhaus', group: 'Karriere', title: 'Oberhaus', text: 'Trainiere einen Verein in der Bundesliga.', done: reachedBundesliga },
  {
    id: 'bundesliga-5',
    group: 'Karriere',
    title: 'Erstliga-Urgestein',
    text: 'Betreue 5 Saisons in der Bundesliga.',
    ...counter((s) => managed(s).filter((h) => h.level === 1).length, 5),
  },
  {
    id: 'deutscher-meister',
    group: 'Karriere',
    title: 'Deutscher Meister',
    text: 'Gewinne die Bundesliga.',
    done: (s) => managed(s).some((h) => h.level === 1 && h.place === 1),
  },
  {
    id: 'rekordtrainer',
    group: 'Karriere',
    title: 'Rekordtrainer',
    text: 'Gewinne die Bundesliga 3-mal.',
    ...counter((s) => managed(s).filter((h) => h.level === 1 && h.place === 1).length, 3),
  },
  {
    id: 'dorfplatz',
    group: 'Karriere',
    title: 'Vom Dorfplatz in die Bundesliga',
    text: 'Starte in der Kreisliga oder tiefer und erreiche die Bundesliga.',
    done: (s) => s.stats.startLevel >= 8 && reachedBundesliga(s),
  },
  {
    id: 'ganz-unten',
    group: 'Karriere',
    title: 'Ganz unten angefangen',
    text: 'Starte in der untersten Spielklasse und erreiche die 3. Liga.',
    done: (s) => s.stats.startLevel >= 10 && reached(s, 3),
  },
  {
    id: 'jobwechsel',
    group: 'Karriere',
    title: 'Neue Herausforderung',
    text: 'Übernimm einen anderen Verein.',
    done: (s) => !s.gameOver && s.history.some((h) => h.teamId !== s.userTeamId),
  },
  { id: 'wandervogel', group: 'Karriere', title: 'Wandervogel', text: 'Trainiere 3 verschiedene Vereine.', ...counter((s) => new Set(clubPath(s)).size, 3) },
  {
    id: 'heimkehrer',
    group: 'Karriere',
    title: 'Heimkehrer',
    text: 'Kehre zu einem Verein zurück, den du schon einmal trainiert hast.',
    done: (s) => {
      const path = clubPath(s)
      return path.some((id, i) => path.indexOf(id) < i)
    },
  },
  { id: 'vereinslegende', group: 'Karriere', title: 'Vereinslegende', text: 'Trainiere einen Verein 5 Saisons lang.', ...counter(seasonsAtClub, 5) },
  { id: 'aera', group: 'Karriere', title: 'Eine Ära', text: 'Trainiere einen Verein 10 Saisons lang.', ...counter(seasonsAtClub, 10) },
  { id: 'elite', group: 'Karriere', title: 'Trainerelite', text: 'Stehe in den Top 10 der Trainerrangliste.', done: (s) => rank(s) <= 10 },
  { id: 'nummer-eins', group: 'Karriere', title: 'Die Nummer eins', text: 'Stehe auf Platz 1 der Trainerrangliste.', done: (s) => rank(s) === 1 },
  { id: 'gut-verhandelt', group: 'Karriere', title: 'Gut verhandelt', text: 'Handle einen Trainervertrag mit mindestens marktüblichem Gehalt aus.', done: (s) => (s.stats.coachDeals ?? 0) >= 1 },
  { id: 'aktionaer', group: 'Karriere', title: 'Aktionär', text: 'Kaufe deine ersten Aktien.', done: (s) => Object.keys(privateOf(s).shares).length > 0 },
  { id: 'betongold', group: 'Karriere', title: 'Betongold', text: 'Kaufe eine Immobilie.', done: (s) => privateOf(s).properties.length > 0 },
  { id: 'sammler', group: 'Karriere', title: 'Sammler', text: 'Besitze drei Luxusgüter gleichzeitig.', ...counter((s) => privateOf(s).luxury.length, 3) },
  { id: 'erste-million', group: 'Karriere', title: 'Die erste Million', text: 'Komme privat auf ein Vermögen von 1 Mio. €.', done: (s) => netWorth(s) >= 1_000_000 },
  { id: 'multimillionaer', group: 'Karriere', title: 'Multimillionär', text: 'Komme privat auf ein Vermögen von 10 Mio. €.', done: (s) => netWorth(s) >= 10_000_000 },
]

export function achievementById(id: string): Achievement | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id)
}

/**
 * Prüft alle noch offenen Erfolge und schaltet erfüllte frei (verändert state).
 * Ohne Verein wird nichts freigeschaltet. Gibt die neuen Erfolge zurück.
 */
export function unlockAchievements(state: GameState): Achievement[] {
  if (state.gameOver) return []
  const fresh: Achievement[] = []
  run = { state, cache: new Map() }
  try {
    for (const a of ACHIEVEMENTS) {
      if (state.achievements[a.id] || !a.done(state)) continue
      fresh.push(a)
    }
  } finally {
    run = null
  }
  for (const a of fresh) {
    state.achievements[a.id] = { season: state.season.label, matchday: state.season.played }
    state.news.push({
      id: `n${state.nextId++}`,
      season: state.season.number,
      matchday: state.season.played,
      kind: 'erfolg',
      text: `Erfolg freigeschaltet: „${a.title}“ – ${a.text.replace(/\.$/, '')}.`,
    })
  }
  return fresh
}

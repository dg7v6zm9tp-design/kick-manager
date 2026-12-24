// Szenarien (Herausforderungen) und Schwierigkeitsgrade.
// Ein Szenario legt fest, mit welchem Verein es losgeht, verändert den Start
// (Schulden, Investor, Punktabzug …) und gibt ein Ziel mit Frist vor. Nach jedem
// Spieltag, zum Saisonstart und beim Jobwechsel prüft checkScenario den Stand.
// Entschieden ist es, sobald das Ziel erreicht ist oder die Frist, der Verein
// oder der Job verloren ist; danach geht die Karriere frei weiter.
// Der Schwierigkeitsgrad gilt für jede Karriere: Startkapital, Geduld des
// Vorstands und ein kleiner Bonus/Malus auf die Mannschaftsstärke.
import type { Difficulty, GameState, ScenarioRun, SeasonSummary } from '../types'
import { cupOf } from './cup'
import { euroOf, euroResultText, KO_NAMES } from './euro'
import { deductPoints } from './license'
import { newsItem, teamById, userLeague } from './query'
import { safePlace } from './season'
import { leagueTable } from './table'
import { formatMoney, roundMoney } from './value'
import { LOWEST_LEVEL } from './world'

export const DIFFICULTIES: Difficulty[] = ['leicht', 'normal', 'schwer']
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { leicht: 'Leicht', normal: 'Normal', schwer: 'Schwer' }
export const DIFFICULTY_TEXT: Record<Difficulty, string> = {
  leicht: '50 % mehr Startkapital, geduldiger Vorstand, Mannschaft etwas stärker',
  normal: 'Das Spiel, wie es gedacht ist',
  schwer: '40 % weniger Startkapital, ungeduldiger Vorstand, Mannschaft etwas schwächer',
}
/** Sterne für ein geschafftes Szenario */
export const DIFFICULTY_STARS: Record<Difficulty, number> = { leicht: 1, normal: 2, schwer: 3 }
const START_MONEY: Record<Difficulty, number> = { leicht: 1.5, normal: 1, schwer: 0.6 }
/** Verlust an Vorstandsvertrauen nach schwachen Spielen */
const BOARD_LOSS: Record<Difficulty, number> = { leicht: 0.6, normal: 1, schwer: 1.4 }
/** Mannschaftsstärke im Spiel (eigener Verein) */
export const DIFFICULTY_FORM: Record<Difficulty, number> = { leicht: 1.04, normal: 1, schwer: 0.96 }

export function difficultyOf(state: Pick<GameState, 'difficulty'>): Difficulty {
  return state.difficulty ?? 'normal'
}

/** Schwierigkeitsgrad zum Karrierestart (verändert state) */
export function applyDifficulty(state: GameState, d: Difficulty): void {
  if (d === 'normal') return
  state.difficulty = d
  const team = teamById(state, state.userTeamId)
  team.balance = roundMoney(team.balance * START_MONEY[d])
}

/** Vorstandsvertrauen nach einem Ligaspiel: Verluste je nach Schwierigkeit gedämpft oder verstärkt */
export function boardAfterMatch(state: Pick<GameState, 'difficulty'>, before: number, after: number): number {
  const d = difficultyOf(state)
  if (after >= before || d === 'normal') return after
  return Math.max(0, Math.min(100, Math.round(before + (after - before) * BOARD_LOSS[d])))
}

// ---------------------------------------------------------------- Szenarien

export interface ScenarioCheck {
  done: boolean
  /** Ziel nicht mehr erreichbar (z. B. Abstieg) */
  failed?: string
  /** Stand in Worten */
  progress: string
}

export interface ScenarioDef {
  id: string
  title: string
  story: string
  /** Startbedingung in Worten */
  start: string
  /** erlaubte Spielklassen (tiefste Klasse der Region als Eingabe) */
  levels: (lowest: number) => number[]
  /** erlaubte Vereine nach Stärke-Rang in der Liga (0 = stärkster) */
  pick?: (rank: number, size: number) => boolean
  /** Frist in Saisons */
  seasons: Record<Difficulty, number>
  goal: (d: Difficulty) => string
  /** Start verändern (state nach startCareer); Rückgabe: Text für die Startmeldung */
  setup?: (state: GameState, d: Difficulty) => string
  check: (state: GameState, run: ScenarioRun) => ScenarioCheck
}

const range = (lo: number, hi: number) => Array.from({ length: Math.max(0, hi - lo + 1) }, (_, i) => lo + i)

/** Saisons dieses Szenarios mit dem Szenario-Verein */
export function runHistory(state: Pick<GameState, 'history'>, run: ScenarioRun): SeasonSummary[] {
  return state.history.filter((h) => h.season >= run.startSeason && h.teamId === run.clubId && !h.dismissed)
}

/** Höchste erreichte Spielklasse (Aufstieg am Saisonende zählt sofort) */
export function reachedLevel(state: GameState, run: ScenarioRun): number {
  let best = state.userTeamId === run.clubId && !state.gameOver ? userLeague(state).level : LOWEST_LEVEL
  for (const h of runHistory(state, run)) best = Math.min(best, h.move === 'auf' ? h.level - 1 : h.level)
  return best
}

const LEVEL_NAME = ['', 'Bundesliga', '2. Bundesliga', '3. Liga', 'Regionalliga', 'Oberliga']
export function levelName(level: number): string {
  return LEVEL_NAME[level] ?? `${level}. Liga-Ebene`
}

function promotions(hist: SeasonSummary[]): number {
  return hist.filter((h) => h.move === 'auf').length
}

function bestStreak(hist: SeasonSummary[]): number {
  let best = 0
  let cur = 0
  for (const h of hist) {
    cur = h.move === 'auf' ? cur + 1 : 0
    best = Math.max(best, cur)
  }
  return best
}

const CUP_STAGES = ['Viertelfinale', 'Halbfinale', 'Finale', 'Sieger']
/** Erreichte DFB-Pokal-Runde als Stufe (0 = vor dem Viertelfinale) */
function cupStage(text: string | undefined): number {
  if (!text?.startsWith('DFB-Pokal')) return 0
  const i = CUP_STAGES.indexOf(text.split(': ')[1] ?? '')
  return i + 1
}

/** Erreichte Europapokal-Runde als Stufe (Play-offs 1 … Finale 5, Sieger 6) */
function euroStage(text: string | undefined): number {
  if (!text) return 0
  const part = text.split(': ')[1] ?? ''
  if (part === 'Sieger') return KO_NAMES.length + 1
  return KO_NAMES.indexOf(part) + 1
}

function userRow(state: GameState, run: ScenarioRun) {
  if (state.userTeamId !== run.clubId || state.gameOver) return undefined
  return leagueTable(state, userLeague(state)).find((r) => r.teamId === run.clubId)
}

const POKAL_GOAL: Record<Difficulty, number> = { leicht: 2, normal: 3, schwer: 4 }
const EURO_GOAL: Record<Difficulty, number> = { leicht: 2, normal: 3, schwer: 4 }
const EURO_GOAL_NAME = ['', 'Play-offs', 'Achtelfinale', 'Viertelfinale', 'Halbfinale', 'Finale', 'Titel']

export const DEBT: Record<Difficulty, number> = { leicht: 0.3, normal: 0.5, schwer: 0.7 }
export const INVEST: Record<Difficulty, number> = { leicht: 4, normal: 3, schwer: 2 }
export const PENALTY: Record<Difficulty, number> = { leicht: 6, normal: 9, schwer: 12 }
const OWN_PROMOS: Record<Difficulty, number> = { leicht: 1, normal: 2, schwer: 2 }
const STREAK: Record<Difficulty, number> = { leicht: 2, normal: 3, schwer: 3 }
const TALENTS: Record<Difficulty, number> = { leicht: 3, normal: 4, schwer: 5 }
export const TALENT_APPS = 15
const LOSSES: Record<Difficulty, number> = { leicht: 2, normal: 1, schwer: 0 }
const STAY: Record<Difficulty, number> = { leicht: 2, normal: 3, schwer: 4 }

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'dorf',
    title: 'Vom Dorf in den Meisterpokal',
    story: 'Ein Sportplatz, ein Vereinsheim, ein Traum: Führe einen Klub aus der tiefsten Spielklasse bis in die europäische Königsklasse.',
    start: 'ein Verein der untersten Spielklasse',
    levels: (lowest) => [lowest],
    seasons: { leicht: 20, normal: 16, schwer: 13 },
    goal: () => 'Qualifiziere dich für den Meisterpokal (Bundesliga, Platz 1–4).',
    check: (state, run) => {
      const hist = runHistory(state, run)
      const done = hist.some((h) => h.level === 1 && h.place <= 4) || euroOf(state, run.clubId)?.kind === 'meister'
      return { done, progress: `Höchste Klasse: ${levelName(reachedLevel(state, run))} · ${promotions(hist)} Aufstiege` }
    },
  },
  {
    id: 'pleite',
    title: 'Pleiteverein sanieren',
    story: 'Der Gerichtsvollzieher kennt den Weg zur Geschäftsstelle. Bring die Finanzen in Ordnung, ohne sportlich abzustürzen.',
    start: 'ein Verein der 4. bis 6. Liga-Ebene, leeres Konto und hohe Verbindlichkeiten',
    levels: () => [4, 5, 6],
    seasons: { leicht: 3, normal: 3, schwer: 2 },
    goal: (d) => `Sei am Ende einer Saison schuldenfrei, ohne abzusteigen. Startschulden: ${Math.round(DEBT[d] * 100)} % der Wirtschaftskraft.`,
    setup: (state, d) => {
      const team = teamById(state, state.userTeamId)
      const debt = roundMoney(team.economy * DEBT[d])
      team.balance = 0
      state.debt = debt
      return `Das Konto ist leer, die Verbindlichkeiten betragen ${formatMoney(debt)}.`
    },
    check: (state, run) => {
      const hist = runHistory(state, run)
      if (hist.some((h) => h.move === 'ab')) return { done: false, failed: 'Abgestiegen – der Sanierungsplan ist gescheitert.', progress: 'Abgestiegen' }
      const last = hist.at(-1)
      const done = state.seasonEnded && !state.debt && last?.season === state.season.number && state.userTeamId === run.clubId
      return { done, progress: state.debt ? `Verbindlichkeiten: ${formatMoney(state.debt)}` : 'Keine Verbindlichkeiten mehr – jetzt die Saison ohne Abstieg beenden' }
    },
  },
  {
    id: 'eigengewaechse',
    title: 'Nur Eigengewächse',
    story: 'Der Vorstand hat das Transferbudget gestrichen – für immer. Wer spielen will, kommt aus der eigenen Jugend.',
    start: 'ein Amateurverein (5. Liga-Ebene oder tiefer); keine Neuzugänge von außen',
    levels: (lowest) => range(5, lowest),
    seasons: { leicht: 5, normal: 6, schwer: 5 },
    goal: (d) => `Steige ${OWN_PROMOS[d] === 1 ? 'einmal' : `${OWN_PROMOS[d]}-mal`} auf, ohne einen Spieler von außen zu holen (Käufe, Leihen, Vorabverträge und Ausland sind gesperrt).`,
    check: (state, run) => {
      const n = promotions(runHistory(state, run))
      const need = OWN_PROMOS[run.difficulty]
      return { done: n >= need, progress: `${n} von ${need} Aufstiegen` }
    },
  },
  {
    id: 'durchmarsch',
    title: 'Durchmarsch',
    story: 'Die Fans wollen nicht warten. Aufstieg, Aufstieg, Aufstieg – ohne Atempause.',
    start: 'ein Verein ab der Regionalliga abwärts',
    levels: (lowest) => range(4, lowest),
    seasons: { leicht: 5, normal: 5, schwer: 3 },
    goal: (d) => `Schaffe ${STREAK[d]} Aufstiege in Folge.`,
    check: (state, run) => {
      const hist = runHistory(state, run)
      const need = STREAK[run.difficulty]
      const streak = bestStreak(hist)
      let cur = 0
      for (const h of hist) cur = h.move === 'auf' ? cur + 1 : 0
      return { done: streak >= need, progress: `Aktuelle Serie: ${cur} von ${need} Aufstiegen` }
    },
  },
  {
    id: 'pokalschreck',
    title: 'Pokalschreck',
    story: 'Unterklassig, unterschätzt, unberechenbar: Mach den DFB-Pokal zu deinem Wettbewerb.',
    start: 'ein Verein der 3. Liga oder Regionalliga',
    levels: () => [3, 4],
    seasons: { leicht: 6, normal: 6, schwer: 6 },
    goal: (d) =>
      `${POKAL_GOAL[d] === 4 ? 'Gewinne den DFB-Pokal' : `Erreiche im DFB-Pokal das ${CUP_STAGES[POKAL_GOAL[d] - 1]}`} – solange du nicht in der Bundesliga spielst.`,
    check: (state, run) => {
      let best = 0
      for (const h of runHistory(state, run)) if (h.level >= 2) best = Math.max(best, cupStage(h.cup))
      if (state.userTeamId === run.clubId && !state.gameOver && userLeague(state).level >= 2) {
        const dfb = state.cups.find((c) => c.kind === 'dfb' && c.rounds[0].ties.some((t) => t.homeId === run.clubId || t.awayId === run.clubId))
        if (dfb) {
          let reached = ''
          for (const r of dfb.rounds) if (r.ties.some((t) => t.homeId === run.clubId || t.awayId === run.clubId)) reached = r.name
          best = Math.max(best, cupStage(`DFB-Pokal: ${dfb.winnerId === run.clubId ? 'Sieger' : reached}`))
        }
      }
      const need = POKAL_GOAL[run.difficulty]
      return { done: best >= need, progress: best > 0 ? `Bestes Ergebnis: ${CUP_STAGES[best - 1]}` : 'Noch kein Viertelfinale' }
    },
  },
  {
    id: 'talentschmiede',
    title: 'Talentschmiede',
    story: 'Andere kaufen Stars, du machst sie: Bring den eigenen Nachwuchs in die erste Elf.',
    start: 'ein beliebiger Verein',
    levels: (lowest) => range(1, lowest),
    seasons: { leicht: 6, normal: 5, schwer: 4 },
    goal: (d) => `Beende eine Saison mit ${TALENTS[d]} Eigengewächsen, die je mindestens ${TALENT_APPS} Ligaspiele gemacht haben.`,
    check: (state, run) => {
      const own = state.userTeamId === run.clubId ? Object.values(state.players).filter((p) => p.teamId === run.clubId && p.homegrown === run.clubId) : []
      const regulars = own.filter((p) => p.stats.apps >= TALENT_APPS).length
      const need = TALENTS[run.difficulty]
      return { done: state.seasonEnded && regulars >= need, progress: `${regulars} von ${need} Eigengewächsen mit ${TALENT_APPS}+ Spielen (${own.length} im Kader)` }
    },
  },
  {
    id: 'ungeschlagen',
    title: 'Die Unbesiegbaren',
    story: 'Eine Saison für die Vereinschronik: Wer gegen euch gewinnen will, muss früh aufstehen.',
    start: 'ein beliebiger Verein',
    levels: (lowest) => range(1, lowest),
    seasons: { leicht: 5, normal: 4, schwer: 3 },
    goal: (d) => (LOSSES[d] === 0 ? 'Spiele eine Ligasaison ohne Niederlage.' : `Spiele eine Ligasaison mit höchstens ${LOSSES[d]} ${LOSSES[d] === 1 ? 'Niederlage' : 'Niederlagen'}.`),
    check: (state, run) => {
      const row = userRow(state, run)
      const max = LOSSES[run.difficulty]
      const done = !!row && state.seasonEnded && row.played > 0 && row.lost <= max
      return { done, progress: row ? `Diese Saison: ${row.lost} ${row.lost === 1 ? 'Niederlage' : 'Niederlagen'} in ${row.played} Spielen (erlaubt: ${max})` : '–' }
    },
  },
  {
    id: 'investor',
    title: 'Der Investor',
    story: 'Ein Unternehmer hat Großes vor und ein dickes Konto. Er erwartet Ergebnisse – und zwar schnell.',
    start: 'ein Verein der 5. oder 6. Liga-Ebene mit einem Investor im Rücken',
    levels: () => [5, 6],
    seasons: { leicht: 7, normal: 6, schwer: 5 },
    goal: (d) => `Bring den Verein in die 2. Bundesliga. Der Investor schießt das ${INVEST[d]}-Fache der Wirtschaftskraft zu.`,
    setup: (state, d) => {
      const team = teamById(state, state.userTeamId)
      const money = roundMoney(team.economy * INVEST[d])
      team.balance += money
      return `Ein Investor steigt ein und überweist ${formatMoney(money)}.`
    },
    check: (state, run) => {
      const level = reachedLevel(state, run)
      return { done: level <= 2, progress: `Höchste Klasse: ${levelName(level)}` }
    },
  },
  {
    id: 'rueckkehr',
    title: 'Zurück in die Bundesliga',
    story: 'Große Geschichte, volle Kurve, aber nur noch drittklassig. Die Fans wollen zurück ins Oberhaus.',
    start: 'einer der stärksten Vereine der 3. Liga',
    levels: () => [3],
    pick: (rank) => rank < 8,
    seasons: { leicht: 5, normal: 4, schwer: 3 },
    goal: () => 'Steige in die Bundesliga auf.',
    check: (state, run) => {
      const level = reachedLevel(state, run)
      return { done: level <= 1, progress: `Höchste Klasse: ${levelName(level)}` }
    },
  },
  {
    id: 'abstiegskampf',
    title: 'Abstiegskampf',
    story: 'Kleinster Etat, schwächster Kader: Jeder tippt euch als Absteiger. Beweise das Gegenteil.',
    start: 'einer der sechs schwächsten Bundesligisten',
    levels: () => [1],
    pick: (rank, size) => rank >= size - 6,
    seasons: { leicht: 2, normal: 3, schwer: 4 },
    goal: (d) => `Halte ${STAY[d]} Saisons in Folge die Klasse.`,
    check: (state, run) => {
      const hist = runHistory(state, run)
      if (hist.some((h) => h.move === 'ab')) return { done: false, failed: 'Abgestiegen.', progress: 'Abgestiegen' }
      const n = hist.filter((h) => h.level === 1).length
      const need = STAY[run.difficulty]
      return { done: n >= need, progress: `${n} von ${need} Saisons gehalten` }
    },
  },
  {
    id: 'europa',
    title: 'Europäische Nächte',
    story: 'Flutlicht, fremde Sprachen, Auswärtsfahrten quer durch Europa: Mach aus einem Zweitligisten einen Europapokal-Klub.',
    start: 'ein Verein der 2. Bundesliga',
    levels: () => [2],
    seasons: { leicht: 8, normal: 7, schwer: 6 },
    goal: (d) => `Erreiche in einem Europapokal das ${EURO_GOAL_NAME[EURO_GOAL[d]]}.`,
    check: (state, run) => {
      let best = 0
      for (const h of runHistory(state, run)) best = Math.max(best, euroStage(h.euro))
      if (state.userTeamId === run.clubId && !state.gameOver) best = Math.max(best, euroStage(euroResultText(state, run.clubId)))
      const need = EURO_GOAL[run.difficulty]
      return { done: best >= need, progress: best > 0 ? `Bestes Ergebnis: ${EURO_GOAL_NAME[best]}` : `Höchste Klasse: ${levelName(reachedLevel(state, run))}` }
    },
  },
  {
    id: 'meister',
    title: 'Meistermacher',
    story: 'Mittelmaß ist keine Option. Stürze die Großen und hol die Schale.',
    start: 'ein Bundesligist aus dem Mittelfeld',
    levels: () => [1],
    pick: (rank) => rank >= 6 && rank <= 11,
    seasons: { leicht: 6, normal: 5, schwer: 4 },
    goal: () => 'Werde Deutscher Meister.',
    check: (state, run) => {
      const hist = runHistory(state, run)
      const done = hist.some((h) => h.level === 1 && h.place === 1)
      const best = hist.filter((h) => h.level === 1).reduce((b, h) => Math.min(b, h.place), 99)
      return { done, progress: best < 99 ? `Beste Platzierung: ${best}.` : 'Noch keine Saison beendet' }
    },
  },
  {
    id: 'hypothek',
    title: 'Mit Hypothek',
    story: 'Lizenzverstöße der alten Führung: Die Saison beginnt mit Minuspunkten. Rette den Verein vor dem Abstieg.',
    start: 'ein Verein der unteren Tabellenhälfte, 2. bis 6. Liga-Ebene, mit Punktabzug',
    levels: () => [2, 3, 4, 5, 6],
    pick: (rank, size) => rank >= Math.floor(size / 2),
    seasons: { leicht: 1, normal: 1, schwer: 1 },
    goal: (d) => `Halte in der ersten Saison trotz ${PENALTY[d]} Punkten Abzug die Klasse.`,
    setup: (state, d) => {
      deductPoints(state, PENALTY[d])
      // Der Vorstand weiß um die Hypothek: Ziel ist der Klassenerhalt
      const league = userLeague(state)
      const safe = safePlace(league.level, league.teamIds.length)
      state.season.objective = { targetPlace: safe, label: `Klassenerhalt trotz Punktabzug (Platz ${safe})`, kind: 'klassenerhalt' }
      return `Der Verband zieht ${PENALTY[d]} Punkte ab. Der Vorstand erwartet nur den Klassenerhalt.`
    },
    check: (state, run) => {
      const h = runHistory(state, run).find((x) => x.season === run.startSeason)
      if (h?.move === 'ab') return { done: false, failed: 'Abgestiegen.', progress: 'Abgestiegen' }
      const row = userRow(state, run)
      return { done: !!h, progress: row ? `${row.points} Punkte nach ${row.played} Spielen` : '–' }
    },
  },
]

export function scenarioById(id: string): ScenarioDef | undefined {
  return SCENARIOS.find((s) => s.id === id)
}

/** Darf der Verein (Rang nach Stärke in seiner Liga) das Szenario spielen? */
export function scenarioAllows(def: ScenarioDef, level: number, rank: number, size: number, lowest: number): boolean {
  return def.levels(lowest).includes(level) && (!def.pick || def.pick(rank, size))
}

/** Szenario zum Karrierestart einrichten (state nach startCareer, verändert state) */
export function startScenario(state: GameState, id: string, d: Difficulty): void {
  const def = scenarioById(id)
  if (!def) throw new Error('Unbekanntes Szenario')
  applyDifficulty(state, d)
  state.difficulty = d
  const intro = def.setup?.(state, d) ?? ''
  const club = teamById(state, state.userTeamId)
  state.scenario = {
    id,
    runId: `${state.seed}:${id}:${d}`,
    difficulty: d,
    clubId: club.id,
    clubName: club.name,
    startSeason: state.season.number,
    deadline: state.season.number + def.seasons[d] - 1,
    status: 'laeuft',
  }
  const n = def.seasons[d]
  state.news.push(
    newsItem(state, `Szenario „${def.title}“ (${DIFFICULTY_LABEL[d]}): ${def.goal(d)} Zeit: ${n} ${n === 1 ? 'Saison' : 'Saisons'}.${intro ? ` ${intro}` : ''}`, 'vorstand'),
  )
}

/** Saisons übrig (inklusive der laufenden) */
export function seasonsLeft(state: Pick<GameState, 'season'>, run: ScenarioRun): number {
  return Math.max(0, run.deadline - state.season.number + 1)
}

/** Stand prüfen und ggf. entscheiden (verändert state). Gibt true zurück, wenn sich der Status geändert hat. */
export function checkScenario(state: GameState): boolean {
  const run = state.scenario
  if (!run || run.status !== 'laeuft') return false
  const def = scenarioById(run.id)
  if (!def) return false
  const sameClub = state.userTeamId === run.clubId
  const res = sameClub ? def.check(state, run) : { done: false, progress: '' }
  const finish = (status: 'geschafft' | 'gescheitert', reason?: string) => {
    run.status = status
    run.ended = state.season.label
    run.seasons = state.season.number - run.startSeason + 1
    if (reason) run.reason = reason
    const text =
      status === 'geschafft'
        ? `Szenario geschafft: „${def.title}“ (${DIFFICULTY_LABEL[run.difficulty]}) nach ${run.seasons} ${run.seasons === 1 ? 'Saison' : 'Saisons'}! ${'★'.repeat(DIFFICULTY_STARS[run.difficulty])} – die Karriere geht frei weiter.`
        : `Szenario gescheitert: „${def.title}“ – ${reason} Die Karriere geht frei weiter.`
    state.news.push(newsItem(state, text, 'vorstand'))
    return true
  }
  if (res.done) return finish('geschafft')
  if (!sameClub) return finish('gescheitert', `Du hast ${run.clubName} verlassen.`)
  if (state.gameOver) return finish('gescheitert', 'Du wurdest entlassen.')
  if (res.failed) return finish('gescheitert', res.failed)
  if (state.season.number > run.deadline || (state.seasonEnded && state.season.number >= run.deadline)) return finish('gescheitert', 'Die Zeit ist abgelaufen.')
  return false
}

/** Aktueller Stand für die Anzeige */
export function scenarioStatus(state: GameState): { def: ScenarioDef; run: ScenarioRun; progress: string; left: number } | null {
  const run = state.scenario
  const def = run && scenarioById(run.id)
  if (!run || !def) return null
  const progress = state.userTeamId === run.clubId ? def.check(state, run).progress : ''
  return { def, run, progress, left: seasonsLeft(state, run) }
}

export { cupOf }

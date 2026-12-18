// Erfolge: werden nach jedem Spieltag, zum Saisonstart, beim Jobwechsel und
// beim Hochziehen von Talenten geprüft und bleiben dauerhaft freigeschaltet.
import type { GameState, SeasonSummary } from '../types'
import { MAX_ACADEMY } from './academy'
import { userLeague } from './query'
import { LAST_PLACE_GOAL } from './table'

export type AchievementGroup = 'Spiele' | 'Saison' | 'Pokal' | 'Europa' | 'Karriere' | 'Verein'

export interface Achievement {
  id: string
  title: string
  text: string
  group: AchievementGroup
  done: (s: GameState) => boolean
}

export const ACHIEVEMENT_GROUPS: AchievementGroup[] = ['Spiele', 'Saison', 'Pokal', 'Europa', 'Karriere', 'Verein']

/** Saisons, die der Trainer bis zum Ende betreut hat */
function managed(s: GameState): SeasonSummary[] {
  return s.history.filter((h) => !h.dismissedAt)
}

/** Längste Folge aufeinanderfolgender Saisons, die eine Bedingung erfüllen */
function longestRun(list: SeasonSummary[], ok: (h: SeasonSummary) => boolean): number {
  let best = 0
  let run = 0
  let prev: SeasonSummary | undefined
  for (const h of list) {
    const follows = prev && h.season === prev.season + 1
    run = ok(h) ? (follows && ok(prev!) ? run + 1 : 1) : 0
    best = Math.max(best, run)
    prev = h
  }
  return best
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

function reachedBundesliga(s: GameState): boolean {
  return s.history.some((h) => h.level === 1) || (!s.gameOver && userLeague(s).level === 1)
}

/** Meister, obwohl der Vorstand nur den Klassenerhalt erwartet hat */
function underdogTitle(h: SeasonSummary): boolean {
  return h.place === 1 && (h.objective.kind === 'klassenerhalt' || h.objective.label === LAST_PLACE_GOAL)
}

export const ACHIEVEMENTS: Achievement[] = [
  // Spiele
  { id: 'erster-sieg', group: 'Spiele', title: 'Erster Sieg', text: 'Gewinne dein erstes Pflichtspiel.', done: (s) => s.stats.wins >= 1 },
  { id: 'serie', group: 'Spiele', title: 'Siegesserie', text: 'Gewinne 5 Ligaspiele in Folge.', done: (s) => s.stats.bestWinStreak >= 5 },
  { id: 'ungeschlagen', group: 'Spiele', title: 'Ungeschlagen', text: 'Bleibe 10 Ligaspiele in Folge ohne Niederlage.', done: (s) => s.stats.bestUnbeaten >= 10 },
  {
    id: 'kantersieg',
    group: 'Spiele',
    title: 'Kantersieg',
    text: 'Gewinne ein Spiel mit mindestens 5 Toren Unterschied.',
    done: (s) => !!s.stats.biggestWin && s.stats.biggestWin.score[0] - s.stats.biggestWin.score[1] >= 5,
  },
  { id: 'comeback', group: 'Spiele', title: 'Comeback', text: 'Gewinne ein Spiel nach zwei Toren Rückstand.', done: (s) => s.stats.comebacks >= 1 },
  { id: 'mauer', group: 'Spiele', title: 'Die Mauer', text: 'Spiele in einer Saison 8-mal zu null in der Liga.', done: (s) => s.stats.cleanSheets >= 8 },
  // Saison
  { id: 'aufstieg', group: 'Saison', title: 'Aufsteiger', text: 'Steige in die nächsthöhere Liga auf.', done: (s) => managed(s).some((h) => h.move === 'auf') },
  {
    id: 'durchmarsch',
    group: 'Saison',
    title: 'Durchmarsch',
    text: 'Steige zweimal in Folge auf.',
    done: (s) => longestRun(managed(s), (h) => h.move === 'auf') >= 2,
  },
  { id: 'meister', group: 'Saison', title: 'Meister', text: 'Werde Meister deiner Liga.', done: (s) => managed(s).some((h) => h.place === 1) },
  {
    id: 'underdog',
    group: 'Saison',
    title: 'Meister mit dem Abstiegskandidaten',
    text: 'Werde Meister, obwohl der Vorstand nur den Klassenerhalt erwartet.',
    done: (s) => managed(s).some(underdogTitle),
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
    id: 'ausgezeichnet',
    group: 'Saison',
    title: 'Ausgezeichnet',
    text: 'Deine Spieler werden in einer Saison dreimal Spieler des Spieltags.',
    done: (s) => s.stats.ownPotm >= 3,
  },
  // Pokal
  { id: 'pokalsieger', group: 'Pokal', title: 'Pokalsieger', text: 'Gewinne einen Pokal.', done: (s) => s.stats.cupWins >= 1 },
  {
    id: 'pokalschreck',
    group: 'Pokal',
    title: 'Pokalschreck',
    text: 'Schlage im Pokal einen Verein, der mindestens drei Klassen höher spielt.',
    done: (s) => s.stats.giantKills >= 1,
  },
  { id: 'nervenstark', group: 'Pokal', title: 'Nervenstark', text: 'Gewinne ein Elfmeterschießen.', done: (s) => s.stats.shootoutWins >= 1 },
  // Europa
  { id: 'europareise', group: 'Europa', title: 'Europareise', text: 'Bestreite ein Spiel im Europapokal.', done: (s) => s.stats.euroMatches >= 1 },
  {
    id: 'europas-krone',
    group: 'Europa',
    title: 'Europas Krone',
    text: 'Gewinne einen europäischen Wettbewerb.',
    done: (s) => s.stats.euroTitles >= 1,
  },
  { id: 'koenigsklasse', group: 'Europa', title: 'Königsklasse', text: 'Gewinne den Meisterpokal.', done: (s) => s.stats.meisterTitles >= 1 },
  // Karriere
  { id: 'oberhaus', group: 'Karriere', title: 'Oberhaus', text: 'Trainiere einen Verein in der Bundesliga.', done: reachedBundesliga },
  {
    id: 'deutscher-meister',
    group: 'Karriere',
    title: 'Deutscher Meister',
    text: 'Gewinne die Bundesliga.',
    done: (s) => managed(s).some((h) => h.level === 1 && h.place === 1),
  },
  {
    id: 'dorfplatz',
    group: 'Karriere',
    title: 'Vom Dorfplatz in die Bundesliga',
    text: 'Starte in der Kreisliga oder tiefer und erreiche die Bundesliga.',
    done: (s) => s.stats.startLevel >= 8 && reachedBundesliga(s),
  },
  {
    id: 'jobwechsel',
    group: 'Karriere',
    title: 'Neue Herausforderung',
    text: 'Übernimm einen anderen Verein.',
    done: (s) => !s.gameOver && s.history.some((h) => h.teamId !== s.userTeamId),
  },
  { id: 'vereinslegende', group: 'Karriere', title: 'Vereinslegende', text: 'Trainiere einen Verein 5 Saisons lang.', done: (s) => seasonsAtClub(s) >= 5 },
  // Verein
  { id: 'eigengewaechs', group: 'Verein', title: 'Eigengewächs', text: 'Ziehe einen Spieler aus der U19 hoch.', done: (s) => s.stats.promotedYouth >= 1 },
  { id: 'talentschmiede', group: 'Verein', title: 'Talentschmiede', text: 'Ziehe 5 Spieler aus der U19 hoch.', done: (s) => s.stats.promotedYouth >= 5 },
  { id: 'ausverkauft', group: 'Verein', title: 'Ausverkauft', text: 'Spiele in einer Saison 5-mal vor ausverkauftem Haus.', done: (s) => s.stats.soldOut >= 5 },
  {
    id: 'bauherr',
    group: 'Verein',
    title: 'Bauherr',
    text: 'Schließe einen Stadionausbau ab.',
    done: (s) => (s.teams.find((t) => t.id === s.userTeamId)?.stadium.built ?? 0) > 0,
  },
  {
    id: 'jugendakademie',
    group: 'Verein',
    title: 'Nachwuchsfabrik',
    text: 'Baue die Jugendakademie auf die höchste Stufe aus.',
    done: (s) => s.teams.find((t) => t.id === s.userTeamId)?.academy === MAX_ACADEMY,
  },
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
  for (const a of ACHIEVEMENTS) {
    if (state.achievements[a.id] || !a.done(state)) continue
    state.achievements[a.id] = { season: state.season.label, matchday: state.season.played }
    state.news.push({
      id: `n${state.nextId++}`,
      season: state.season.number,
      matchday: state.season.played,
      kind: 'erfolg',
      text: `Erfolg freigeschaltet: „${a.title}“ – ${a.text.replace(/\.$/, '')}.`,
    })
    fresh.push(a)
  }
  return fresh
}

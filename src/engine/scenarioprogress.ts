// Spielstandübergreifender Fortschritt der Szenarien. Er liegt nicht im
// Spielstand, sondern unter einem eigenen Schlüssel im Browser (src/store/storage.ts),
// damit er Speicherplätze, neue Karrieren und gelöschte Spielstände überdauert.
// Jeder Versuch (Karriere mit Szenario) ist ein Eintrag; der Status steigt nur:
// laufend → gescheitert → geschafft. Ein älterer Spielstand kann einen
// geschafften Versuch also nicht mehr zurücksetzen.
import type { Difficulty, GameState, ScenarioRun } from '../types'
import { DIFFICULTIES, DIFFICULTY_STARS, SCENARIOS } from './scenarios'

export interface ScenarioAttempt {
  runId: string
  id: string
  difficulty: Difficulty
  status: ScenarioRun['status']
  club: string
  /** Startsaison und Entscheidung (Saisonbezeichnung) */
  ended?: string
  seasons?: number
  /** zuletzt aktualisiert (ISO) */
  at: string
}

export interface ScenarioProgress {
  version: 1
  attempts: ScenarioAttempt[]
}

/** höchstens so viele Versuche merken (die ältesten offenen fallen zuerst weg) */
export const MAX_ATTEMPTS = 300

export function emptyProgress(): ScenarioProgress {
  return { version: 1, attempts: [] }
}

const RANK: Record<ScenarioRun['status'], number> = { laeuft: 0, gescheitert: 1, geschafft: 2 }

/** Eintrag aus einem Spielstand */
export function attemptOf(state: Pick<GameState, 'scenario'>, at: string): ScenarioAttempt | null {
  const r = state.scenario
  if (!r) return null
  return {
    runId: r.runId,
    id: r.id,
    difficulty: r.difficulty,
    status: r.status,
    club: r.clubName,
    ...(r.ended ? { ended: r.ended } : {}),
    ...(r.seasons ? { seasons: r.seasons } : {}),
    at,
  }
}

/** Versuch eintragen (Status steigt nur). Gibt dasselbe Objekt zurück, wenn sich nichts ändert. */
export function mergeAttempt(progress: ScenarioProgress, a: ScenarioAttempt): ScenarioProgress {
  const i = progress.attempts.findIndex((x) => x.runId === a.runId)
  if (i >= 0) {
    const old = progress.attempts[i]
    if (RANK[a.status] <= RANK[old.status]) return progress
    const attempts = [...progress.attempts]
    attempts[i] = a
    return { ...progress, attempts }
  }
  let attempts = [...progress.attempts, a]
  if (attempts.length > MAX_ATTEMPTS) {
    // Geschaffte bleiben, sonst fallen die ältesten weg
    const drop = attempts.findIndex((x) => x.status !== 'geschafft')
    attempts = attempts.filter((_, j) => j !== (drop >= 0 ? drop : 0))
  }
  return { ...progress, attempts }
}

/** Gelesene Daten prüfen (fremde oder kaputte Einträge fallen weg) */
export function parseProgress(raw: unknown): ScenarioProgress {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as ScenarioProgress).attempts)) return emptyProgress()
  const attempts = (raw as ScenarioProgress).attempts.filter(
    (a): a is ScenarioAttempt =>
      !!a &&
      typeof a.runId === 'string' &&
      typeof a.id === 'string' &&
      DIFFICULTIES.includes(a.difficulty) &&
      a.status in RANK &&
      typeof a.club === 'string',
  )
  return { version: 1, attempts }
}

/** Bester geschaffter Schwierigkeitsgrad eines Szenarios */
export function bestDifficulty(progress: ScenarioProgress, id: string): Difficulty | null {
  let best: Difficulty | null = null
  for (const a of progress.attempts) {
    if (a.id !== id || a.status !== 'geschafft') continue
    if (!best || DIFFICULTY_STARS[a.difficulty] > DIFFICULTY_STARS[best]) best = a.difficulty
  }
  return best
}

export function starsFor(progress: ScenarioProgress, id: string): number {
  const d = bestDifficulty(progress, id)
  return d ? DIFFICULTY_STARS[d] : 0
}

/** Schnellster Erfolg eines Szenarios auf einem Schwierigkeitsgrad */
export function bestRun(progress: ScenarioProgress, id: string, d: Difficulty): ScenarioAttempt | null {
  return (
    progress.attempts
      .filter((a) => a.id === id && a.difficulty === d && a.status === 'geschafft')
      .sort((a, b) => (a.seasons ?? 99) - (b.seasons ?? 99))[0] ?? null
  )
}

export function attemptsFor(progress: ScenarioProgress, id: string): { total: number; won: number; lost: number; running: number } {
  const list = progress.attempts.filter((a) => a.id === id)
  return {
    total: list.length,
    won: list.filter((a) => a.status === 'geschafft').length,
    lost: list.filter((a) => a.status === 'gescheitert').length,
    running: list.filter((a) => a.status === 'laeuft').length,
  }
}

export const MAX_STARS = SCENARIOS.length * DIFFICULTY_STARS.schwer

export const RANKS: { min: number; title: string }[] = [
  { min: 0, title: 'Neuling' },
  { min: 0.1, title: 'Herausforderer' },
  { min: 0.3, title: 'Taktikfuchs' },
  { min: 0.5, title: 'Krisenmanager' },
  { min: 0.75, title: 'Meistertrainer' },
  { min: 1, title: 'Fußballlegende' },
]

/** Gesamtfortschritt über alle Szenarien und Spielstände */
export function overallProgress(progress: ScenarioProgress): {
  stars: number
  max: number
  share: number
  solved: number
  perfect: number
  title: string
  next: { title: string; stars: number } | null
} {
  const stars = SCENARIOS.reduce((sum, s) => sum + starsFor(progress, s.id), 0)
  const share = stars / MAX_STARS
  const rank = [...RANKS].reverse().find((r) => share >= r.min - 1e-9) ?? RANKS[0]
  const nextRank = RANKS.find((r) => r.min > share + 1e-9)
  return {
    stars,
    max: MAX_STARS,
    share,
    solved: SCENARIOS.filter((s) => starsFor(progress, s.id) > 0).length,
    perfect: SCENARIOS.filter((s) => starsFor(progress, s.id) === DIFFICULTY_STARS.schwer).length,
    title: rank.title,
    next: nextRank ? { title: nextRank.title, stars: Math.ceil(nextRank.min * MAX_STARS - 1e-9) } : null,
  }
}

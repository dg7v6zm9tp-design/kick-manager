// Regeln laufender Szenarien, die andere Module prüfen (ohne Abhängigkeiten,
// damit Transfers & Co. sie ohne Importzyklus nutzen können).
import type { GameState } from '../types'

/** Szenarien, in denen keine Spieler von außen kommen dürfen */
export const NO_SIGNINGS = new Set(['eigengewaechse'])

/** Läuft ein Szenario, das Neuzugänge verbietet? Dann der Grund, sonst null. */
export function signingRule(state: Pick<GameState, 'scenario' | 'userTeamId'>): string | null {
  const run = state.scenario
  if (!run || run.status !== 'laeuft' || run.clubId !== state.userTeamId) return null
  return NO_SIGNINGS.has(run.id) ? 'Szenario „Nur Eigengewächse“: Neuzugänge von außen sind tabu.' : null
}

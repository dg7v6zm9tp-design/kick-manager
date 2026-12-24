// Einfache Abfragen auf den Spielstand (ohne weitere Abhängigkeiten).
import type { GameState, League, NewsItem, Player, Team } from '../types'

export function teamById(state: Pick<GameState, 'teams'>, id: string): Team {
  const t = state.teams.find((x) => x.id === id)
  if (!t) throw new Error(`Team ${id} nicht gefunden`)
  return t
}

/** Kader eines Vereins (ohne Spieler der eigenen U23, siehe src/engine/second.ts) */
export function squadOf(state: Pick<GameState, 'players'>, teamId: string): Player[] {
  return Object.values(state.players).filter((p) => p.teamId === teamId && p.u23 !== teamId)
}

/** Alle Spieler eines Vereins, auch die der U23 (Verträge, Gehälter) */
export function clubPlayers(state: Pick<GameState, 'players'>, teamId: string): Player[] {
  return Object.values(state.players).filter((p) => p.teamId === teamId)
}

export function playerName(p: Pick<Player, 'firstName' | 'lastName'>): string {
  return `${p.firstName} ${p.lastName}`
}

export function leagueById(state: Pick<GameState, 'leagues'>, id: string): League | undefined {
  return state.leagues.find((l) => l.id === id)
}

/** Liga, in der ein Verein spielt (undefined für Vereine außerhalb des Ligensystems) */
export function leagueOf(state: Pick<GameState, 'leagues' | 'teams'>, teamId: string): League | undefined {
  const team = state.teams.find((t) => t.id === teamId)
  return team ? leagueById(state, team.leagueId) : undefined
}

/** Liga des eigenen Vereins (wird als einzige mit Spielern simuliert) */
export function userLeague(state: Pick<GameState, 'leagues' | 'teams' | 'userTeamId'>): League {
  const league = leagueOf(state, state.userTeamId)
  if (!league) throw new Error('Liga des eigenen Vereins fehlt')
  return league
}

/** Spieltage der eigenen Liga in dieser Saison */
export function seasonRounds(state: Pick<GameState, 'leagues' | 'teams' | 'userTeamId'>): number {
  return userLeague(state).matchdays.length
}

/** Winterpause nach so vielen Spieltagen (Ende der Hinrunde) */
export function winterBreak(state: Pick<GameState, 'leagues' | 'teams' | 'userTeamId'>): number {
  return Math.floor(seasonRounds(state) / 2)
}

/** Neue Meldung mit fortlaufender ID (verändert state.nextId) */
export function newsItem(state: GameState, text: string, kind: NewsItem['kind']): NewsItem {
  return { id: `n${state.nextId++}`, season: state.season.number, matchday: state.season.played, text, kind }
}

/** Für die Namenssuche: Kleinbuchstaben ohne Akzente („Yılmaz“ findet man mit „yilmaz“) */
export function foldText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ł/g, 'l')
    .replace(/[øœ]/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/[đð]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

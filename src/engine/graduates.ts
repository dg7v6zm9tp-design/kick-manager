// Ehrentafel „Eigengewächse“: Wer aus der eigenen Jugend in den Kader aufrückt,
// kommt auf die Tafel seines Vereins und bleibt dort – mit Höchststärke,
// Einsätzen und Toren für den Verein, A-Länderspielen und einem Verkauf.
// Abhängig nur von Typen und einfachen Abfragen (kein Import der Jugend-Module).
import type { GameState, Graduate, Player } from '../types'
import { trainedSeasons } from './claims'

/** Einsätze und Tore für einen Verein laut Karrieredaten (ohne laufende Saison) */
function atClub(p: Pick<Player, 'career'>, teamId: string): { apps: number; goals: number } {
  let apps = 0
  let goals = 0
  for (const [, id, a, g] of p.career ?? []) {
    if (id !== teamId) continue
    apps += a
    goals += g
  }
  return { apps, goals }
}

function entryOf(p: Player, season: number): Graduate {
  return {
    id: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    position: p.position,
    age: p.age,
    ...(p.nation ? { nation: p.nation } : {}),
    ...(p.origin ? { origin: p.origin } : {}),
    season,
    start: p.strength,
    peak: p.strength,
    apps: 0,
    goals: 0,
  }
}

/** Beim Aufrücken in den Kader: auf die Ehrentafel des Vereins (verändert state). `trained`: Saisons in der Akademie */
export function recordGraduate(state: GameState, p: Player, clubId = state.userTeamId, trained?: number): void {
  const list = ((state.graduates ??= {})[clubId] ??= [])
  if (!list.some((g) => g.id === p.id)) list.push({ ...entryOf(p, state.season.number), ...(trained ? { trained } : {}) })
}

/** Beim Verkauf eines Eigengewächses: Verein und Ablöse festhalten (verändert state) */
export function noteGraduateSale(state: GameState, playerId: string, clubId: string, to: string, fee: number): void {
  const g = state.graduates?.[clubId]?.find((x) => x.id === playerId)
  if (g && fee > 0) g.sold = { to, fee, season: state.season.number }
}

/** Entwicklung fortschreiben: Stärke, Einsätze, Länderspiele; wer fehlt, hat die Karriere beendet (verändert state) */
export function updateGraduates(state: GameState): void {
  const all = (state.graduates ??= {})
  // Eigengewächse aus der Zeit vor der Ehrentafel nachtragen
  for (const p of Object.values(state.players)) {
    if (!p.homegrown) continue
    const list = (all[p.homegrown] ??= [])
    if (!list.some((g) => g.id === p.id)) {
      list.push({ ...entryOf(p, state.season.number), season: firstSeasonAt(p, p.homegrown) ?? state.season.number, trained: trainedSeasons(p, p.homegrown) })
    }
  }
  for (const [club, list] of Object.entries(all)) {
    for (const g of list) {
      const p = state.players[g.id]
      if (!p) {
        // nicht mehr im Spiel: Karriereende oder Wechsel in eine nicht simulierte Liga
        if (g.age >= 31) g.retired = true
        else if (!g.sold) g.gone = true
        continue
      }
      g.age = p.age
      g.peak = Math.max(g.peak, p.strength)
      const c = atClub(p, club)
      g.apps = c.apps
      g.goals = c.goals
      if (p.intl?.caps) g.caps = p.intl.caps
    }
  }
}

function firstSeasonAt(p: Player, clubId: string): number | undefined {
  const seasons = (p.career ?? []).filter((l) => l[1] === clubId).map((l) => l[0])
  return seasons.length > 0 ? Math.min(...seasons) : undefined
}

export interface HonorRow extends Graduate {
  /** spielt noch für den Verein */
  active: boolean
  /** aktueller Verein (falls woanders) */
  club?: string
  /** aktuelle Stärke (falls noch aktiv) */
  strength?: number
}

/** Ehrentafel eines Vereins mit laufender Saison, beste zuerst */
export function honorRoll(state: Pick<GameState, 'graduates' | 'players' | 'teams'>, clubId: string): HonorRow[] {
  const byId = new Map<string, HonorRow>((state.graduates?.[clubId] ?? []).map((g) => [g.id, { ...g, active: false }]))
  for (const p of Object.values(state.players)) {
    if (p.homegrown !== clubId) continue
    const row = byId.get(p.id) ?? { ...entryOf(p, firstSeasonAt(p, clubId) ?? 0), active: false }
    byId.set(p.id, row)
  }
  for (const row of byId.values()) {
    const p = state.players[row.id]
    if (!p) continue
    row.active = p.teamId === clubId
    row.strength = p.strength
    row.peak = Math.max(row.peak, p.strength)
    row.age = p.age
    if (p.intl?.caps) row.caps = p.intl.caps
    // laufende Saison
    const c = atClub(p, clubId)
    row.apps = c.apps + (row.active ? p.stats.apps : 0)
    row.goals = c.goals + (row.active ? p.stats.goals : 0)
    if (!row.active) row.club = p.teamId ? (state.teams.find((t) => t.id === p.teamId)?.name ?? undefined) : 'vereinslos'
  }
  return [...byId.values()].sort((a, b) => b.peak - a.peak || b.apps - a.apps || a.lastName.localeCompare(b.lastName, 'de'))
}

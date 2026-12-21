// Planungshilfe für den Finanzbildschirm: welche Gehälter zum Saisonende frei werden,
// was Verlängerungen kosten würden und – nach dem letzten Spieltag – womit der Verein
// in die neue Saison geht. Eigenes Modul, weil es transfers.ts braucht und
// transfers.ts seinerseits wages.ts.
import type { GameState, Player } from '../types'
import { etatOf, financePlan, nextEtat, type FinancePlan } from './etat'
import { payroll } from './finance'
import { squadOf, teamById } from './query'
import { contractAsk, extensionYears, preferredYears } from './transfers'
import { nextSeasonView, seasonSurplus, type NextSeasonView } from './wages'

export interface ExpiringContract {
  player: Player
  /** erste Forderung des Beraters bei Wunschlaufzeit; null = beendet seine Karriere */
  ask: number | null
}

export interface WagePlan {
  /** laufende Gehälter */
  payroll: number
  /** Gehaltsrahmen des Kaderetats */
  cap: number
  /** Verträge, die mit dieser Saison enden (eigene Spieler, keine Leihspieler) */
  expiring: ExpiringContract[]
  /** ausgeliehene Spieler, die zum Saisonende zurückgehen */
  loansBack: Player[]
  /** Gehälter, die zum Saisonende frei werden */
  freed: number
  /** Gehälter der Auslaufenden heute bzw. bei Verlängerung aller, die verlängern können */
  renewNow: number
  renewAsk: number
  /** Überschuss der Saison bisher */
  surplus: number
  /** Finanzplan bis zum Ende der nächsten Saison */
  plan: FinancePlan
  /** nach dem letzten Spieltag: Wirtschaftskraft, Gehälter und Gehaltsrahmen der neuen Saison */
  next: (NextSeasonView & { wageFrame: number }) | null
}

/** Gehaltsplanung des eigenen Vereins für den Finanzbildschirm */
export function wagePlan(state: GameState): WagePlan {
  const team = teamById(state, state.userTeamId)
  const squad = squadOf(state, team.id)
  const loansBack = squad.filter((p) => p.loan && p.loan.fromId !== team.id)
  const own = squad.filter((p) => !(p.loan && p.loan.fromId !== team.id))
  const expiring = own
    .filter((p) => p.contractYears === 0)
    .sort((a, b) => b.salary - a.salary)
    .map((player) => {
      const years = extensionYears(player).length > 0 ? preferredYears(player) : 0
      return { player, ask: years > 0 && !player.wantsOut ? contractAsk(state, player, years) : null }
    })
  const freed = [...expiring.map((e) => e.player), ...loansBack].reduce((s, p) => s + p.salary, 0)
  const renewable = expiring.filter((e) => e.ask !== null)
  return {
    payroll: payroll(state, team.id),
    cap: etatOf(state).wageFrame,
    expiring,
    loansBack,
    freed,
    renewNow: renewable.reduce((s, e) => s + e.player.salary, 0),
    renewAsk: renewable.reduce((s, e) => s + (e.ask ?? 0), 0),
    surplus: seasonSurplus(state),
    plan: financePlan(state),
    next: nextView(state),
  }
}

function nextView(state: GameState): (NextSeasonView & { wageFrame: number }) | null {
  const view = nextSeasonView(state)
  const frame = nextEtat(state)
  return view && frame ? { ...view, wageFrame: frame.wageFrame } : null
}

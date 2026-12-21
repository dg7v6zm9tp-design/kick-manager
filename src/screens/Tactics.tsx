import { useState } from 'react'
import { Pitch } from '../components/Pitch'
import { FitnessBar, FormMeter, PosBadge, StatusTag } from '../components/PlayerBits'
import { Button, Card, Segmented, Title } from '../components/ui'
import { FormationEditor } from '../components/FormationEditor'
import { OddsBar, OddsInfo, useNextMatchOdds } from '../components/Odds'
import { formationChoices, formationSlots } from '../engine/formations'
import { fitnessOf, tiredStarters } from '../engine/fitness'
import { bestFor, captainBonus, INSTRUCTIONS, INSTRUCTION_LIST, instructionOf, resolveRoles, ROLE_KEYS, ROLE_LABEL } from '../engine/instructions'
import { chooseBench, effectiveStrength, isAvailable, lineupIssues, positionFit } from '../engine/lineup'
import { profileOf } from '../engine/match'
import { nextFixture } from '../engine/cup'
import { expectedStyle, squadOf, teamById } from '../engine/season'
import { TRAINING, TRAINING_LIST } from '../engine/training'
import { useGame } from '../store/game'
import type { Player, PlayStyle, Pressing, RoleKey, Team } from '../types'
import { sortPlayers } from './Squad'

const STYLES: PlayStyle[] = ['defensiv', 'ausgewogen', 'offensiv']
const PRESSINGS: Pressing[] = ['niedrig', 'mittel', 'hoch']

export function Tactics() {
  const game = useGame((s) => s.game)!
  const { setFormation, setStyle, setPressing, bestEleven, putOnSlot, swap } = useGame()
  const [selected, setSelected] = useState<number | null>(null)
  const [editor, setEditor] = useState(false)
  const team = teamById(game, game.userTeamId)
  const squad = squadOf(game, team.id)
  const slots = formationSlots(team.tactics.formation)
  const issues = lineupIssues(team.lineup, team.tactics.formation, game.players)
  const issueAt = new Map(issues.map((i) => [i.slot, i]))
  const profile = profileOf({ teamId: team.id, tactics: team.tactics, lineup: team.lineup, bench: chooseBench(squad, team.lineup), players: squad.filter(isAvailable) })
  const others = sortPlayers(
    squad.filter((p) => !team.lineup.includes(p.id)),
    'position',
  )

  function tapSlot(i: number) {
    if (selected === null) setSelected(i)
    else if (selected === i) setSelected(null)
    else {
      swap(selected, i)
      setSelected(null)
    }
  }

  function tapPlayer(p: Player) {
    if (selected === null || !isAvailable(p)) return
    putOnSlot(selected, p.id)
    setSelected(null)
  }

  const tired = tiredStarters(game)
  const starters = team.lineup.map((id) => (id ? game.players[id] : undefined)).filter((p): p is Player => !!p && p.teamId === team.id)
  const roles = resolveRoles(team.roles, starters, squad)
  const problems = issues.filter((i) => i.kind !== 'position').length
  const wrongPos = issues.filter((i) => i.kind === 'position').length

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:grid-rows-[auto_1fr]">
      <div className="grid content-start gap-3 md:col-start-1 md:row-start-1">
        <Card className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <Title>Aufstellung</Title>
            <Button variant="ghost" onClick={() => { bestEleven(); setSelected(null) }}>
              Beste Elf automatisch
            </Button>
          </div>
          <div>
            <div className="mb-1 text-xs text-mut">Formation</div>
            <div className="flex flex-wrap gap-1">
              {formationChoices(game, team.tactics.formation).map((f) => (
                <button
                  key={f.value}
                  aria-pressed={team.tactics.formation === f.value}
                  onClick={() => { setFormation(f.value); setSelected(null) }}
                  className={`min-h-10 max-w-[12rem] truncate rounded-lg px-3 text-sm font-semibold ${f.custom ? '' : 'num'} ${team.tactics.formation === f.value ? 'bg-club text-club-ink' : 'bg-panel2 text-mut hover:text-ink'}`}
                >
                  {f.label}
                </button>
              ))}
              <button
                onClick={() => setEditor(true)}
                className="min-h-10 rounded-lg border border-dashed border-line px-3 text-sm font-semibold text-mut hover:text-ink"
              >
                + Eigene Formation
              </button>
            </div>
          </div>
          {editor && <FormationEditor current={team.tactics.formation} onClose={() => { setEditor(false); setSelected(null) }} />}
          <Segmented label="Spielstil" value={team.tactics.style} options={STYLES} onChange={setStyle} />
          <Segmented label="Pressing" value={team.tactics.pressing} options={PRESSINGS} onChange={setPressing} />
          <div className="grid grid-cols-3 gap-3">
            {([['Angriff', profile.att], ['Mittelfeld', profile.mid], ['Abwehr', profile.def]] as const).map(([label, v]) => (
              <div key={label}>
                <div className="flex justify-between text-xs text-mut">
                  <span>{label}</span>
                  <span className="num">{Math.round(v)}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-line">
                  <div className="h-full rounded-full bg-club" style={{ width: `${Math.min(100, v)}%` }} />
                </div>
              </div>
            ))}
          </div>
          {team.tactics.pressing === 'hoch' && <p className="text-xs text-mut">Hohes Pressing erobert mehr Bälle, kostet aber Kondition.</p>}
          <NextOdds />
        </Card>


        <p className="text-sm text-mut" aria-live="polite">
          {selected !== null
            ? 'Tippe einen anderen Platz zum Tauschen oder einen Spieler aus der Liste.'
            : 'Tippe auf einen Spieler im Feld, um ihn zu tauschen oder zu ersetzen.'}
          {problems > 0 && <span className="block font-semibold text-loss">{problems} Platz/Plätze ohne einsatzfähigen Spieler.</span>}
          {wrongPos > 0 && <span className="block text-draw">{wrongPos} Spieler auf ungewohnter Position – Stärkeabzug.</span>}
          {tired.length > 0 && (
            <span className="block text-draw">
              Müde in der Startelf: {tired.map((p) => `${p.lastName} (${fitnessOf(p)} %)`).join(', ')}. Müde Spieler sind schwächer und verletzen sich eher.
            </span>
          )}
        </p>
      </div>

      <div className="grid content-start gap-3 md:col-start-2 md:row-span-2 md:row-start-1">
        <Pitch className="mx-auto max-w-md">
          {slots.map((s, i) => {
            const id = team.lineup[i]
            const p = id ? game.players[id] : undefined
            const issue = issueAt.get(i)
            const captain = !!id && id === roles.captain
            const ring = selected === i ? 'ring-4 ring-white' : issue?.kind === 'leer' || issue?.kind === 'nicht verfügbar' ? 'ring-2 ring-loss' : issue ? 'ring-2 ring-draw' : ''
            return (
              <button
                key={i}
                onClick={() => tapSlot(i)}
                className="absolute flex w-20 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5"
                style={{ left: `${s.x}%`, top: `${s.y}%` }}
                aria-label={`${s.pos}: ${p ? `${p.firstName} ${p.lastName}` : 'leer'}`}
              >
                <span className={`relative grid size-10 place-items-center rounded-full bg-club font-display text-lg font-bold text-club-ink shadow-lg ${ring}`}>
                  {p ? p.shirt : '+'}
                  {captain && (
                    <span className="absolute -right-1.5 -top-1 grid size-4 place-items-center rounded-full bg-white font-sans text-[10px] font-bold leading-none text-night" title="Kapitän">
                      C
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate rounded bg-night/75 px-1 text-[11px] font-semibold leading-4 text-white">
                  {p ? p.lastName : s.pos}
                </span>
                <span className="text-[10px] font-semibold leading-3 text-white/85 num">
                  {s.pos}
                  {p && ` · ${Math.round(effectiveStrength(p, s.pos))}`}
                  {issue?.penalty ? ` −${issue.penalty}%` : ''}
                </span>
                {p && <FitnessBar fitness={fitnessOf(p)} className="w-8 bg-night/60" />}
              </button>
            )
          })}
        </Pitch>

        <Card className="p-2">
          <div className="px-2 pb-1 text-sm font-semibold">Ersatzbank und Reserve</div>
          <ul className="grid gap-1">
            {others.map((p) => {
              const slotPos = selected !== null ? slots[selected].pos : null
              const fit = slotPos ? positionFit(p.position, slotPos) : 1
              const available = isAvailable(p)
              return (
                <li key={p.id}>
                  <button
                    disabled={selected === null || !available}
                    onClick={() => tapPlayer(p)}
                    className={`grid w-full grid-cols-[2.5rem_minmax(0,1fr)_auto_2.5rem] items-center gap-2 rounded-xl px-2 py-2 text-left ${selected !== null && available ? 'hover:bg-panel2' : ''} ${available ? '' : 'opacity-50'}`}
                  >
                    <PosBadge pos={p.position} />
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate">{p.firstName[0]}. {p.lastName}</span>
                      <StatusTag p={p} />
                    </span>
                    <span className="flex items-center gap-2 text-xs text-mut num">
                      <FitnessBar fitness={fitnessOf(p)} className="w-6" />
                      <FormMeter form={p.form} />
                      {slotPos && fit < 1 && <span className="text-draw">−{Math.round((1 - fit) * 100)}%</span>}
                    </span>
                    <span className="text-right font-display text-xl font-bold num">{p.strength}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>

      <div className="grid content-start gap-4 md:col-start-1 md:row-start-2">
        <InstructionCard />
        <RolesCard team={team} squad={squad} />
        <TrainingCard />
      </div>
    </div>
  )
}

/** Spielanweisung: wie die Mannschaft angreift */
/** Siegchance gegen den nächsten Gegner: rechnet nach jeder Änderung neu */
function NextOdds() {
  const game = useGame((s) => s.game)!
  const { odds, pending, previous } = useNextMatchOdds(game, true)
  const next = nextFixture(game)
  if (!next || game.seasonEnded) return null
  const m = next.kind === 'liga' ? next.match : next.tie
  const opp = teamById(game, m.homeId === game.userTeamId ? m.awayId : m.homeId)
  return (
    <div className="grid gap-1 border-t border-line pt-3">
      <div className="text-xs text-mut">
        Siegchance gegen <b className="text-ink">{opp.name}</b> ({next.kind !== 'liga' && next.tie.neutral ? 'neutraler Ort' : m.homeId === game.userTeamId ? 'Heimspiel' : 'Auswärtsspiel'})
        {pending && odds ? ' · rechnet neu …' : ''}
      </div>
      <OddsBar odds={odds} pending={pending} previous={previous} showGoals={false} />
      <OddsInfo />
    </div>
  )
}

function InstructionCard() {
  const game = useGame((s) => s.game)!
  const tactics = teamById(game, game.userTeamId).tactics
  const setInstruction = useGame((s) => s.setInstruction)
  const current = instructionOf(tactics)
  const def = INSTRUCTIONS[current]
  const next = game.gameOver || game.seasonEnded ? null : nextFixture(game)
  const m = next ? (next.kind === 'liga' ? next.match : next.tie) : null
  const oppId = m ? (m.homeId === game.userTeamId ? m.awayId : m.homeId) : null
  const opp = oppId ? teamById(game, oppId) : null
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Spielanweisung</Title>
        <p className="mt-1 text-sm text-mut">Ob sie hilft, hängt vom Gegner ab: seinem Spielstil, Pressing und seiner Formation.</p>
        {m && opp && (
          <p className="mt-1 text-sm">
            Nächster Gegner: <span className="font-semibold">{opp.shortName}</span>, spielt vermutlich {expectedStyle(game, opp.id, m.homeId === opp.id)}.
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Spielanweisung">
        {INSTRUCTION_LIST.map((id) => {
          const d = INSTRUCTIONS[id]
          const active = id === current
          return (
            <button
              key={id}
              role="radio"
              aria-checked={active}
              onClick={() => setInstruction(id)}
              className={`min-h-14 rounded-xl px-3 py-2 text-left ${id === 'normal' ? 'col-span-2' : ''} ${active ? 'bg-club text-club-ink' : 'bg-panel2 hover:bg-line'}`}
            >
              <div className="text-sm font-semibold">{d.label}</div>
              <div className={`text-xs ${active ? '' : 'text-mut'}`}>{d.text}</div>
            </button>
          )
        })}
      </div>
      <ProsCons pros={def.pros} cons={def.cons} />
    </Card>
  )
}

const ROLE_HINT: Record<RoleKey, string> = {
  captain: 'Solange er spielt, 1–2 % mehr Mannschaftsstärke – erfahrene Spieler führen besser.',
  penalty: 'Tritt bei Strafstößen an und als Erster im Elfmeterschießen.',
  freekick: 'Schießt direkte Freistöße aufs Tor.',
}

/** Kapitän, Elfmeter- und Freistoßschütze */
function RolesCard({ team, squad }: { team: Team; squad: Player[] }) {
  const game = useGame((s) => s.game)!
  const setRole = useGame((s) => s.setRole)
  const starters = team.lineup.map((id) => (id ? game.players[id] : undefined)).filter((p): p is Player => !!p && p.teamId === team.id)
  const resolved = resolveRoles(team.roles, starters, squad)
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Rollen</Title>
        <p className="mt-1 text-sm text-mut">Ohne Vorgabe übernimmt der Beste der Startelf.</p>
      </div>
      {ROLE_KEYS.map((role) => {
        const chosen = team.roles?.[role]
        const valid = chosen && squad.some((p) => p.id === chosen) ? chosen : ''
        const auto = bestFor(role, starters)
        const holder = resolved[role] ? game.players[resolved[role]!] : undefined
        const benched = !!holder && !starters.includes(holder)
        const options = [...squad].sort((a, b) => (bestFor(role, [a, b]) === a ? -1 : 1))
        return (
          <label key={role} className="grid gap-1">
            <span className="flex items-baseline justify-between gap-2 text-sm font-semibold">
              {ROLE_LABEL[role]}
              {role === 'captain' && holder && <span className="text-xs font-normal text-mut num">+{Math.round((captainBonus(holder.age) - 1) * 1000) / 10} %</span>}
            </span>
            <select
              value={valid}
              onChange={(e) => setRole(role, e.target.value || null)}
              className="min-h-11 w-full rounded-xl border border-line bg-panel2 px-3 text-base"
            >
              <option value="">Automatisch{auto ? ` (${auto.lastName})` : ''}</option>
              {options.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName[0]}. {p.lastName} · {p.position} · {p.strength}
                </option>
              ))}
            </select>
            <span className="text-xs text-mut">
              {benched ? `${holder!.lastName} steht nicht in der Startelf – bis zur Einwechslung übernimmt ein anderer. ` : ''}
              {ROLE_HINT[role]}
            </span>
          </label>
        )
      })}
    </Card>
  )
}

function ProsCons({ pros, cons }: { pros: string[]; cons: string[] }) {
  return (
    <ul className="grid gap-1 text-sm" aria-live="polite">
      {pros.map((t) => (
        <li key={t} className="flex gap-2">
          <span className="w-3 shrink-0 font-bold text-win">+</span>
          {t}
        </li>
      ))}
      {cons.map((t) => (
        <li key={t} className="flex gap-2">
          <span className="w-3 shrink-0 font-bold text-loss">−</span>
          {t}
        </li>
      ))}
    </ul>
  )
}

/** Wochenschwerpunkt im Training */
function TrainingCard() {
  const focus = useGame((s) => s.game!.training)
  const setTraining = useGame((s) => s.setTraining)
  const def = TRAINING[focus]
  return (
    <Card className="grid gap-3">
      <div>
        <Title>Training</Title>
        <p className="mt-1 text-sm text-mut">Der Schwerpunkt gilt für jede Trainingswoche, bis du ihn änderst.</p>
      </div>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Trainingsschwerpunkt">
        {TRAINING_LIST.map((id) => {
          const d = TRAINING[id]
          const active = id === focus
          return (
            <button
              key={id}
              role="radio"
              aria-checked={active}
              onClick={() => setTraining(id)}
              className={`min-h-14 rounded-xl px-3 py-2 text-left ${id === 'ausgewogen' ? 'col-span-2' : ''} ${active ? 'bg-club text-club-ink' : 'bg-panel2 hover:bg-line'}`}
            >
              <div className="text-sm font-semibold">{d.label}</div>
              <div className={`text-xs ${active ? '' : 'text-mut'}`}>{d.text}</div>
            </button>
          )
        })}
      </div>
      <ProsCons pros={def.pros} cons={def.cons} />
    </Card>
  )
}

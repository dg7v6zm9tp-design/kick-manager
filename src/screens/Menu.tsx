import { useState } from 'react'
import { FanMeter } from '../components/FanCard'
import { ACHIEVEMENTS } from '../engine/achievements'
import { userLeague } from '../engine/query'
import { reputation } from '../engine/reputation'
import { Crest } from '../components/Crest'
import { formatSavedAt, SaveSlots } from '../components/SaveSlots'
import { ExportSave, ImportSave } from '../components/SaveTransfer'
import { Button, Card, Title } from '../components/ui'
import { teamById } from '../engine/season'
import { useGame } from '../store/game'
import { storageAvailable } from '../store/storage'
import { formatMoney } from '../engine/value'
import { netWorth } from '../engine/privatelife'

function confidenceLabel(c: number): string {
  if (c >= 75) return 'Der Vorstand ist begeistert.'
  if (c >= 50) return 'Der Vorstand ist zufrieden.'
  if (c >= 30) return 'Der Vorstand wird ungeduldig.'
  return 'Dein Stuhl wackelt.'
}

export function Menu() {
  const game = useGame((s) => s.game)!
  const slot = useGame((s) => s.slot)
  const saveError = useGame((s) => s.saveError)
  const savedAt = useGame((s) => s.savedAt)
  const newSetup = useGame((s) => s.newSetup)
  const go = useGame((s) => s.go)
  const [confirmNew, setConfirmNew] = useState(false)
  const team = teamById(game, game.userTeamId)
  const c = game.boardConfidence
  const canStore = storageAvailable()
  const unlocked = ACHIEVEMENTS.filter((a) => game.achievements[a.id]).length
  const rep = reputation(game)

  return (
    <div className="grid gap-4">
      <Card className="grid gap-3">
        <div className="flex items-center gap-3">
          <Crest team={team} size={48} />
          <div className="min-w-0">
            <div className="truncate font-display text-2xl font-bold leading-tight">{game.managerName}</div>
            <div className="text-sm text-mut">
              {game.gameOver ? 'Ohne Verein' : `Trainer bei ${team.name}`} · {userLeague(game).name} · Saison {game.season.label}
            </div>
          </div>
        </div>
        <div>
          <div className="flex justify-between text-sm">
            <span>Vorstandsvertrauen</span>
            <span className="font-semibold num">{c} %</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-line" role="meter" aria-valuenow={c} aria-valuemin={0} aria-valuemax={100} aria-label="Vorstandsvertrauen">
            <div className={`h-full rounded-full ${c >= 50 ? 'bg-win' : c >= 30 ? 'bg-draw' : 'bg-loss'}`} style={{ width: `${c}%` }} />
          </div>
          <p className="mt-1 text-xs text-mut">
            {confidenceLabel(c)} Saisonziel: {game.season.objective.label}.
          </p>
        </div>
        {!game.gameOver && <FanMeter game={game} />}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="ghost" onClick={() => go('trainer')}>
            Trainerprofil · Ruf {rep.value}
          </Button>
          <Button variant="ghost" onClick={() => go('privat')}>
            Privatleben · {formatMoney(netWorth(game))}
          </Button>
          <Button variant="ghost" onClick={() => go('statistik')}>
            Statistik &amp; Erfolge · {unlocked}/{ACHIEVEMENTS.length}
          </Button>
          <Button variant="ghost" onClick={() => go('museum')}>
            Vereinsmuseum
          </Button>
          <Button variant="ghost" onClick={() => go('chronik')}>
            Vereinschronik
          </Button>
          {!game.gameOver && (
            <>
              <Button variant="ghost" onClick={() => go('verein')}>
                Stadion, Fans, Sponsor &amp; Stab
              </Button>
              <Button variant="ghost" onClick={() => go('finanzen')}>
                Finanzen
              </Button>
            </>
          )}
        </div>
        <p className={`rounded-xl px-3 py-2 text-sm ${saveError ? 'bg-loss/15 text-loss' : 'bg-panel2 text-mut'}`} role="status">
          {saveError
            ? saveError
            : !canStore
              ? 'Speichern im Browser ist hier nicht möglich. Sichere dein Spiel über den Export.'
              : slot
                ? `Automatisches Speichern auf Platz ${slot}${savedAt ? ` · zuletzt ${formatSavedAt(savedAt)}` : ''}.`
                : 'Dieses Spiel wird nicht automatisch gespeichert. Speichere es unten auf einem Platz oder exportiere es.'}
        </p>
      </Card>

      {canStore && (
        <Card className="grid gap-3">
          <Title>Spielstände</Title>
          <SaveSlots mode="manage" />
        </Card>
      )}

      <Card className="grid gap-3">
        <Title>Exportieren</Title>
        <p className="text-sm text-mut">Sichere dein Spiel als JSON-Datei, z. B. für ein anderes Gerät.</p>
        <ExportSave />
      </Card>

      <Card className="grid gap-3">
        <Title>Importieren</Title>
        <ImportSave />
      </Card>

      <Card className="grid gap-2">
        {confirmNew ? (
          <>
            <p className="text-sm">
              {slot ? `Dein Spiel bleibt auf Platz ${slot} gespeichert.` : 'Das laufende Spiel ist nicht gespeichert und geht verloren.'} Neues Spiel beginnen?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => newSetup()}>Ja, neue Liga</Button>
              <Button variant="ghost" onClick={() => setConfirmNew(false)}>
                Abbrechen
              </Button>
            </div>
          </>
        ) : (
          <Button variant="ghost" onClick={() => setConfirmNew(true)}>
            Neues Spiel
          </Button>
        )}
        <Button variant="ghost" onClick={() => go('start')}>
          Zum Startbildschirm
        </Button>
        <p className="pt-1 text-center text-xs text-mut">Vereins- und Liganamen sind echt, die Wappen selbst gezeichnet, alle Spieler frei erfunden.</p>
      </Card>
    </div>
  )
}

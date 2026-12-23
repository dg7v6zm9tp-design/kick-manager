import { useState } from 'react'
import { FAVOURITES, previewOf, reviewPreview, type PreviewReview } from '../engine/preview'
import { userLeague } from '../engine/query'
import type { GameState, SeasonPreview, Team } from '../types'
import { Crest } from './Crest'
import { ForecastSection } from './Forecast'
import { Sheet } from './PlayerBits'
import { Button, Card, Title } from './ui'

function TeamChip({ team, own }: { team: Team; own: boolean }) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${own ? 'font-bold' : ''}`}>
      <Crest team={team} size={20} />
      <span className="truncate">{team.shortName}</span>
    </span>
  )
}

/** Platzveränderung gegenüber dem Tipp: ▲ besser, ▼ schlechter (Pfeil und Farbe) */
function Diff({ diff }: { diff: number }) {
  if (diff === 0) return <span className="text-xs text-mut">±0</span>
  return <span className={`text-xs font-semibold num ${diff > 0 ? 'text-win' : 'text-loss'}`}>{diff > 0 ? `▲${diff}` : `▼${-diff}`}</span>
}

/**
 * Saisonvorschau der eigenen Liga mit Favoriten, Abstiegskandidaten, Geheimtipp und
 * dem eigenen Tipp; ab dem ersten Spieltag mit Abgleich. compact: ohne Abgleich und Liste.
 */
export function PreviewCard({ game, compact = false, onMore }: { game: GameState; compact?: boolean; onMore?: () => void }) {
  const [open, setOpen] = useState(false)
  const { preview, late } = previewOf(game)
  const review = reviewPreview(game, preview)
  const team = (id: string) => game.teams.find((t) => t.id === id)!
  const own = game.userTeamId
  const userTip = preview.order.indexOf(own) + 1
  const actual = (id: string) => review?.rows.find((r) => r.teamId === id)
  const league = userLeague(game)
  return (
    <Card className="grid content-start gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Title>Saisonvorschau</Title>
          <p className="text-sm text-mut">
            {late ? 'Nachträglich nach der aktuellen Stärke erstellt.' : `So tippten die Experten vor der Saison ${game.season.label}.`}
          </p>
        </div>
        {onMore && (
          <button className="min-h-11 shrink-0 px-2 text-sm font-semibold text-club" onClick={onMore}>
            Mehr
          </button>
        )}
      </div>
      <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 text-sm">
        <dt className="text-mut">Favoriten</dt>
        <dd className="grid gap-1">
          {preview.order.slice(0, FAVOURITES).map((id, i) => (
            <span key={id} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-4 text-right text-mut num">{i + 1}.</span>
                <TeamChip team={team(id)} own={id === own} />
              </span>
              {!compact && actual(id) && <span className="shrink-0 text-xs text-mut num">jetzt {actual(id)!.actual}.</span>}
            </span>
          ))}
        </dd>
        <dt className="text-mut">Abstiegs­kandidaten</dt>
        <dd className="grid gap-1">
          {preview.order.slice(preview.order.length - preview.danger).map((id) => (
            <span key={id} className="flex items-center justify-between gap-2">
              <TeamChip team={team(id)} own={id === own} />
              {!compact && actual(id) && <span className="shrink-0 text-xs text-mut num">jetzt {actual(id)!.actual}.</span>}
            </span>
          ))}
        </dd>
        {preview.tip && (
          <>
            <dt className="text-mut">Geheimtipp</dt>
            <dd>
              <TeamChip team={team(preview.tip)} own={preview.tip === own} />
              <span className="block text-xs text-mut">
                {!compact && actual(preview.tip) ? (
                  <span className="num">
                    getippt {actual(preview.tip)!.predicted}., jetzt {actual(preview.tip)!.actual}. ·{' '}
                  </span>
                ) : null}
                junger Kader mit viel Luft nach oben
              </span>
            </dd>
          </>
        )}
      </dl>
      <p className="rounded-xl bg-panel2 px-3 py-2 text-sm">
        Dein Verein: getippt auf <b className="num">Platz {userTip}</b>
        {review?.user ? (
          <>
            , {game.seasonEnded ? 'am Ende' : 'jetzt'} <b className="num">Platz {review.user.actual}</b> <Diff diff={review.user.diff} />
          </>
        ) : (
          <> von {league.teamIds.length}. Saisonziel: {game.season.objective.label}.</>
        )}
      </p>
      <ForecastSection game={game} compact={compact} />
      {!compact && review && <ReviewLine review={review} />}
      {!compact && (
        <Button variant="ghost" onClick={() => setOpen(true)}>
          Ganze Prognose
        </Button>
      )}
      {open && <FullPreview game={game} preview={preview} review={review} onClose={() => setOpen(false)} />}
    </Card>
  )
}

function ReviewLine({ review }: { review: PreviewReview }) {
  return (
    <p className="text-sm text-mut">
      {review.verdict} Im Schnitt{' '}
      <b className="text-ink num">{review.avgError.toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} Plätze</b> daneben,{' '}
      {review.exact === 1 ? 'ein Platz' : `${review.exact} Plätze`} genau getroffen.
    </p>
  )
}

function FullPreview({ game, preview, review, onClose }: { game: GameState; preview: SeasonPreview; review: PreviewReview | null; onClose: () => void }) {
  const team = (id: string) => game.teams.find((t) => t.id === id)!
  return (
    <Sheet onClose={onClose} title={<h3 className="font-display text-2xl font-bold leading-tight">Prognose {game.season.label}</h3>}>
      <table className="w-full table-fixed border-collapse text-sm num">
        <colgroup>
          <col className="w-12" />
          <col />
          {review && <col className="w-14" />}
          {review && <col className="w-12" />}
        </colgroup>
        <thead>
          <tr className="text-left text-xs text-mut">
            <th className="py-1 font-medium">Tipp</th>
            <th className="py-1 font-medium">Verein</th>
            {review && <th className="py-1 text-right font-medium">{game.seasonEnded ? 'Ende' : 'Jetzt'}</th>}
            {review && <th className="py-1 text-right font-medium">±</th>}
          </tr>
        </thead>
        <tbody>
          {preview.order.map((id, i) => {
            const row = review?.rows.find((r) => r.teamId === id)
            const zone = i < FAVOURITES ? 'Favorit' : i >= preview.order.length - preview.danger ? 'Abstiegskandidat' : id === preview.tip ? 'Geheimtipp' : ''
            return (
              <tr key={id} className={`border-t border-line ${id === game.userTeamId ? 'bg-club/10' : ''}`}>
                <td className="py-1.5 text-mut">{i + 1}.</td>
                <td className="py-1.5">
                  <TeamChip team={team(id)} own={id === game.userTeamId} />
                  {zone && <span className="block pl-7 text-[11px] text-mut">{zone}</span>}
                </td>
                {review && <td className="py-1.5 text-right">{row ? `${row.actual}.` : '–'}</td>}
                {review && <td className="py-1.5 text-right">{row ? <Diff diff={row.diff} /> : null}</td>}
              </tr>
            )
          })}
        </tbody>
      </table>
    </Sheet>
  )
}

/** Rückblick am Saisonende */
export function PreviewReviewCard({ game }: { game: GameState }) {
  const { preview, late } = previewOf(game)
  const review = reviewPreview(game, preview)
  if (!review || late) return null
  const team = (id: string) => game.teams.find((t) => t.id === id)!
  const champion = review.rows.find((r) => r.actual === 1)!
  return (
    <Card className="grid gap-3">
      <Title>Saisonvorschau im Rückblick</Title>
      <ReviewLine review={review} />
      <ul className="grid gap-1.5 text-sm">
        <li className="flex items-center justify-between gap-2">
          <span className="text-mut">Meister</span>
          <span className="flex min-w-0 items-center gap-2">
            <TeamChip team={team(champion.teamId)} own={champion.teamId === game.userTeamId} />
            <span className="shrink-0 text-xs text-mut num">getippt {champion.predicted}.</span>
          </span>
        </li>
        <li className="flex items-center justify-between gap-2">
          <span className="text-mut">Abstiegskandidaten</span>
          <span className="num">
            {review.dangerHits} von {preview.danger} unten
          </span>
        </li>
        {review.tip && (
          <li className="flex items-center justify-between gap-2">
            <span className="text-mut">Geheimtipp</span>
            <span className="flex min-w-0 items-center gap-2">
              <TeamChip team={team(review.tip.teamId)} own={review.tip.teamId === game.userTeamId} />
              <span className="shrink-0 text-xs num">
                {review.tip.predicted}. → {review.tip.actual}. <Diff diff={review.tip.diff} />
              </span>
            </span>
          </li>
        )}
        {review.user && (
          <li className="flex items-center justify-between gap-2">
            <span className="text-mut">Dein Verein</span>
            <span className="text-xs num">
              {review.user.predicted}. → <b className="text-sm">{review.user.actual}.</b> <Diff diff={review.user.diff} />
            </span>
          </li>
        )}
      </ul>
    </Card>
  )
}

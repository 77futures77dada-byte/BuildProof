import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDate } from '../../lib/format'
import type { ClientViewData } from '../../lib/linkTransport'
import { EmptyState, MonoNums, PhotoViewer, ProgressBar } from '../ui'
import { disclaimerKeyFor } from './disclaimer'
import { clientSummary } from '../../lib/linkTransport'
import { stageLabel } from '../../i18n/stageLabel'

interface ClientProjectViewProps {
  /** Response of GET /api/client-view (client link) or POST /api/client-view (owner preview). */
  data: ClientViewData
  /** Show the object name as a heading (off when the page header already shows it). */
  showTitle?: boolean
  /** A photo link stopped working (signed URLs live 5 min): ask the page for fresh ones (R1-22). */
  onPhotoExpired?: () => void
}

/**
 * What the client sees (docs/contracts/client-links.md): only what the API
 * returned — visible stages with a confirmed %, date and photos with consent.
 * Reused by the owner preview. DOM hook: `[data-client-view]`.
 */
export function ClientProjectView({ data, showTitle = false, onPhotoExpired }: ClientProjectViewProps) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState<{ stage: number; photo: number } | null>(null)
  const disclaimerKey = disclaimerKeyFor(data.disclaimer, (k) => i18n.exists(k))
  const stage = open ? data.stages[open.stage] : null
  const photo = stage && open ? stage.photos[open.photo] : null
  // the server sends a weighted figure (bigger stages count more, decision 4); the old fallback is a plain average
  const weighted = data.overall_confirmed_percent !== undefined && data.overall_confirmed_percent !== null
  const summary = data.overall_confirmed_percent !== undefined
    ? data.overall_confirmed_percent === null ? null : { percent: data.overall_confirmed_percent, lastConfirmedAt: data.last_confirmed_at ?? null }
    : clientSummary(data.stages)

  return (
    <div data-client-view className="flex flex-col gap-4 text-fg">
      {showTitle ? <h2 className="m-0 text-h2 font-medium [overflow-wrap:anywhere]">{data.project_name}</h2> : null}
      {summary ? (
        // Only the stages the contractor opened come from the API: say so in the same line as the
        // figure, never a big «NN%» that reads as the whole object (critic B r1).
        <section data-client-summary className="flex flex-col gap-1">
          <p className="m-0 text-field font-medium">
            <MonoNums text={t('clientView.summary.openStages', { count: data.stages.length, percent: summary.percent })} />
          </p>
          {weighted && data.stages.length > 1 ? <p data-client-summary-weighted className="m-0 text-body">{t('clientView.summary.weighted')}</p> : null}
          {summary.lastConfirmedAt ? (
            <p className="m-0 text-body">{t('clientView.summary.last', { date: formatDate(summary.lastConfirmedAt) })}</p>
          ) : null}
        </section>
      ) : null}
      <p data-client-disclaimer className="m-0 rounded-card border border-line bg-surface p-3 text-body font-medium">{t(disclaimerKey)}</p>

      {data.stages.length === 0 ? (
        <EmptyState tool="level" text={t('clientView.empty')} who={t('clientView.emptyWho')} />
      ) : (
        <ul className="m-0 flex list-none flex-col p-0" data-client-stages>
          {data.stages.map((s, si) => {
            const pct = Math.round(s.confirmed_percent)
            const name = stageLabel(s.name)
            const shown = s.photos.filter((p) => p.url)
            const missing = s.photos.length - shown.length
            // photos of a stage come from its latest confirmed report: one shooting date (R1-41)
            const takenAt = shown.find((p) => p.taken_at)?.taken_at ?? null
            return (
              <li key={s.stage_id} className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 text-field font-medium [overflow-wrap:anywhere]">{name}</span>
                  <span className="num shrink-0 text-field">{pct}%</span>
                </div>
                <ProgressBar value={pct} label={t('clientView.confirmed', { percent: pct })} />
                {/* the figure is shown once (right); this line says what it is and when (critic r1 3.1) */}
                <p className="m-0 text-body">
                  {s.updated_at ? t('clientView.confirmedOn', { date: formatDate(s.updated_at) }) : t('clientView.confirmedPlain')}
                </p>
                {shown.length ? (
                  <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                    {s.photos.map((p, pi) => (p.url ? (
                      <li key={p.url ?? pi}>
                        <button
                          type="button"
                          onClick={() => setOpen({ stage: si, photo: pi })}
                          className="block rounded-control focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
                        >
                          <img src={p.url} alt={t('clientView.photoAlt', { stage: name })} loading="lazy" onError={onPhotoExpired} className="size-[72px] rounded-control border border-line bg-surface object-cover" />
                        </button>
                      </li>
                    ) : null))}
                  </ul>
                ) : null}
                {shown.length && takenAt ? <p data-client-photo-date className="m-0 text-body">{t('clientView.photosTaken', { date: formatDate(takenAt) })}</p> : null}
                {missing > 0 ? <p className="m-0 text-body">{t('clientView.photoUnavailable')}</p> : null}
              </li>
            )
          })}
        </ul>
      )}

      {stage && open ? (
        <PhotoViewer
          open
          onClose={() => setOpen(null)}
          title={stageLabel(stage.name)}
          src={photo?.url ?? null}
          alt={t('clientView.photoAlt', { stage: stageLabel(stage.name) })}
          caption={photo?.taken_at ? `${open.photo + 1} / ${stage.photos.length} · ${t('clientView.photosTaken', { date: formatDate(photo.taken_at) })}` : `${open.photo + 1} / ${stage.photos.length}`}
          failedLabel={t('clientView.photoFailed')}
          {...(stage.photos.length > 1 ? {
            onPrev: () => setOpen({ ...open, photo: (open.photo - 1 + stage.photos.length) % stage.photos.length }),
            onNext: () => setOpen({ ...open, photo: (open.photo + 1) % stage.photos.length }),
            prevLabel: t('workerLink.prevPhoto'),
            nextLabel: t('workerLink.nextPhoto'),
          } : {})}
        />
      ) : null}
    </div>
  )
}

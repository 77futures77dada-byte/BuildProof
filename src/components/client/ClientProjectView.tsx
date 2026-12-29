import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDate } from '../../lib/format'
import type { ClientViewData, ClientViewStage } from '../../lib/linkTransport'
import { EmptyState, PhotoViewer, ProgressBar, StatusIcon } from '../ui'
import { disclaimerKeyFor } from './disclaimer'
import { clientSummary } from '../../lib/linkTransport'
import { stageLabel } from '../../i18n/stageLabel'

/** Small photos under the large one; the rest open in the viewer behind «+N». */
const THUMBS = 3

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
  const stagesId = useId()
  const [open, setOpen] = useState<{ stage: number; photo: number } | null>(null)
  const disclaimerKey = disclaimerKeyFor(data.disclaimer, (k) => i18n.exists(k))
  const stage = open ? data.stages[open.stage] : null
  const photo = stage && open ? stage.photos[open.photo] : null
  // the server sends a weighted figure (bigger stages count more, decision 4); the old fallback is a plain average
  const weighted = data.overall_confirmed_percent !== undefined && data.overall_confirmed_percent !== null
  const summary = data.overall_confirmed_percent !== undefined
    ? data.overall_confirmed_percent === null ? null : { percent: data.overall_confirmed_percent, lastConfirmedAt: data.last_confirmed_at ?? null }
    : clientSummary(data.stages)

  const inWork = data.stages.filter((s) => s.confirmed_percent > 0 && Math.round(s.confirmed_percent) < 100)
  const allDone = data.stages.length > 0 && data.stages.every((s) => Math.round(s.confirmed_percent) >= 100)
  const anyPhoto = data.stages.some((s) => s.photos.length > 0)

  return (
    <div data-client-view className="@container flex flex-col gap-8 text-fg">
      {showTitle ? <h2 className="m-0 text-h2 font-medium [overflow-wrap:anywhere]">{data.project_name}</h2> : null}
      {summary ? (
        // The figure never stands alone: right under it, what it counts. The API sends only the stages the
        // contractor opened, so it must not read as «the whole object» (critic B r1).
        <section data-client-summary className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 @2xl:p-6">
          <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
            <p className="num m-0 text-percent">{summary.percent}%</p>
            <p className="m-0 min-w-0 text-field">
              <span className="block text-h3 font-medium">{t('clientView.summary.done')}</span>
              {t('clientView.summary.scope', { count: data.stages.length })}
            </p>
          </div>
          <ProgressBar value={summary.percent} label={t('clientView.confirmed', { percent: summary.percent })} />
          {summary.lastConfirmedAt ? <p className="m-0 text-body">{t('clientView.summary.last', { date: formatDate(summary.lastConfirmedAt) })}</p> : null}
          <p className="m-0 text-body text-muted-strong">
            <span data-client-disclaimer>{t(disclaimerKey)}.</span>
            {weighted && data.stages.length > 1 ? <span data-client-summary-weighted> {t('clientView.summary.weighted')}</span> : null}
          </p>
        </section>
      ) : null}

      {data.stages.length === 0 ? (
        <EmptyState tool="level" text={t('clientView.empty')} who={t('clientView.emptyWho')} />
      ) : (
        <>
          <section data-client-next className="flex flex-col gap-2">
            <h2 className="m-0 text-h2 font-medium">{t('clientView.next.title')}</h2>
            {allDone ? <p className="m-0 text-field">{t('clientView.next.allDone')}</p>
              : inWork.length ? <p className="m-0 text-field [overflow-wrap:anywhere]">{t('clientView.next.inWork', { stages: inWork.map((s) => stageLabel(s.name)).join(', ') })}</p>
              : null}
            <p className="m-0 text-body">{t('clientView.next.update')}</p>
          </section>
          <section aria-labelledby={stagesId} className="flex flex-col gap-2">
            <h2 id={stagesId} className="m-0 text-h2 font-medium">{t('clientView.stagesTitle')}</h2>
            {anyPhoto ? null : <p data-client-no-photos className="m-0 text-body">{t('clientView.noPhotos')}</p>}
            <ul className="m-0 flex list-none flex-col p-0" data-client-stages>
              {data.stages.map((s, si) => <StageItem key={s.stage_id} stage={s} onOpen={(photo) => setOpen({ stage: si, photo })} onPhotoExpired={onPhotoExpired} />)}
            </ul>
          </section>
        </>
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

/** One confirmed stage: words and bar, then its photos, the first one large. No photos: the row just ends, no empty frame. */
function StageItem({ stage: s, onOpen, onPhotoExpired }: { stage: ClientViewStage; onOpen: (photo: number) => void; onPhotoExpired?: () => void }) {
  const { t } = useTranslation()
  const pct = Math.round(s.confirmed_percent)
  const name = stageLabel(s.name)
  const shown = s.photos.map((p, index) => ({ ...p, index })).filter((p) => p.url)
  const missing = s.photos.length - shown.length
  // photos of a stage come from its latest confirmed report: one shooting date (R1-41)
  const takenAt = shown.find((p) => p.taken_at)?.taken_at ?? null
  const [large, ...small] = shown
  const more = small.length - THUMBS
  const photo = (p: (typeof shown)[number], size: string, over = 0) => (
    <button
      key={p.index}
      type="button"
      onClick={() => onOpen(p.index)}
      className={`relative block w-full overflow-hidden rounded-control border border-line bg-surface p-0 transition-opacity duration-100 active:opacity-80 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none ${size}`}
    >
      <img src={p.url ?? undefined} alt={t('clientView.photoAlt', { stage: name })} loading="lazy" onError={onPhotoExpired} className="block size-full object-cover" />
      {over > 0 ? <span className="absolute inset-0 flex items-center justify-center bg-scrim text-h2 text-on-scrim">+{over}</span> : null}
    </button>
  )
  return (
    <li className={`grid gap-4 border-b border-line py-5 last:border-b-0 ${large ? '@2xl:grid-cols-2 @2xl:gap-8' : ''}`}>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="m-0 min-w-0 text-h3 font-medium [overflow-wrap:anywhere]">{name}</h3>
          <span className="num shrink-0 text-h2">{pct}%</span>
        </div>
        <ProgressBar value={pct} label={t('clientView.confirmed', { percent: pct })} />
        <p className="m-0 flex items-start gap-2 text-body">
          <StatusIcon kind="verified" className="mt-1" />
          {s.updated_at ? t('clientView.confirmedOn', { date: formatDate(s.updated_at) }) : t('clientView.confirmedPlain')}
        </p>
        {shown.length && takenAt ? <p data-client-photo-date className="m-0 text-body">{t('clientView.photosTaken', { date: formatDate(takenAt) })}</p> : null}
        {missing > 0 ? <p className="m-0 text-body">{t('clientView.photoUnavailable')}</p> : null}
      </div>
      {large ? (
        <div className="flex min-w-0 flex-col gap-2">
          {photo(large, 'aspect-[4/3]')}
          {small.length ? <div className="grid grid-cols-3 gap-2">{small.slice(0, THUMBS).map((p, i) => photo(p, 'aspect-square', i === THUMBS - 1 ? more : 0))}</div> : null}
        </div>
      ) : null}
    </li>
  )
}

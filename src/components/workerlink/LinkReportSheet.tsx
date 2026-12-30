import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { effectiveSeenPercent, newDraftId } from '../../lib/drafts'
import type { Draft, SendOutcome } from '../../lib/drafts'
import { DECREASE_REASONS, linkDraftErrorKey } from '../../lib/linkTransport'
import { useUploadProgress } from './useUploadProgress'
import type { DecreaseReason, WorkerLinkStage } from '../../lib/linkTransport'
import { Button, NetBar, PercentStepper, ProgressBar, Sheet, StatusIcon, cx, useOnline } from '../ui'
import { StagePicker } from '../report/StagePicker'
import { readTakenAt } from './exif'
import { MAX_PHOTOS, PhotosTooLargeError, canDecode, preparePhotos } from './photos'
import { CameraIcon, CloseIcon, PhotoIcon } from '../icons'
import { ImageFileError } from '../../lib/image'
import { stageLabel } from '../../i18n/stageLabel'
import { removeLinkDraft, saveLinkDraft } from './useLinkDrafts'
import { useObjectUrls } from './useObjectUrls'

/** Contract reason code → existing app label key (report.reason.*). */
const REASON_LABEL: Record<DecreaseReason, string> = {
  rework: 'report.reason.rework',
  count_error: 'report.reason.mistake',
  demolition: 'report.reason.demolition',
}

interface LinkReportSheetProps {
  open: boolean
  stages: WorkerLinkStage[]
  projectId: string
  owner: string
  /** All own drafts (for «было» = own latest unsent claim). */
  drafts: Draft[]
  initialStageId: string | null
  /** A report left half-done (photos chosen, page reloaded or unloaded): open it again as it was (QA 2027-01 R1-12). */
  resume?: Draft | null
  /** Photo taken with the camera button of a stage row, before the form opened. */
  initialFiles?: File[] | null
  /** The camera of the stage row came back without a photo: say so at once. */
  initialCameraNote?: boolean
  sendNow: (d: Draft) => Promise<SendOutcome>
  onClose: () => void
  onDone: (o: SendOutcome, d: Draft) => void
  /** The form was closed while the report was still going out: only its result, nothing to close. */
  onLater: (o: SendOutcome, d: Draft) => void
}

async function earliestTakenAt(files: File[]): Promise<string | null> {
  const all = (await Promise.all(files.map(readTakenAt))).filter((x): x is string => !!x)
  return all.sort()[0] ?? null
}

/**
 * Worker-link report: 1–5 photos (camera or gallery), stage, %, decrease reason.
 * The draft is saved on the phone before the first send attempt.
 * DOM hook: `[data-sheet="link-report"]`.
 */
export function LinkReportSheet({ open, stages, projectId, owner, drafts, initialStageId, resume = null, initialFiles = null, initialCameraNote = false, sendNow, onClose, onDone, onLater }: LinkReportSheetProps) {
  const { t } = useTranslation()
  const online = useOnline()
  const [files, setFiles] = useState<File[]>([])
  const [stageId, setStageId] = useState<string | null>(initialStageId)
  const [value, setValue] = useState(0)
  const [reason, setReason] = useState<DecreaseReason | null>(null)
  const [view, setView] = useState<'main' | 'picker'>('main')
  const [phase, setPhase] = useState<'idle' | 'preparing' | 'sending'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null)
  const [draftId, setDraftId] = useState(newDraftId)
  /** Draft being prepared or sent by this form. Another report may start while an earlier one still goes out. */
  const busy = useRef<string | null>(null)
  /** Draft on screen now; null while the form is closed. */
  const shown = useRef<string | null>(null)
  useEffect(() => { shown.current = open ? draftId : null }, [open, draftId])
  const camera = useRef<HTMLInputElement>(null)
  // The camera picker came back without a photo (permission denied, camera busy, or the worker cancelled):
  // say so and point to the gallery instead of silence (QA 2027-01 R1-40). File inputs fire `cancel`
  // (Chrome 113+, Safari 16.4+); React has no prop for it on <input>, so it is attached by hand.
  const [cameraNote, setCameraNote] = useState(false)
  const cameraRef = useCallback((el: HTMLInputElement | null) => {
    camera.current = el
    if (!el) return
    const onCancel = () => setCameraNote(true)
    el.addEventListener('cancel', onCancel)
    return () => el.removeEventListener('cancel', onCancel)
  }, [])
  const gallery = useRef<HTMLInputElement>(null)

  const stage = stages.find((s) => s.id === stageId) ?? null
  const others = useMemo(() => drafts.filter((d) => d.draftId !== draftId), [drafts, draftId])
  const base = stage ? effectiveSeenPercent(others, owner, stage.id, stage.progress_percent) : 0

  // Fresh form on every open; a half-done report opens as it was left.
  const [openedFor, setOpenedFor] = useState<string | null>(null)
  const openKey = open ? `${initialStageId ?? ''}:${resume?.draftId ?? ''}` : null
  if (openKey !== openedFor) {
    setOpenedFor(openKey)
    setCameraNote(initialCameraNote)
    if (open && resume) {
      const st = stages.find((s) => s.id === resume.stageId) ?? null
      setFiles((resume.photos ?? []).map((b, i) => (b instanceof File ? b : new File([b], `photo-${i + 1}.jpg`, { type: b.type || 'image/jpeg' }))))
      setStageId(st?.id ?? null)
      setValue(st ? resume.newPercent : 0)
      setReason(resume.reason && (DECREASE_REASONS as readonly string[]).includes(resume.reason) ? (resume.reason as DecreaseReason) : null)
      setView(st ? 'main' : 'picker')
      setPhase('idle')
      setError(null)
      setDraftId(resume.draftId)
    } else if (open) {
      const st = stages.find((s) => s.id === initialStageId) ?? (stages.length === 1 ? stages[0] : null)
      setFiles([])
      setStageId(st?.id ?? null)
      setValue(st ? effectiveSeenPercent(drafts, owner, st.id, st.progress_percent) : 0)
      setReason(null)
      setView(st ? 'main' : 'picker')
      setPhase('idle')
      setError(null)
      setDraftId(newDraftId())
    }
  }

  const urls = useObjectUrls(files)
  const uploaded = useUploadProgress(phase === 'sending' ? draftId : null)

  // Chosen photos are kept on the phone at once as a half-done report (state «editing»: never sent,
  // not in the queue): a cheap Android that unloads the tab while the camera is open, or a reload,
  // no longer loses them. «Saada» turns the same draft into a queued one (QA 2027-01 R1-12).
  const kept = useRef(false)
  // once «Saada» queued this draft it is the queue's: never turned back into «editing»
  const queued = useRef<string | null>(null)
  useEffect(() => {
    if (!open || phase !== 'idle' || !stage || files.length === 0 || queued.current === draftId) return
    const now = Date.now()
    kept.current = true
    void saveLinkDraft({
      draftId, userId: owner, projectId, stageId: stage.id, stageName: stage.name,
      seenPercent: base, newPercent: value, reason: value < base ? reason : null,
      photo: null, photos: files, photosRaw: true, takenAt: null, deviceTime: new Date(now).toISOString(),
      storagePath: '', state: 'editing', createdAt: now, attempts: 0, lastAttemptAt: null, lastError: null, stalePercent: null,
    })
  }, [open, phase, stage, files, draftId, owner, projectId, base, value, reason])
  // Closed on purpose (Sulge, back) without sending: the half-done report goes away with the form.
  const close = () => {
    if (kept.current) void removeLinkDraft(draftId)
    kept.current = false
    onClose()
  }

  const addFiles = async (list: FileList | File[] | null) => {
    if (!list?.length) return
    setCameraNote(false)
    const picked = [...list]
    const typed = picked.filter((f) => f.type.startsWith('image/') || f.type === '')
    // the phone must be able to open it as a picture (R1-40)
    const ok = await Promise.all(typed.map((f) => canDecode(f)))
    const images = typed.filter((_, i) => ok[i])
    const refused = picked.length - images.length
    setFiles((prev) => {
      const next = [...prev, ...images].slice(0, MAX_PHOTOS)
      setError(refused > 0 ? t('workerLink.notImage') : prev.length + images.length > MAX_PHOTOS ? t('workerLink.maxPhotos', { max: MAX_PHOTOS }) : null)
      return next
    })
  }

  // The photo from the stage row's camera button lands in the fresh form.
  const taken = useRef<File[] | null>(null)
  useEffect(() => {
    if (!open || !initialFiles?.length || taken.current === initialFiles) return
    taken.current = initialFiles
    // oxlint-disable-next-line react/set-state-in-effect -- decoding a file is async, the form is already open
    void addFiles(initialFiles)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once per photo handed over
  }, [open, initialFiles])

  if (!open) return null
  const sending = phase !== 'idle'
  const decrease = value < base
  const needsReason = decrease && !reason
  const canSend = !!stage && files.length > 0 && !needsReason

  const send = async () => {
    if (!stage || !canSend || busy.current === draftId) return
    busy.current = draftId
    setError(null)
    setPhase('preparing')
    setProgress(null)
    try {
      let photos: Blob[]
      let photosRaw = false
      try {
        // Compression needs no network (static module). If the phone cannot compress, the originals
        // are kept in the draft and compressed again before sending (persona audit 5.1).
        ;({ blobs: photos, raw: photosRaw } = await preparePhotos(files, undefined, (n, total) => setProgress({ n, total })))
      } catch (err) {
        // Only a real file problem asks for a retake; «too large» asks to remove one.
        setError(t(err instanceof PhotosTooLargeError ? 'workerLink.tooLarge' : err instanceof ImageFileError ? 'workerLink.compressFailed' : 'linkPage.error.generic'))
        return
      }
      const now = Date.now()
      const d: Draft = {
        draftId, userId: owner, projectId, stageId: stage.id, stageName: stage.name,
        seenPercent: base, newPercent: value, reason: decrease ? reason : null,
        photo: null, photos, photosRaw, takenAt: await earliestTakenAt(files), deviceTime: new Date(now).toISOString(),
        storagePath: '', state: 'queued', createdAt: now, attempts: 0, lastAttemptAt: null, lastError: null, stalePercent: null,
        stagePercent: stage.progress_percent,
      }
      await saveLinkDraft(d)
      queued.current = draftId
      kept.current = false
      setPhase('sending')
      const o = await sendNow(d)
      // The draft is saved; these wait on the phone (list above) instead of keeping the sheet open.
      const waits = ['network', 'timeout', 'server', 'rate_limit', 'storage_full', 'auth', 'project_paused', 'project_completed', 'read_only', 'in_progress', 'photo_missing']
      if (o.result === 'failed' && !waits.includes(o.error) && shown.current === d.draftId) {
        // The server made no report for these errors, so the same draft id (= client_request_id)
        // is reused when the worker fixes it here; closing leaves it in the list with its error.
        const key = linkDraftErrorKey(o.error)
        setError(key ? t(key) : null)
        return
      }
      if (shown.current === d.draftId) onDone(o, d)
      else onLater(o, d)
    } finally {
      if (busy.current === draftId) busy.current = null
      // a newer report may be on screen by now: its state is not ours
      if (shown.current === draftId) setPhase('idle')
    }
  }

  const reasonBlock = (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-field font-medium text-fg">{t('report.reasonTitle')}</p>
      <div role="radiogroup" aria-label={t('report.reasonTitle')} className="flex flex-wrap gap-2">
        {DECREASE_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={reason === r}
            disabled={sending}
            onClick={() => setReason(r)}
            className={cx(
              'inline-flex min-h-14 items-center rounded-chip border px-4 text-field font-medium',
              'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
              reason === r ? 'border-fg bg-fg text-page' : 'border-line bg-page text-fg hover:border-line-strong hover:bg-surface-2',
            )}
          >
            {t(REASON_LABEL[r])}
          </button>
        ))}
      </div>
    </div>
  )

  const mainLabel = phase === 'preparing' ? (progress ? t('workerLink.preparingN', progress) : t('workerLink.preparing'))
    : phase === 'sending' ? (uploaded === null ? t('workerLink.state.sending') : t('workerLink.sendingPercent', { percent: uploaded }))
    : !stage ? t('workerLink.pickStage')
    : files.length === 0 ? t('workerLink.photoNeeded')
    : needsReason ? t('report.pickReason')
    : t('report.send')

  // The error sits in the sticky footer right above «Saada», so it is never hidden under it (QA 2027-01 R1-13).
  const footer = view === 'main' ? (
    <div className="flex flex-col gap-2">
      {error ? (
        <p role="alert" data-sheet-error className="m-0 flex items-start gap-2 text-field font-medium text-fg">
          <StatusIcon kind="error" className="mt-0.5" />{error}
        </p>
      ) : null}
      {!online && !sending ? (
        <NetBar hint={t('workerLink.offlineSaved')} />
      ) : null}
      {phase === 'sending' ? (
        // the draft is on the phone already: nobody has to stand and watch a weak network
        <div data-sending className="flex flex-col gap-2">
          <ProgressBar value={uploaded ?? 0} label={t('workerLink.state.sending')} />
          <p role="status" className="m-0 text-body font-medium text-fg">{t('workerLink.sendingSaved')}</p>
        </div>
      ) : null}
      <Button variant="primary" block loading={sending} disabled={!canSend} onClick={() => void send()}>{mainLabel}</Button>
    </div>
  ) : null

  const pickerStages = stages.map((s, i) => ({ id: s.id, name: stageLabel(s.name), sortOrder: i, progressPercent: s.progress_percent }))

  return (
    <Sheet
      open
      name="link-report"
      className="bp-ink bp-job bp-worker"
      history
      onClose={() => { if (view === 'picker' && stage) setView('main'); else if (phase !== 'preparing') close() }}
      title={view === 'picker' ? t('stagePicker.title') : t('report.title')}
      busy={phase === 'preparing' ? 'busy-locked' : phase === 'sending' ? 'busy-closable' : undefined}
      footer={footer}
    >
      {view === 'picker' ? (
        <StagePicker
          stages={pickerStages}
          currentId={stageId}
          onPick={(s) => {
            setStageId(s.id)
            setValue(effectiveSeenPercent(others, owner, s.id, s.progressPercent))
            setReason(null)
            setView('main')
          }}
        />
      ) : (
        <div className="flex flex-col gap-4" data-link-report-body>
          <div className="flex items-center justify-between gap-3">
            <p className="m-0 min-w-0 text-h3 font-medium text-fg [overflow-wrap:anywhere]">
              {stage ? stageLabel(stage.name) : t('workerLink.pickStage')}
            </p>
            <Button variant="secondary" touch disabled={sending} onClick={() => setView('picker')} className="shrink-0">{t('report.changeStage')}</Button>
          </div>

          <div className="flex flex-col gap-2">
            {files.length ? (
              // one row that slides sideways: a second photo never pushes the percent off the screen
              <ul className="m-0 flex list-none gap-2 overflow-x-auto p-0" data-link-photos aria-label={t('workerLink.photosCount', { count: files.length, max: MAX_PHOTOS })}>
                {urls.map((u, i) => (
                  <li key={`${i}-${u}`} className="relative size-28 shrink-0">
                    <img src={u} alt={t('workerLink.photoAlt', { stage: stage ? stageLabel(stage.name) : '' })} className="size-28 rounded-control border border-line object-cover" />
                    {/* 56 px to hit, 36 px to see; it stays inside its own photo */}
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => setFiles(files.filter((_, j) => j !== i))}
                      aria-label={t('workerLink.removePhoto', { n: i + 1 })}
                      className="absolute top-0 right-0 inline-flex size-14 items-start justify-end p-1.5 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-focus disabled:opacity-60"
                    >
                      <span className="inline-flex size-9 items-center justify-center rounded-control border border-fg bg-page text-fg"><CloseIcon size={22} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className={files.length ? 'grid grid-cols-2 gap-2' : 'flex flex-col gap-2'}>
              <Button variant={files.length || cameraNote ? 'secondary' : 'primary'} touch className={files.length ? 'px-2' : 'min-h-18'} disabled={sending || files.length >= MAX_PHOTOS} onClick={() => { setCameraNote(false); camera.current?.click() }}>
                <CameraIcon size={files.length ? 24 : 30} />{t('workerLink.takePhoto')}
              </Button>
              <Button variant={cameraNote && !files.length ? 'primary' : 'secondary'} touch className="px-2" disabled={sending || files.length >= MAX_PHOTOS} onClick={() => gallery.current?.click()}>
                <PhotoIcon />{t('workerLink.fromGallery')}
              </Button>
            </div>
            {cameraNote ? <p data-camera-cancelled role="status" className="m-0 text-body text-fg">{t('workerLink.cameraCancelled')}</p> : null}
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = '' }} />
            <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp,image/*" multiple hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = '' }} />
          </div>

          {stage ? (
            <>
              {/* Fixed height: «Muutuseta» appears beside the figure, so the +10 under the thumb never moves between two taps */}
              <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-3">
                <p aria-hidden="true" data-percent className="num m-0 text-percent text-fg">{value}%</p>
                {value !== base ? (
                  <Button variant="ghost" touch disabled={sending} onClick={() => { setValue(base); setReason(null) }} className="px-3">{t('report.noChange')}</Button>
                ) : null}
              </div>
              <p className="m-0 text-field font-medium text-fg" aria-live="polite">{t('report.wasWill', { from: base, to: value })}</p>
              <PercentStepper
                row
                touch
                base={base}
                value={value}
                onChange={(v) => { setValue(v); if (v >= base) setReason(null) }}
                disabled={sending}
                decreaseSlot={reasonBlock}
                labels={{
                  plus10: t('report.plus10'), plus25: t('report.plus25'), done100: t('report.done100'),
                  minus10: t('report.minus10'), backToGrowth: t('report.backToGrowth'),
                }}
              />
            </>
          ) : null}
        </div>
      )}
    </Sheet>
  )
}

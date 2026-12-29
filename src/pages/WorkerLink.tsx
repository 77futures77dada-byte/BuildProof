import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Draft, SendOutcome } from '../lib/drafts'
import { deadLinkReason, forgetLinkToken, isDeadLinkCode, rememberLinkExpiry, rememberLinkProject, storedLinks, switchLink, takeLinkSession } from '../lib/linkSession'
import type { LinkSession } from '../lib/linkSession'
import { stageLabel } from '../i18n/stageLabel'
import { PAUSED_RETRY_MS } from '../lib/drafts'
import { formatDate, formatDateTimeSmart } from '../lib/format'
import { fetchWorkerReports, fetchWorkerStages, LinkApiError, linkLoadErrorKey } from '../lib/linkTransport'
import type { WorkerLinkReport, WorkerLinkStages } from '../lib/linkTransport'
import { applyRoleTheme } from '../lib/theme'
import { Button, NetBar, SkeletonRows, StatusIcon, EmptyState, cx } from '../components/ui'
import { LinkDraftList, OtherObjectDrafts } from '../components/workerlink/LinkDraftList'
import { LinkPageShell, LinkProblem } from '../components/workerlink/LinkPageShell'
import { LinkRecentReports } from '../components/workerlink/LinkRecentReports'
import { LinkStageRow } from '../components/workerlink/LinkStageRow'
import { LinkReportSheet } from '../components/workerlink/LinkReportSheet'
import { removeLinkDraft, useLinkDrafts } from '../components/workerlink/useLinkDrafts'
import { useLinkPageMeta } from '../components/workerlink/useLinkPageMeta'

type Load = { state: 'loading' } | { state: 'ready'; data: WorkerLinkStages } | { state: 'error'; code: string }

const codeOf = (err: unknown) => (err instanceof LinkApiError ? err.code : 'network')

/**
 * Worker page by link (`/w#t=<token>`, docs/contracts/worker-links.md): no
 * account, no Supabase session. Name, stages with %, report with photos,
 * reports still on the phone, own recent reports.
 */
export default function WorkerLinkPage() {
  const [session, setSession] = useState<LinkSession | null>(() => takeLinkSession('worker'))
  useEffect(() => { applyRoleTheme('worker') }, [])
  // Another link pasted into this tab changes only the fragment (no page load): pick it up.
  useEffect(() => {
    const onHash = () => { if (/(^#|&)t=/.test(window.location.hash)) { const next = takeLinkSession('worker'); if (next) setSession(next) } }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useLinkPageMeta()
  if (!session) {
    return <WorkerShell><LinkProblem kind="missing" /></WorkerShell>
  }
  // key: another link on this phone = a fresh page (its own token, object, drafts)
  return <WorkerLinkBody key={session.localId} token={session.token} owner={session.localId} onSwitch={setSession} />
}

/** Days before the end when the page warns (persona audit 8.2). */
const EXPIRY_WARN_MS = 2 * 24 * 3600e3

/** «Ссылка действует до …», and a warning in the last 2 days. DOM hook: `[data-link-expiry]`. */
function LinkExpiry({ at }: { at: string }) {
  const { t } = useTranslation()
  const [now] = useState(() => Date.now())
  const end = Date.parse(at)
  // past or unreadable: the link check itself says it no longer works
  if (!Number.isFinite(end) || end <= now) return null
  const soon = end - now <= EXPIRY_WARN_MS
  return soon ? (
    <p data-link-expiry="soon" role="status" className="m-0 flex items-start gap-2 rounded-card border border-warn-border bg-warn-bg p-4 text-field font-medium text-fg">
      <StatusIcon kind="unknown" className="mt-0.5" />{t('workerLink.expirySoon', { date: formatDateTimeSmart(at) })}
    </p>
  ) : (
    <p data-link-expiry="" className="m-0 text-body text-fg">{t('workerLink.expiresOn', { date: formatDate(at) })}</p>
  )
}

function WorkerShell({ title, subtitle, reserveSubtitle, bottom, children }: { bottom?: ReactNode; title?: string; subtitle?: string; reserveSubtitle?: boolean; children: React.ReactNode }) {
  const { t } = useTranslation()
  return <LinkPageShell title={title ?? t('workerLink.title')} subtitle={subtitle} reserveSubtitle={reserveSubtitle} bottom={bottom} reserveTitle>{children}</LinkPageShell>
}

/** Other live links remembered on this phone (a worker on several objects or for several firms). */
function OtherObjects({ owner, onSwitch }: { owner: string; onSwitch: (s: LinkSession) => void }) {
  const { t } = useTranslation()
  const others = storedLinks('worker').filter((l) => l.token && l.localId !== owner)
  if (!others.length) return null
  return (
    <section data-link-others aria-labelledby="link-others-title" className="flex flex-col gap-3 border-t border-line pt-4">
      <h2 id="link-others-title" className="m-0 text-h3 font-medium text-fg">{t('workerLink.otherObjects')}</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {others.map((l) => (
          <li key={l.localId}>
            <Button
              variant="secondary"
              touch
              block
              className="justify-start text-left [overflow-wrap:anywhere]"
              onClick={() => { const next = switchLink('worker', l.localId); if (next) onSwitch(next) }}
            >
              {l.projectName ?? t('workerLink.objectUnnamed')}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function WorkerLinkBody({ token, owner, onSwitch }: { token: string; owner: string; onSwitch: (s: LinkSession) => void }) {
  const { t } = useTranslation()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [reports, setReports] = useState<WorkerLinkReport[] | null>(null)
  const [reportsError, setReportsError] = useState<string | null>(null)
  const [sheet, setSheet] = useState<{ stageId: string | null; resume?: Draft; files?: File[]; cameraNote?: boolean } | null>(null)
  const [notice, setNotice] = useState<SendOutcome | null>(null)
  /** Stage and % of the report the notice is about: by the time it is sent its draft is gone from the queue. */
  const [noticeFor, setNoticeFor] = useState<{ stage: string; percent: number } | null>(null)
  const report = useCallback((o: SendOutcome, d: Draft) => {
    setNotice(o)
    setNoticeFor({ stage: d.stageName, percent: d.newPercent })
    // felt through a glove, where the phone allows it
    if (o.result !== 'failed' && o.result !== 'stale' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.(40)
  }, [])
  // Camera button of a stage row: the phone camera opens inside the same tap, the form opens with the photo in it.
  const camera = useRef<HTMLInputElement | null>(null)
  const cameraStage = useRef<string | null>(null)
  const cameraRef = useCallback((el: HTMLInputElement | null) => {
    camera.current = el
    if (!el) return
    // React has no `cancel` prop on <input> (same as in LinkReportSheet)
    const onCancel = () => setSheet({ stageId: cameraStage.current, cameraNote: true })
    el.addEventListener('cancel', onCancel)
    return () => el.removeEventListener('cancel', onCancel)
  }, [])
  const [confirmForeign, setConfirmForeign] = useState<string | null>(null)
  // The object is known from the stages, or (link dead / offline) from what this phone remembered.
  const [stored] = useState(() => storedLinks('worker').find((l) => l.localId === owner) ?? null)
  // What this phone knows about the link (object, end date) — tells «expired» / «revoked» / «not found» apart.
  const [known, setKnown] = useState(() => ({ projectId: stored?.projectId ?? null, expiresAt: stored?.expiresAt ?? null }))
  const projectId = load.state === 'ready' ? load.data.project_id : stored?.projectId ?? null
  // Object state from the server (migration 014): paused / completed → no upload, drafts wait on the phone.
  const status = load.state === 'ready' ? load.data.project_status : null
  // The link check says the link no longer works: nothing is sent with it.
  const loadDead = load.state === 'error' && isDeadLinkCode(load.code)
  // Trial over (owner decision 2): known from the link check (Codex C15) — reports wait on the phone, nothing uploads.
  const readOnlyKnown = load.state === 'ready' && load.data.company_can_write === false
  const blocked = loadDead ? 'dead' : status === 'paused' || status === 'completed' ? status : readOnlyKnown ? 'read_only' : null
  const q = useLinkDrafts(token, owner, projectId, load.state === 'ready' ? load.data.worker_name : null, load.state === 'ready', blocked)

  const stagesInFlight = useRef(false)
  const stagesAgain = useRef(false)
  const loadStages = useCallback(async (): Promise<void> => {
    // focus + online + visibilitychange fire together: one request at a time on a weak network;
    // a call that arrives meanwhile is not lost — one more request runs right after (critic B r2)
    if (stagesInFlight.current) { stagesAgain.current = true; return }
    stagesInFlight.current = true
    try {
      const data = await fetchWorkerStages(token)
      rememberLinkProject('worker', owner, data.project_id, data.project_name ?? null, data.worker_name ?? null)
      rememberLinkExpiry('worker', owner, data.expires_at ?? null)
      setKnown({ projectId: data.project_id, expiresAt: data.expires_at ?? null })
      setLoad({ state: 'ready', data })
    } catch (err) {
      setLoad((prev) => (prev.state === 'ready' && !isDeadLinkCode(codeOf(err)) ? prev : { state: 'error', code: codeOf(err) }))
    } finally {
      stagesInFlight.current = false
      if (stagesAgain.current) { stagesAgain.current = false; void loadStagesRef.current() }
    }
  }, [token, owner])
  const loadStagesRef = useRef(loadStages)
  useEffect(() => { loadStagesRef.current = loadStages }, [loadStages])
  const loadReports = useCallback(async () => {
    try {
      setReports(await fetchWorkerReports(token, 20))
      setReportsError(null)
    } catch (err) {
      setReportsError(t(linkLoadErrorKey(codeOf(err))))
    }
  }, [token, t])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- initial fetch
    void loadStages()
    void loadReports()
  }, [loadStages, loadReports])

  // A sent report changes stage % and the report list.
  const sentCount = Object.values(q.outcomes).filter((o) => o.result !== 'failed' && o.result !== 'stale').length
  useEffect(() => {
    if (!sentCount) return
    // oxlint-disable-next-line react/set-state-in-effect -- refetch after a send
    void loadStages()
    void loadReports()
  }, [sentCount, loadStages, loadReports])

  // While paused / completed, look again every 10 min and when the phone comes back to the page:
  // a cheap GET, no photos (persona audit 5.5). Back in work → the waiting drafts go out.
  useEffect(() => {
    if (!blocked) return
    const again = () => { if (document.visibilityState === 'visible') void loadStages() }
    const id = setInterval(again, PAUSED_RETRY_MS)
    window.addEventListener('focus', again)
    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', again)
      window.removeEventListener('online', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [blocked, loadStages])

  // The owner paused / completed the object after the page loaded: a send says so → read the state now.
  const blockedAnswer = q.drafts.some((d) => d.lastError === 'project_paused' || d.lastError === 'project_completed')
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- refetch on a server answer
    if (blockedAnswer && !blocked) void loadStages()
  }, [blockedAnswer, blocked, loadStages])

  useEffect(() => {
    if (!notice || notice.result === 'failed') return
    const id = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(id)
  }, [notice])

  // «Saved on the phone, not sent» stays only while that report waits: once the queue has sent it,
  // the notice says so — otherwise the worker sends the same report again (QA 2027-01 R1-10).
  // Deleted by the worker: the notice goes away.
  const later = notice?.result === 'failed' ? q.outcomes[notice.draftId] : undefined
  const sentLater = !!later && later.result !== 'failed' && later.result !== 'stale'
  const noticeGone = notice?.result === 'failed' && q.loaded && !q.drafts.some((d) => d.draftId === notice.draftId)
  useEffect(() => {
    if (notice?.result !== 'failed') return
    // oxlint-disable-next-line react/set-state-in-effect -- the queue sent (or the worker deleted) the report the notice is about
    if (sentLater && later) setNotice(later)
    else if (noticeGone) setNotice(null)
  }, [notice, later, sentLater, noticeGone])

  const data = load.state === 'ready' ? load.data : null
  // …or from a send the server refused as `company_read_only` (before C15): same screen, the queue keeps retrying.
  const readOnly = blocked === 'read_only' || q.drafts.some((d) => d.state !== 'sent' && d.lastError === 'read_only')
  // Photos chosen but not sent (the tab was reloaded or unloaded): offer to finish the report (R1-12).
  const halfDone = sheet ? [] : q.drafts.filter((d) => d.state === 'editing')
  const authAnswer = q.drafts.some((d) => d.lastError === 'auth')
  const invalid = loadDead || authAnswer
  // A send was refused as «link no longer works» while the page showed the link as fine: ask the link check,
  // so the page stops sending with it and can say why.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- refetch on a server answer
    if (authAnswer && load.state === 'ready') void loadStages()
  }, [authAnswer, load.state, loadStages])
  const [reasonNow] = useState(() => Date.now())
  const deadReason = deadLinkReason(load.state === 'error' ? load.code : null, known, reasonNow)
  const stageName = (id: string) => {
    const raw = data?.stages.find((s) => s.id === id)?.name ?? q.drafts.find((d) => d.stageId === id)?.stageName
    return raw ? stageLabel(raw) : t('workerLink.stageUnknown')
  }
  // A revoked / expired link: drop the dead token from this phone (drafts stay under the local id;
  // a new link to the same object takes them over).
  useEffect(() => { if (invalid) forgetLinkToken('worker', owner) }, [invalid, owner])
  // A stored name lets the header say which object this is even before the stages load.
  const projectName = data?.project_name ?? stored?.projectName ?? undefined

  // The one main action sits at the bottom edge, under the thumb. While the stages load it is already there,
  // switched off: nothing jumps when they arrive (QA R1-37).
  const expiresSoon = !!data?.expires_at && Date.parse(data.expires_at) - reasonNow <= EXPIRY_WARN_MS
  const newReport = !invalid && (data || load.state === 'loading') ? (
    <Button variant="primary" touch block className="min-h-16" onClick={() => setSheet({ stageId: null })} disabled={!data?.stages.length || blocked === 'completed'}>
      {t('workerLink.newReport')}
    </Button>
  ) : undefined

  return (
    // Title: the object (persona audit 5.2; one worker may report on several objects); subtitle: the worker.
    <WorkerShell title={projectName ?? data?.worker_name} subtitle={projectName ? data?.worker_name : undefined} reserveSubtitle={load.state === 'loading'} bottom={newReport}>
      <NetBar hint={invalid ? undefined : t('workerLink.offlineSaved')} />
      {invalid ? <LinkProblem kind="invalid" reason={deadReason} hasPhotos={q.drafts.length > 0} /> : null}

      {/* sent: said once, large. Not sent: the card of the report itself says it (LinkDraftList), not a second box */}
      {notice && notice.result !== 'failed' ? <SendResult outcome={notice} about={noticeFor} /> : null}

      {!invalid && blocked !== 'completed' && data ? halfDone.map((d) => (
        <HalfDoneReport key={d.draftId} draft={d} onOpen={() => setSheet({ stageId: d.stageId, resume: d })} />
      )) : null}
      <LinkDraftList drafts={q.drafts} inFlight={q.inFlight} stopped={q.stopped} onRetry={q.retryNow} sendNow={q.sendNow} canSend={q.canSend} linkDead={invalid} justSaved={notice?.result === 'failed'} />
      {q.foreign.length ? (
        <section data-link-foreign aria-labelledby="link-foreign-title" className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 text-fg">
          <h2 id="link-foreign-title" className="m-0 text-h3 font-medium">{t('workerLink.foreignTitle', { count: q.foreign.length })}</h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {q.foreign.map(({ draft: d, workerName }) => (
              <li key={d.draftId} className="flex flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
                <p className="m-0 text-field font-medium [overflow-wrap:anywhere]">
                  {stageLabel(d.stageName)} · {d.newPercent}%{workerName ? ` · ${t('workerLink.foreignBy', { name: workerName })}` : ''}
                </p>
                {confirmForeign === d.draftId ? (
                  <div className="flex flex-col gap-3 rounded-card border border-stale bg-page p-3">
                    <p className="m-0 text-field font-medium">{t('send.deleteConfirm')}</p>
                    <div className="flex flex-wrap gap-3">
                      <Button variant="danger" touch onClick={() => { setConfirmForeign(null); void removeLinkDraft(d.draftId) }}>{t('common.delete')}</Button>
                      <Button variant="secondary" touch onClick={() => setConfirmForeign(null)}>{t('common.cancel')}</Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    <Button variant="secondary" touch onClick={() => void q.takeOver(d)}>{t('workerLink.takeOver')}</Button>
                    <Button variant="danger" touch onClick={() => setConfirmForeign(d.draftId)}>{t('common.delete')}</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {/* paused / completed only: a dead link says so in its own message, the object state is unknown then */}
      {!invalid && readOnly && blocked !== 'paused' && blocked !== 'completed' ? (
        <p data-link-project-state="read_only" role="status" className="m-0 flex items-start gap-2 rounded-card border border-warn-border bg-warn-bg p-4 text-field font-medium text-fg">
          <StatusIcon kind="paused" className="mt-0.5" />{t('workerLink.readOnlyBanner')}
        </p>
      ) : null}
      {!invalid && (blocked === 'paused' || blocked === 'completed') ? (
        <p data-link-project-state={blocked} role="status" className="m-0 flex items-start gap-2 rounded-card border border-warn-border bg-warn-bg p-4 text-field font-medium text-fg">
          <StatusIcon kind="paused" className="mt-0.5" />{t(blocked === 'paused' ? 'workerLink.pausedBanner' : 'workerLink.completedBanner')}
        </p>
      ) : null}
      {data?.expires_at && !invalid && expiresSoon ? <LinkExpiry at={data.expires_at} /> : null}
      {/* Old reports of this phone made for another object: they wait for that object's link, never go with this one. */}
      <OtherObjectDrafts drafts={q.otherObject} />

      {/* a dead link has no stages to show: no empty «Этапы» heading under the «link no longer works» message */}
      {invalid ? null : <section aria-labelledby="link-stages-title" className="flex flex-col gap-3">
        <h2 id="link-stages-title" className="m-0 text-h3 font-medium text-fg">{t('workerLink.stagesTitle')}</h2>
        {load.state === 'loading' || (data?.stages.length && blocked !== 'completed') ? <p className="m-0 text-body text-fg">{t('workerLink.stagesHint')}</p> : null}
        <input ref={cameraRef} data-stage-camera-input type="file" accept="image/*" capture="environment" hidden onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) setSheet({ stageId: cameraStage.current, files })
        }} />
        {load.state === 'loading' ? <SkeletonRows label={t('common.loading')} rows={4} slowText={t('linkPage.slow')} /> : null}
        {load.state === 'error' && !invalid ? (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="m-0 text-field font-medium text-fg">{t(linkLoadErrorKey(load.code))}</p>
            <Button variant="secondary" touch onClick={() => { setLoad({ state: 'loading' }); void loadStages() }}>{t('common.retry')}</Button>
          </div>
        ) : null}
        {data && data.stages.length === 0 ? (
          <EmptyState tool="tape" text={t('workerLink.noStages')} who={t('workerLink.noStagesWho')} />
        ) : null}
        {data && data.stages.length ? (
          <ul className="m-0 flex list-none flex-col p-0" data-link-stages>
            {data.stages.map((s) => (
              <LinkStageRow
                key={s.id}
                name={stageLabel(s.name)}
                percent={s.progress_percent}
                onOpen={invalid || blocked === 'completed' ? undefined : () => setSheet({ stageId: s.id })}
                onCamera={invalid || blocked === 'completed' ? undefined : () => { cameraStage.current = s.id; camera.current?.click() }}
              />
            ))}
          </ul>
        ) : null}
      </section>}

      {invalid ? null : <LinkRecentReports reports={reports} stageName={stageName} error={reportsError} />}

      <OtherObjects owner={owner} onSwitch={onSwitch} />
      {data?.expires_at && !invalid && !expiresSoon ? <LinkExpiry at={data.expires_at} /> : null}

      {data ? (
        <LinkReportSheet
          open={!!sheet}
          stages={data.stages}
          projectId={data.project_id}
          owner={owner}
          drafts={q.drafts}
          initialStageId={sheet?.stageId ?? null}
          resume={sheet?.resume ?? null}
          sendNow={q.sendNow}
          onClose={() => setSheet(null)}
          onDone={(o, d) => { setSheet(null); report(o, d) }}
          onLater={report}
          initialFiles={sheet?.files ?? null}
          initialCameraNote={sheet?.cameraNote ?? false}
        />
      ) : null}
    </WorkerShell>
  )
}

/** What became of the report just sent: a large mark, the word, and which report it was. */
function SendResult({ outcome, about }: { outcome: SendOutcome; about: { stage: string; percent: number } | null }) {
  const { t } = useTranslation()
  const refused = outcome.result === 'stale'
  return (
    <div role="status" data-link-notice={outcome.result} className={cx('flex items-center gap-4 rounded-card border-2 p-4 text-fg', refused ? 'border-warn-border bg-warn-bg' : 'border-ok bg-page')}>
      <StatusIcon kind={refused ? 'stale' : 'verified'} size={44} className="bp-pop" />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="m-0 text-h3 font-medium">
          {outcome.result === 'stale' ? t('send.stale', { percent: outcome.percent })
            : outcome.result === 'stageAhead' ? t('send.stageAhead', { percent: outcome.percent })
            : t('workerLink.state.sent')}
        </p>
        {about ? <p className="m-0 text-field [overflow-wrap:anywhere]">{stageLabel(about.stage)} · <span className="num">{about.percent}%</span></p> : null}
      </div>
    </div>
  )
}

/** A report left half-done on this phone: its photos and stage, with «Continue» and «Delete» (QA 2027-01 R1-12). */
function HalfDoneReport({ draft, onOpen }: { draft: Draft; onOpen: () => void }) {
  const { t } = useTranslation()
  const [confirm, setConfirm] = useState(false)
  const count = draft.photos?.length ?? 0
  return (
    <section data-link-half-done className="flex flex-col gap-3 rounded-card border border-warn-border bg-warn-bg p-4 text-fg">
      <p className="m-0 flex items-start gap-2 text-field font-medium">
        <StatusIcon kind="queued" className="mt-0.5" />
        {t('workerLink.halfDone', { stage: stageLabel(draft.stageName), count })}
      </p>
      {confirm ? (
        <div className="flex flex-wrap gap-2">
          <Button touch variant="danger" onClick={() => void removeLinkDraft(draft.draftId)}>{t('common.delete')}</Button>
          <Button touch variant="secondary" onClick={() => setConfirm(false)}>{t('common.cancel')}</Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button touch variant="primary" onClick={onOpen}>{t('workerLink.halfDoneContinue')}</Button>
          <Button touch variant="secondary" onClick={() => setConfirm(true)}>{t('common.delete')}</Button>
        </div>
      )}
    </section>
  )
}

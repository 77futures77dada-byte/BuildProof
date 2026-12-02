import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SendOutcome } from '../lib/drafts'
import { forgetLinkToken, rememberLinkProject, storedLinks, switchLink, takeLinkSession } from '../lib/linkSession'
import type { LinkSession } from '../lib/linkSession'
import { stageLabel } from '../i18n/stageLabel'
import { fetchWorkerReports, fetchWorkerStages, LinkApiError, linkLoadErrorKey } from '../lib/linkTransport'
import type { WorkerLinkReport, WorkerLinkStages } from '../lib/linkTransport'
import { applyRoleTheme } from '../lib/theme'
import { Button, NetBar, SkeletonRows, StageRow, StatusIcon, EmptyState } from '../components/ui'
import { LinkDraftList } from '../components/workerlink/LinkDraftList'
import { LinkPageShell, LinkProblem } from '../components/workerlink/LinkPageShell'
import { LinkRecentReports } from '../components/workerlink/LinkRecentReports'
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

function WorkerShell({ title, subtitle, children }: { title?: string; subtitle?: string; children: React.ReactNode }) {
  const { t } = useTranslation()
  return <LinkPageShell title={title ?? t('workerLink.title')} subtitle={subtitle}>{children}</LinkPageShell>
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
  const [sheet, setSheet] = useState<{ stageId: string | null } | null>(null)
  const [notice, setNotice] = useState<SendOutcome | null>(null)
  const [confirmForeign, setConfirmForeign] = useState<string | null>(null)
  // The object is known from the stages, or (link dead / offline) from what this phone remembered.
  const [stored] = useState(() => storedLinks('worker').find((l) => l.localId === owner) ?? null)
  const projectId = load.state === 'ready' ? load.data.project_id : stored?.projectId ?? null
  const q = useLinkDrafts(token, owner, projectId, load.state === 'ready' ? load.data.worker_name : null, load.state === 'ready')

  const loadStages = useCallback(async () => {
    try {
      const data = await fetchWorkerStages(token)
      rememberLinkProject('worker', owner, data.project_id, data.project_name ?? null, data.worker_name ?? null)
      setLoad({ state: 'ready', data })
    } catch (err) {
      setLoad((prev) => (prev.state === 'ready' && codeOf(err) !== 'invalid_worker_link' ? prev : { state: 'error', code: codeOf(err) }))
    }
  }, [token, owner])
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

  useEffect(() => {
    if (!notice || notice.result === 'failed') return
    const id = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(id)
  }, [notice])

  const data = load.state === 'ready' ? load.data : null
  const invalid = (load.state === 'error' && load.code === 'invalid_worker_link')
    || q.drafts.some((d) => d.lastError === 'auth')
  const stageName = (id: string) => {
    const raw = data?.stages.find((s) => s.id === id)?.name ?? q.drafts.find((d) => d.stageId === id)?.stageName
    return raw ? stageLabel(raw) : t('workerLink.stageUnknown')
  }
  // A revoked / expired link: drop the dead token from this phone (drafts stay under the local id;
  // a new link to the same object takes them over).
  useEffect(() => { if (invalid) forgetLinkToken('worker', owner) }, [invalid, owner])
  // A stored name lets the header say which object this is even before the stages load.
  const projectName = data?.project_name ?? stored?.projectName ?? undefined

  return (
    // Title: the object (persona audit 5.2; one worker may report on several objects); subtitle: the worker.
    <WorkerShell title={projectName ?? data?.worker_name} subtitle={projectName ? data?.worker_name : undefined}>
      <NetBar />
      {invalid ? <LinkProblem kind="invalid" /> : null}

      {notice ? (
        <p role="status" data-link-notice={notice.result} className="m-0 flex items-start gap-2 rounded-card border border-line bg-surface p-4 text-field font-medium text-fg">
          <StatusIcon kind={notice.result === 'failed' ? 'queued' : 'sent'} className="mt-0.5" />
          {notice.result === 'failed' ? t('workerLink.state.queued')
            : notice.result === 'stale' ? t('send.stale', { percent: notice.percent })
            : notice.result === 'stageAhead' ? t('send.stageAhead', { percent: notice.percent })
            : t('workerLink.state.sent')}
        </p>
      ) : null}

      <LinkDraftList drafts={q.drafts} inFlight={q.inFlight} stopped={q.stopped} onRetry={q.retryNow} sendNow={q.sendNow} canSend={q.canSend} />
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
      {q.otherObject.length ? (
        // Old reports of this phone made for another object: they wait for that object's link, never go with this one.
        <p data-link-other-drafts role="status" className="m-0 flex items-start gap-2 rounded-card border border-line bg-surface p-4 text-field font-medium text-fg">
          <StatusIcon kind="queued" className="mt-0.5" />{t('workerLink.otherObjectDrafts', { count: q.otherObject.length })}
        </p>
      ) : null}

      {data && !invalid ? (
        <Button variant="primary" touch block onClick={() => setSheet({ stageId: null })} disabled={!data.stages.length}>
          {t('workerLink.newReport')}
        </Button>
      ) : null}

      <section aria-labelledby="link-stages-title" className="flex flex-col gap-3">
        <h2 id="link-stages-title" className="m-0 text-h3 font-medium text-fg">{t('workerLink.stagesTitle')}</h2>
        {load.state === 'loading' ? <SkeletonRows label={t('common.loading')} /> : null}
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
              <StageRow
                key={s.id}
                name={stageLabel(s.name)}
                percent={s.progress_percent}
                variant="stages"
                onPress={invalid ? undefined : () => setSheet({ stageId: s.id })}
              />
            ))}
          </ul>
        ) : null}
      </section>

      {invalid ? null : <LinkRecentReports reports={reports} stageName={stageName} error={reportsError} />}

      <OtherObjects owner={owner} onSwitch={onSwitch} />

      {data ? (
        <LinkReportSheet
          open={!!sheet}
          stages={data.stages}
          projectId={data.project_id}
          owner={owner}
          drafts={q.drafts}
          initialStageId={sheet?.stageId ?? null}
          sendNow={q.sendNow}
          onClose={() => setSheet(null)}
          onDone={(o) => { setSheet(null); setNotice(o) }}
        />
      ) : null}
    </WorkerShell>
  )
}



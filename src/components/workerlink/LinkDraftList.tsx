import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { explainsOwnRetry, isUnsent, manualRetryable, needsWorker, resolveStale } from '../../lib/drafts'
import type { Draft, SendOutcome } from '../../lib/drafts'
import { linkDraftErrorKey } from '../../lib/linkTransport'
import { useUploadProgress } from './useUploadProgress'
import { stageLabel } from '../../i18n/stageLabel'
import { Button, StatusIcon, cx, useOnline } from '../ui'
import { removeLinkDraft, saveLinkDraft } from './useLinkDrafts'
import { useObjectUrls } from './useObjectUrls'

function Thumb({ blob, alt }: { blob: Blob | undefined; alt: string }) {
  const blobs = useMemo(() => (blob ? [blob] : []), [blob])
  const url = useObjectUrls(blobs)[0]
  return url
    ? <img src={url} alt={alt} className="size-14 shrink-0 rounded-control border border-line object-cover" />
    : <span aria-hidden="true" className="size-14 shrink-0 rounded-control border border-line bg-surface" />
}

interface LinkDraftListProps {
  drafts: Draft[]
  inFlight: string[]
  stopped: boolean
  onRetry: () => void
  /** False while the link's object is unknown (offline, old storage): nothing can be sent yet. */
  canSend?: boolean
  /**
   * The link no longer works (revoked / expired / unknown): no «Отправить снова»,
   * no per-photo «ссылка не действует» (the page says it once, with the reason).
   * The photos stay and go out with the next link of this object.
   */
  linkDead?: boolean
  /** This report was saved a moment ago instead of being sent: the card itself is the answer, announced. */
  justSaved?: boolean
  sendNow: (d: Draft) => Promise<SendOutcome>
}

/**
 * Reports still on this phone: «Отправляется…» / «Сохранено на телефоне, не
 * отправлено» / stale («Не принято: этап уже N%»), each with its own error.
 * DOM hook: `[data-link-drafts]`.
 */
export function LinkDraftList({ drafts, inFlight, stopped, onRetry, sendNow, canSend = true, linkDead = false, justSaved = false }: LinkDraftListProps) {
  const { t } = useTranslation()
  // «try again while the page is open» is no advice without a network: NetBar on top says when it goes out
  const offline = !useOnline()
  const [confirm, setConfirm] = useState<string | null>(null)
  const unsent = drafts.filter(isUnsent)
  if (!unsent.length) return null
  const sendable = canSend && !linkDead
  const allSending = unsent.every((d) => inFlight.includes(d.draftId))
  const anyRetryable = sendable && unsent.some((d) => manualRetryable(d) && !inFlight.includes(d.draftId))
  // read-only drafts are only sent by hand: the hint must not promise automatic retries for them
  // rate limit / full storage say «in 10 minutes» themselves: no second hint (R3-13)
  const anyAuto = sendable && unsent.some((d) => !needsWorker(d) && !explainsOwnRetry(d))

  return (
    <section
      data-link-drafts
      data-link-notice={justSaved ? 'failed' : undefined}
      role={justSaved ? 'status' : undefined}
      aria-labelledby="link-drafts-title"
      className={cx('flex flex-col gap-3 rounded-card border p-4 text-fg', allSending ? 'border-line-strong bg-surface' : 'border-warn-border bg-warn-bg')}
    >
      <h2 id="link-drafts-title" className="m-0 flex items-center gap-2 text-h3 font-medium">
        <StatusIcon kind={allSending ? 'sending' : 'queued'} size={26} className={justSaved ? 'bp-pop' : undefined} />{allSending ? t('workerLink.state.sending') : t('workerLink.queueTitle', { count: unsent.length })}
      </h2>
      {/* «пробуем отправить снова» only when something is retried (not for read-only / retake / stale) */}
      {(anyAuto && !offline) || (stopped && sendable) ? <p className="m-0 text-body">{stopped ? t('workerLink.stopped') : t('workerLink.queuedHint')}</p> : null}
      {/* above «Kustuta»: the way out comes before the way to lose it */}
      {anyRetryable ? <Button touch variant="secondary" block className="bg-page" onClick={onRetry}>{t('send.resend')}</Button> : null}
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {unsent.map((d) => {
          const sending = inFlight.includes(d.draftId)
          const errKey = d.state === 'stale' || (linkDead && d.lastError === 'auth') ? null : linkDraftErrorKey(d.lastError)
          return (
            <li key={d.draftId} data-draft-state={sending ? 'sending' : d.state} className="flex flex-col gap-2 border-t border-warn-border pt-3 first:border-t-0 first:pt-0">
              <div className="flex items-center gap-3">
                <Thumb blob={d.photos?.[0]} alt={t('workerLink.photoAlt', { stage: stageLabel(d.stageName) })} />
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="m-0 text-field font-medium [overflow-wrap:anywhere]">{stageLabel(d.stageName)} · {d.newPercent}%</p>
                  <p aria-live="polite" className="m-0 flex items-center gap-2 text-body font-medium">
                    <StatusIcon kind={sending ? 'sending' : d.state === 'stale' ? 'stale' : d.state === 'unknown' ? 'unknown' : 'queued'} />
                    {sending ? <SendingLabel draftId={d.draftId} />
                      : d.state === 'stale' ? t('send.stale', { percent: d.stalePercent ?? 0 })
                      : t('workerLink.state.queued')}
                  </p>
                  {errKey ? <p className="m-0 text-body">{t(errKey)}</p> : null}
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                {d.state === 'stale' && !sending && sendable ? (
                  <Button touch variant="secondary" onClick={() => {
                    // Worker's own choice: send the photo with the stage's current % (never changed automatically).
                    const next = resolveStale(d, d.stalePercent ?? d.seenPercent, null)
                    void saveLinkDraft(next).then(() => sendNow(next))
                  }}>
                    {t('workerLink.sendWithCurrent', { percent: d.stalePercent ?? 0 })}
                  </Button>
                ) : null}
                {confirm === d.draftId ? (
                  <div className="flex w-full flex-col gap-3 rounded-card border border-stale bg-page p-3">
                    <p className="m-0 text-field font-medium">{t('send.deleteConfirm')}</p>
                    <div className="flex flex-wrap gap-3">
                      <Button touch variant="danger" onClick={() => { setConfirm(null); void removeLinkDraft(d.draftId) }}>{t('common.delete')}</Button>
                      <Button touch variant="secondary" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
                    </div>
                  </div>
                ) : (
                  <Button touch variant="danger" disabled={sending} onClick={() => setConfirm(d.draftId)}>{t('common.delete')}</Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * Photos on this phone made for another object. They are never sent with this
 * link: each says so and can only be deleted (with a confirmation) here; they
 * go out when the link of their own object is opened.
 * DOM hook: `[data-link-other-drafts]`.
 */
export function OtherObjectDrafts({ drafts }: { drafts: Draft[] }) {
  const { t } = useTranslation()
  const [confirm, setConfirm] = useState<string | null>(null)
  if (!drafts.length) return null
  return (
    <section data-link-other-drafts aria-labelledby="link-other-drafts-title" className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 text-fg">
      <h2 id="link-other-drafts-title" className="m-0 flex items-start gap-2 text-field font-medium">
        <StatusIcon kind="queued" className="mt-0.5" />{t('workerLink.otherObjectDrafts', { count: drafts.length })}
      </h2>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {drafts.map((d) => (
          <li key={d.draftId} data-other-draft className="flex flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
            <div className="flex items-center gap-3">
              <Thumb blob={d.photos?.[0]} alt={t('workerLink.photoAlt', { stage: stageLabel(d.stageName) })} />
              <div className="flex min-w-0 flex-col gap-1">
                <p className="m-0 text-field font-medium">{t('workerLink.otherObjectPhoto')}</p>
                <p className="m-0 text-body [overflow-wrap:anywhere]">{stageLabel(d.stageName)} · {d.newPercent}%</p>
              </div>
            </div>
            {confirm === d.draftId ? (
              <div className="flex flex-col gap-3 rounded-card border border-stale bg-page p-3">
                <p className="m-0 text-field font-medium">{t('send.deleteConfirm')}</p>
                <div className="flex flex-wrap gap-3">
                  <Button touch variant="danger" onClick={() => { setConfirm(null); void removeLinkDraft(d.draftId) }}>{t('common.delete')}</Button>
                  <Button touch variant="secondary" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-3">
                <Button touch variant="danger" onClick={() => setConfirm(d.draftId)}>{t('common.delete')}</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** «Saadan… 40%» while the photos go up; plain «Saadan…» before the first byte. */
function SendingLabel({ draftId }: { draftId: string }) {
  const { t } = useTranslation()
  const percent = useUploadProgress(draftId)
  return <>{percent === null ? t('workerLink.state.sending') : t('workerLink.sendingPercent', { percent })}</>
}

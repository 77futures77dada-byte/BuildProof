import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { WriteLockNote } from '../AccountBanners'
import { useProjectWriteLock } from '../../hooks/useWriteLock'
import { formatDate, formatDateTimeSmart } from '../../lib/format'
import {
  DEFAULT_DAYS, LinksApiError, MAX_DAYS, clampDays, createLink, errorKey, linkState, linkUrl, listLinks, ownerClientView, revokeLink,
} from '../../lib/linksApi'
import type { CreatedLink, LinkKind, LinkRecord } from '../../lib/linksApi'
import { Button, ConfirmDialog, Sheet, SkeletonRows, StatusChip, TextField, buttonClass, useOnline, MonoNums } from '../ui'
import type { StatusKind } from '../ui'
import { ErrorMessage } from '../ErrorMessage'

const STATE_KIND: Record<ReturnType<typeof linkState>, StatusKind> = { active: 'accepted', expired: 'outdated', revoked: 'paused' }
const codeOf = (err: unknown) => (err instanceof LinksApiError ? err.code : 'generic')

/**
 * Links made in this tab, by link id (QA 2027-01 R1-17): «Näita linki uuesti» until
 * the page is closed or reloaded. Memory only — the token is never written to storage.
 */
const madeHere = new Map<string, CreatedLink>()

/** Stages the client sees now (owner preview), so a client link is not sent to an empty page (R1-18). null = unknown. */
function useClientVisibleCount(projectId: string, enabled: boolean): number | null {
  const [count, setCount] = useState<number | null>(null)
  useEffect(() => {
    if (!enabled) return
    let active = true
    ownerClientView(projectId)
      .then((d) => { if (active) setCount(d.stages.length) })
      .catch(() => { if (active) setCount(null) })
    return () => { active = false }
  }, [projectId, enabled])
  return enabled ? count : null
}

/** Scroll to «Mida tellija näeb» on the links page. */
function goToVisibility() {
  setTimeout(() => document.getElementById('client-visibility-title')?.scrollIntoView({ block: 'start' }), 0)
}

/** One link kind on the object: list, create (token shown once), revoke with confirmation. */
export function LinkSection({ kind, projectId }: { kind: LinkKind; projectId: string }) {
  const { t } = useTranslation()
  const online = useOnline()
  const [links, setLinks] = useState<LinkRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<CreatedLink | null>(null)
  const [revoking, setRevoking] = useState<LinkRecord | null>(null)
  const [revokeBusy, setRevokeBusy] = useState(false)
  const [revokeError, setRevokeError] = useState<string | null>(null)
  // Ticks once a minute: a link that expires while the tab stays open must not stay «Действует».
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60e3)
    return () => clearInterval(timer)
  }, [])

  const reload = useCallback(() => { setNow(Date.now()); setNonce((n) => n + 1) }, [])
  // client link: how many stages the client would see — asked when a sheet opens, fresh each time
  const clientVisible = useClientVisibleCount(projectId, kind === 'client' && (creating || created !== null))

  useEffect(() => {
    let active = true
    // oxlint-disable-next-line react/set-state-in-effect
    setLoading(true)
    setError(null)
    listLinks(kind, projectId)
      .then((list) => { if (active) setLinks(list) })
      .catch((err: unknown) => { if (active) setError(t(errorKey(codeOf(err)))) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [kind, projectId, nonce, t])

  async function confirmRevoke() {
    if (!revoking) return
    setRevokeBusy(true)
    setRevokeError(null)
    try {
      await revokeLink(kind, revoking.id)
      setRevoking(null)
      reload()
    } catch (err) {
      setRevokeError(t(errorKey(codeOf(err))))
    } finally {
      setRevokeBusy(false)
    }
  }

  const k = `links.${kind}`
  // trial over / object paused or completed: the server refuses new links and revokes (migration 011) — say so first
  const lock = useProjectWriteLock()
  const lockId = `links-${kind}-lock`
  return (
    <section aria-labelledby={`links-${kind}-title`} className="flex flex-col gap-3" data-links={kind}>
      <h2 id={`links-${kind}-title`} className="m-0 text-h2 font-medium text-fg">{t(`${k}.title`)}</h2>
      <p className="m-0 text-body text-fg">{t(`${k}.hint`)}</p>
      {/* one yellow button per screen: worker links are the daily action, the client link is made once (review 2026-12) */}
      <Button variant={kind === 'worker' ? 'primary' : 'secondary'} className="self-start" disabled={!online || !!lock} aria-describedby={lock ? lockId : undefined} onClick={() => setCreating(true)}>{t(`${k}.create`)}</Button>
      <WriteLockNote lock={lock} id={lockId} />
      {!online ? <p className="m-0 text-body font-medium text-fg" data-offline-hint>{t('links.offline')}</p> : null}

      {loading ? (
        <SkeletonRows label={t('links.loading')} />
      ) : error ? (
        <ErrorMessage message={error} onRetry={reload} />
      ) : links.length === 0 ? (
        <p className="m-0 rounded-card border border-dashed border-line p-5 text-body text-fg">{t(`${k}.empty`)}</p>
      ) : (
        <ul className="m-0 flex flex-col gap-3 p-0">
          {links.map((link) => {
            const state = linkState(link, now)
            return (
              <li key={link.id} data-link-state={state} className="flex list-none flex-col gap-3 rounded-card border border-line p-4 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
                <div className="flex min-w-0 flex-col gap-2">
                  <p className="m-0 text-field font-medium text-fg [overflow-wrap:anywhere]">{link.display_name}</p>
                  <StatusChip kind={STATE_KIND[state]} className="self-start">{t(`links.state.${state}`)}</StatusChip>
                  <p className="m-0 text-body text-fg num-col">
                    <MonoNums text={state === 'revoked'
                      ? t('links.revokedAt', { date: formatDate(link.revoked_at) })
                      : t(state === 'expired' ? 'links.expiredOn' : 'links.expiresOn', { date: formatDate(link.expires_at) })} />
                  </p>
                  <p className="m-0 text-body text-fg num-col">
                    <MonoNums text={link.last_used_at ? t('links.lastUsed', { when: formatDateTimeSmart(link.last_used_at) }) : t('links.neverUsed')} />
                  </p>
                </div>
                {state === 'active' ? (
                  <div className="flex flex-wrap gap-3 lg:self-center">
                    {madeHere.has(link.id) ? (
                      <Button variant="secondary" data-link-show-again onClick={() => setCreated(madeHere.get(link.id) ?? null)}>
                        {t('links.showAgain')}
                      </Button>
                    ) : null}
                    <Button variant="secondary" disabled={!online || !!lock} aria-describedby={lock ? lockId : undefined} onClick={() => { setRevokeError(null); setRevoking(link) }}>
                      {t('links.revoke')}
                    </Button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      <CreateLinkSheet
        kind={kind}
        projectId={projectId}
        open={creating}
        clientVisible={clientVisible}
        onClose={() => setCreating(false)}
        onCreated={(c) => { madeHere.set(c.link_id, c); setCreating(false); setCreated(c); reload() }}
      />
      <CreatedLinkSheet kind={kind} created={created} clientVisible={clientVisible} onClose={() => setCreated(null)} />

      <ConfirmDialog
        open={revoking !== null}
        name={`confirm-revoke-${kind}-link`}
        title={t('links.revoke')}
        body={t(`${k}.revokeConfirm`, { name: revoking?.display_name ?? '' })}
        primaryLabel={t('links.keep')}
        onPrimary={() => setRevoking(null)}
        secondaryLabel={t('links.revoke')}
        onSecondary={() => void confirmRevoke()}
        destructive
        busy={revokeBusy}
        error={revokeError ?? undefined}
        onClose={() => setRevoking(null)}
      />
    </section>
  )
}

function CreateLinkSheet({ kind, projectId, open, clientVisible, onClose, onCreated }: {
  kind: LinkKind
  projectId: string
  open: boolean
  clientVisible: number | null
  onClose: () => void
  onCreated: (c: CreatedLink) => void
}) {
  const { t } = useTranslation()
  const online = useOnline()
  const [name, setName] = useState('')
  const [days, setDays] = useState(String(DEFAULT_DAYS))
  const [busy, setBusy] = useState(false)
  const [nameError, setNameError] = useState(false)
  const [daysError, setDaysError] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) { setName(''); setDays(String(DEFAULT_DAYS)); setNameError(false); setDaysError(false); setFailed(null) }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    const d = Number(days)
    const badName = n.length < 1 || n.length > 80
    const badDays = !Number.isInteger(d) || d < 1 || d > MAX_DAYS
    setNameError(badName)
    setDaysError(badDays)
    if (badName || badDays) return
    setBusy(true)
    setFailed(null)
    try {
      onCreated(await createLink(kind, projectId, n, clampDays(d)))
    } catch (err) {
      setFailed(t(errorKey(codeOf(err))))
    } finally {
      setBusy(false)
    }
  }

  const formId = `create-${kind}-link`
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t(`links.${kind}.create`)}
      history
      name={formId}
      busy={busy ? 'busy-locked' : undefined}
      footer={
        <div className="flex flex-col gap-3">
          <Button type="submit" form={formId} variant="primary" block loading={busy} disabled={!online}>{t('links.createSubmit')}</Button>
          <Button variant="secondary" block disabled={busy} onClick={onClose}>{t('common.cancel')}</Button>
        </div>
      }
    >
      <form id={formId} onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
        <TextField
          label={t(`links.${kind}.nameLabel`)}
          hint={t(`links.${kind}.nameHint`)}
          value={name}
          maxLength={80}
          autoComplete="off"
          error={nameError ? t('links.error.invalid_display_name') : undefined}
          onChange={(e) => { setName(e.target.value); setNameError(false) }}
        />
        <TextField
          label={t('links.daysLabel')}
          hint={t('links.daysHint', { max: MAX_DAYS, def: DEFAULT_DAYS })}
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_DAYS}
          value={days}
          error={daysError ? t('links.error.invalid_expiry') : undefined}
          onChange={(e) => { setDays(e.target.value); setDaysError(false) }}
        />
        {kind === 'client' && clientVisible === 0 ? <ClientEmptyWarning onOpenStages={() => goToClientVisibility(onClose)} /> : null}
        {!online ? <p className="m-0 text-body font-medium text-fg" data-offline-hint>{t('links.offline')}</p> : null}
        {failed ? <p role="alert" className="m-0 text-body font-medium text-fg">{failed}</p> : null}
      </form>
    </Sheet>
  )
}

/**
 * No stage is open to the client yet: the link would show an empty page (R1-18). With `onOpenStages`
 * (the create form) it also takes the owner straight to «What the client sees» (round 4).
 */
function ClientEmptyWarning({ onOpenStages }: { onOpenStages?: () => void }) {
  const { t } = useTranslation()
  return (
    <div data-client-empty-warning role="status" className="flex flex-col items-start gap-3 rounded-card border border-warn-border bg-warn-bg p-3 text-body font-medium text-fg">
      <p className="m-0">{t('links.client.emptyWarning')}</p>
      {onOpenStages ? <Button variant="secondary" data-open-stages onClick={onOpenStages}>{t('links.client.openStages')}</Button> : null}
    </div>
  )
}

/** Close the sheet, then bring «What the client sees» into view and focus its heading. */
function goToClientVisibility(close: () => void) {
  close()
  window.setTimeout(() => {
    const title = document.getElementById('client-visibility-title')
    title?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }) }
  }, 150)
}

/**
 * The token on screen: copy, share (with a ready text), WhatsApp or SMS. Kept in this
 * tab's memory for «Näita linki uuesti». Before the link was handed on, every way out
 * shows a warning and only «Sulge ikkagi» closes (R1-17): «Back» on Android included.
 */
function CreatedLinkSheet({ kind, created, clientVisible, onClose }: {
  kind: LinkKind
  created: CreatedLink | null
  clientVisible: number | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null)
  const [handed, setHanded] = useState(false)
  const [asked, setAsked] = useState(false)
  const [openFor, setOpenFor] = useState<string | null>(null)
  const key = created?.link_id ?? null
  if (key !== openFor) {
    setOpenFor(key)
    setCopied(null)
    setHanded(false)
    setAsked(false)
  }
  const url = created ? linkUrl(kind, created.token, window.location.origin) : ''
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const text = t(`links.${kind}.shareText`, { name: created?.display_name ?? '' })
  const message = `${text} ${url}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied('ok')
      setHanded(true)
    } catch {
      setCopied('failed')
    }
  }

  async function share() {
    try {
      await navigator.share({ title: t(`links.${kind}.shareTitle`), text, url })
      setHanded(true)
    } catch { /* cancelled */ }
  }

  /**
   * Every way out of the sheet. Before the link was copied or sent, only «Sulge ikkagi»
   * (`force`) closes; «Valmis», «Sulge», Esc, backdrop and «Back» show the warning.
   */
  function requestClose(force = false, then?: () => void): boolean {
    if (!handed && !force) { setAsked(true); return false }
    onClose()
    then?.()
    return true
  }

  return (
    <Sheet
      open={created !== null}
      onClose={() => requestClose()}
      title={t('links.createdTitle')}
      history
      name={`created-${kind}-link`}
      footer={
        <div className="flex flex-col gap-3">
          <Button variant="primary" block onClick={() => void copy()}>{t('links.copy')}</Button>
          {canShare ? <Button variant="secondary" block onClick={() => void share()}>{t('links.share')}</Button> : null}
          <div className="grid grid-cols-2 gap-3">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              data-link-whatsapp
              onClick={() => setHanded(true)}
              className={buttonClass({ variant: 'secondary', block: true })}
            >
              {t('links.whatsapp')}
            </a>
            <a href={`sms:?&body=${encodeURIComponent(message)}`} data-link-sms onClick={() => setHanded(true)} className={buttonClass({ variant: 'secondary', block: true })}>
              {t('links.sms')}
            </a>
          </div>
          <Button variant="secondary" block onClick={() => requestClose(asked)}>{asked && !handed ? t('links.closeAnyway') : t('links.done')}</Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-body font-medium text-fg">{t('links.onceWarning')}</p>
        <p className="m-0 text-body text-fg">{t(`links.${kind}.createdFor`, { name: created?.display_name ?? '', date: formatDate(created?.expires_at) })}</p>
        <label className="flex flex-col gap-2">
          <span className="text-field text-fg">{t('links.linkLabel')}</span>
          <input
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            className="min-h-12 w-full rounded-control border border-line-strong bg-page px-3 text-body text-fg pointer-fine:min-h-10"
          />
        </label>
        {copied ? (
          <p role="status" className="m-0 text-body font-medium text-fg">{t(copied === 'ok' ? 'links.copied' : 'links.copyFailed')}</p>
        ) : null}
        {asked && !handed ? (
          <p role="alert" data-link-not-copied className="m-0 rounded-card border border-warn-border bg-warn-bg p-3 text-body font-medium text-fg">
            {t('links.notHanded')}
          </p>
        ) : null}
        {kind === 'client' && clientVisible === 0 ? (
          <>
            <ClientEmptyWarning />
            <Button variant="secondary" className="self-start" data-link-to-visibility onClick={() => requestClose(false, goToVisibility)}>
              {t('links.client.chooseStages')}
            </Button>
          </>
        ) : null}
      </div>
    </Sheet>
  )
}

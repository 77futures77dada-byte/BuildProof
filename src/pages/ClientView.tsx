import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ClientProjectView } from '../components/client/ClientProjectView'
import { ContactLines } from '../components/ContactLines'
import { LinkPageShell, LinkProblem } from '../components/workerlink/LinkPageShell'
import { useLinkPageMeta } from '../components/workerlink/useLinkPageMeta'
import { Button, NetBar, SkeletonRows } from '../components/ui'
import { forgetLinkToken, takeLinkSession } from '../lib/linkSession'
import { fetchClientView, LinkApiError, linkLoadErrorKey } from '../lib/linkTransport'
import type { ClientViewData, ContractorContact } from '../lib/linkTransport'
import { applyRoleTheme } from '../lib/theme'

type Load = { state: 'loading' } | { state: 'ready'; data: ClientViewData; at: number } | { state: 'error'; code: string }

/** Signed photo links live 300 s (api/client-view.ts): fetch fresh ones before they run out (R1-22). */
const PHOTO_TTL_MS = 240_000
/** At most one quiet refresh per 20 s, whatever asks (a broken photo, focus, the timer). */
const QUIET_GAP_MS = 20_000

/** Who builds and how to reach them, first on the page (R1-20). Phone / e-mail / firm only when the API sends them (Codex C8). */
function ContractorBlock({ contact }: { contact: ContractorContact | null | undefined }) {
  const { t } = useTranslation()
  const who = [contact?.company_name, contact?.name].filter((x): x is string => !!x && !!x.trim())
  if (!who.length && !contact?.phone && !contact?.email) return null
  const link = 'inline-flex min-h-12 items-center text-body font-medium text-link underline underline-offset-4 [overflow-wrap:anywhere]'
  return (
    <section data-client-contact className="flex flex-col gap-1 rounded-card border border-line bg-surface p-4">
      <p className="m-0 text-body font-medium text-fg">{t('clientView.askContractor')}</p>
      {who.length ? (
        <p data-client-contractor className="m-0 text-field font-medium text-fg [overflow-wrap:anywhere]">{t('clientView.contractor', { name: who.join(' · ') })}</p>
      ) : null}
      {contact?.phone ? <a data-client-phone href={`tel:${contact.phone.replace(/\s+/g, '')}`} className={link}>{t('common.contactPhone', { phone: contact.phone })}</a> : null}
      {contact?.email ? <a data-client-email href={`mailto:${contact.email}`} className={link}>{t('common.contactEmail', { email: contact.email })}</a> : null}
    </section>
  )
}

/** Client page by link (`/c#t=<token>`): read-only progress, no account. */
export default function ClientViewPage() {
  const { t } = useTranslation()
  const [session, setSession] = useState(() => takeLinkSession('client'))
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  useEffect(() => { applyRoleTheme('client') }, [])
  // Another link pasted into this tab changes only the fragment (no page load): pick it up.
  useEffect(() => {
    const onHash = () => { if (/(^#|&)t=/.test(window.location.hash)) { const next = takeLinkSession('client'); if (next) { setSession(next); setLoad({ state: 'loading' }) } } }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useLinkPageMeta()

  const token = session?.token ?? null
  const current = useRef(token)
  useEffect(() => { current.current = token }, [token])
  const run = useCallback(async () => {
    if (!token) return
    try {
      const data = await fetchClientView(token)
      if (current.current === token) setLoad({ state: 'ready', data, at: Date.now() })
    } catch (err) {
      if (current.current !== token) return
      const code = err instanceof LinkApiError ? err.code : 'network'
      // A revoked / expired link: never keep the dead token on this device.
      if (code === 'invalid_client_link' && session) forgetLinkToken('client', session.localId)
      setLoad({ state: 'error', code })
    }
  }, [token, session])
  // oxlint-disable-next-line react/set-state-in-effect -- initial fetch
  useEffect(() => { void run() }, [run])

  // Fresh photo links without a spinner: on a broken photo, on return to the tab, and before the 5 min run out.
  // A failed quiet refresh keeps what is on screen.
  const lastQuiet = useRef(0)
  const quiet = useCallback(() => {
    if (!token || Date.now() - lastQuiet.current < QUIET_GAP_MS) return
    lastQuiet.current = Date.now()
    fetchClientView(token)
      .then((data) => { if (current.current === token) setLoad({ state: 'ready', data, at: Date.now() }) })
      .catch(() => { /* keep the page; the next trigger tries again */ })
  }, [token])
  const readyAt = load.state === 'ready' ? load.at : null
  useEffect(() => {
    if (readyAt === null) return
    const stale = () => document.visibilityState === 'visible' && Date.now() - readyAt >= PHOTO_TTL_MS
    const again = () => { if (stale()) quiet() }
    const timer = setTimeout(() => { if (document.visibilityState === 'visible') quiet() }, Math.max(0, readyAt + PHOTO_TTL_MS - Date.now()))
    window.addEventListener('focus', again)
    document.addEventListener('visibilitychange', again)
    return () => { clearTimeout(timer); window.removeEventListener('focus', again); document.removeEventListener('visibilitychange', again) }
  }, [readyAt, quiet])

  const title = load.state === 'ready' ? load.data.project_name : t('clientView.title')
  return (
    <LinkPageShell title={title}>
      <NetBar />
      {!session ? <LinkProblem kind="missing" audience="client" />
        : load.state === 'loading' ? <SkeletonRows label={t('common.loading')} />
        : load.state === 'error' ? (
          load.code === 'invalid_client_link' ? <LinkProblem kind="invalid" audience="client" /> : (
            <div className="flex flex-col items-start gap-3">
              <p role="alert" className="m-0 text-field font-medium text-fg">{t(linkLoadErrorKey(load.code))}</p>
              <Button variant="secondary" touch onClick={() => { setLoad({ state: 'loading' }); void run() }}>{t('common.retry')}</Button>
            </div>
          )
        ) : (
          <>
            {/* who answers questions comes first: on a phone it was below the fold (R1-20) */}
            <ContractorBlock contact={load.data.contractor_contact} />
            <ClientProjectView data={load.data} onPhotoExpired={quiet} />
            {/* BuildProof support (the service, not the builder) only when legal.ts is filled */}
            <section data-client-support className="flex flex-col gap-2 border-t border-line pt-4">
              <ContactLines label={t('common.supportLabel')} />
            </section>
          </>
        )}
    </LinkPageShell>
  )
}

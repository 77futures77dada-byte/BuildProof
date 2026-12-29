import '../styles/jobLinks.css'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ClientProjectView } from '../components/client/ClientProjectView'
import { ContactLines } from '../components/ContactLines'
import { hasLegalContact } from '../lib/emailGate'
import { ClientHeader } from '../components/client/ClientHeader'
import { LinkProblem } from '../components/workerlink/LinkPageShell'
import { useLinkPageMeta } from '../components/workerlink/useLinkPageMeta'
import { Button, Disclosure, NetBar, SkeletonRows } from '../components/ui'
import { forgetLinkToken, takeLinkSession } from '../lib/linkSession'
import { fetchClientView, LinkApiError, linkLoadErrorKey } from '../lib/linkTransport'
import type { ClientViewData } from '../lib/linkTransport'
import { applyRoleTheme } from '../lib/theme'

type Load = { state: 'loading' } | { state: 'ready'; data: ClientViewData; at: number } | { state: 'error'; code: string }

/** Signed photo links live 300 s (api/client-view.ts): fetch fresh ones before they run out (R1-22). */
const PHOTO_TTL_MS = 240_000
/** At most one quiet refresh per 20 s, whatever asks (a broken photo, focus, the timer). */
const QUIET_GAP_MS = 20_000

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
    <div data-job-root="" className="bp-ink bp-job bp-client min-h-dvh bg-page text-fg">
      <ClientHeader contact={load.state === 'ready' ? load.data.contractor_contact : null} loading={!!session && load.state === 'loading'} />
      <main className="mx-auto flex max-w-[880px] flex-col gap-6 px-4 pt-6 pb-10">
        <h1 data-link-title className="m-0 text-h1 font-medium [overflow-wrap:anywhere]">{title}</h1>
        <NetBar />
        {!session ? <LinkProblem kind="missing" audience="client" />
          : load.state === 'loading' ? <SkeletonRows label={t('common.loading')} slowText={t('linkPage.slow')} />
          : load.state === 'error' ? (
            load.code === 'invalid_client_link' ? <LinkProblem kind="invalid" audience="client" /> : (
              <div className="flex flex-col items-start gap-3">
                <p role="alert" className="m-0 text-field font-medium text-fg">{t(linkLoadErrorKey(load.code))}</p>
                <Button variant="secondary" touch onClick={() => { setLoad({ state: 'loading' }); void run() }}>{t('common.retry')}</Button>
              </div>
            )
          ) : (
            <>
              <ClientProjectView data={load.data} onPhotoExpired={quiet} />
              {/* BuildProof support (the service, not the builder), only when legal.ts is filled; folded, so
                  the client does not call the service instead of the contractor */}
              {hasLegalContact() ? (
                <section data-client-support className="border-t border-line pt-4">
                  <Disclosure label={t('common.supportLabel')}><div className="px-3"><ContactLines /></div></Disclosure>
                </section>
              ) : null}
            </>
          )}
        <ThemeSwitcher className="self-start" />
      </main>
    </div>
  )
}

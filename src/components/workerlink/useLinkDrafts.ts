import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { draftStore, flushQueue, isUnsent, nextRetryDelay, pausedHold, PAUSED_RETRY_MS, requestPersistentStorage, sendDraft, sendable, singleFlight } from '../../lib/drafts'
import type { Draft, DraftTransport, SendOutcome } from '../../lib/drafts'
import { draftOwnerFor, forgetLinkToken, isDeadLinkCode, linksToProbe, storedLinks } from '../../lib/linkSession'
import { fetchWorkerStages, LinkApiError, workerLinkTransport } from '../../lib/linkTransport'
import { compressPhotos } from './photos'

/**
 * Draft queue of the worker-link page. Same IndexedDB store and queue rules as
 * the signed-in app (src/lib/drafts.ts); drafts are owned by the link's
 * device-local id (never the token) and sent with the link transport.
 */
interface Snapshot {
  drafts: Draft[]
  loaded: boolean
  /** Draft ids being sent right now. */
  inFlight: string[]
  outcomes: Record<string, SendOutcome>
}

let snap: Snapshot = { drafts: [], loaded: false, inFlight: [], outcomes: {} }
const listeners = new Set<() => void>()
const emit = (next: Partial<Snapshot>) => {
  snap = { ...snap, ...next }
  for (const l of listeners) l()
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

async function reload(): Promise<void> {
  const rows = await draftStore().all().catch(() => [] as Draft[])
  emit({ drafts: rows, loaded: true })
}

export async function saveLinkDraft(d: Draft): Promise<void> {
  await draftStore().put(d)
  await reload()
}

export async function removeLinkDraft(id: string): Promise<void> {
  await draftStore().remove(id)
  await reload()
}

let running: Promise<unknown> | null = null
const mark = (ids: string[], on: boolean) =>
  emit({ inFlight: on ? [...new Set([...snap.inFlight, ...ids])] : snap.inFlight.filter((x) => !ids.includes(x)) })
const record = (out: SendOutcome[]) => {
  const outcomes = { ...snap.outcomes }
  for (const o of out) outcomes[o.draftId] = o
  emit({ outcomes })
}

function flush(t: DraftTransport, owner: string, projectId: string, force = false): Promise<unknown> {
  if (running) return running
  const ids = sendable(snap.drafts, owner, { projectId, force }).map((d) => d.draftId)
  mark(ids, true)
  running = flushQueue(draftStore(), t, owner, Date.now, { projectId, force })
    .then(async (out) => { record(out); await reload() })
    .finally(() => { running = null; mark(ids, false) })
  return running
}

const sendOne = singleFlight(async (arg: { draftId: string; d: Draft; t: DraftTransport }): Promise<SendOutcome> => {
  await running?.catch(() => undefined)
  mark([arg.draftId], true)
  const job = sendDraft(draftStore(), arg.t, arg.d, Date.now())
  running = job
  try {
    const o = await job
    record([o])
    await reload()
    return o
  } finally {
    running = null
    mark([arg.draftId], false)
  }
})

/**
 * Drafts of this object left by a dead link (revoked / expired), by an unknown
 * owner, or by a pre-v2 link that mixed objects are taken over by this link, so
 * they go out with the token of their own object (persona audit 5.3).
 */
async function adoptDrafts(owner: string, projectId: string, workerName: string | null): Promise<number> {
  await forgetDeadLinks(owner, projectId)
  const links = storedLinks('worker')
  const moves = snap.drafts.filter((d) => d.userId.startsWith('link:') && d.userId !== owner
    && draftOwnerFor(d.userId, d.projectId, links, { localId: owner, projectId, workerName }) === owner)
  if (!moves.length) return 0
  for (const d of moves) await draftStore().put(reOwned(d, owner))
  await reload()
  return moves.length
}

/** Links already asked on this page visit (one GET per old link, not one per render). */
const probed = new Set<string>()

/**
 * An old link of this object that still holds a token on this phone (the worker
 * never opened it after the owner revoked it, or it expired) keeps its photos
 * forever. Ask it once: if the API says it no longer works, forget its token, so
 * `draftOwnerFor` hands its drafts to the new link. A network error proves
 * nothing: the old link keeps its drafts. Sending again with the new link is
 * safe: the photos travel in the request, the server stores them under the new
 * link's folder and dedupes by `client_request_id` (= draftId, migration 015).
 */
async function forgetDeadLinks(owner: string, projectId: string): Promise<void> {
  const owners = snap.drafts.filter((d) => d.projectId === projectId && (isUnsent(d) || d.state === 'editing')).map((d) => d.userId)
  for (const l of linksToProbe(storedLinks('worker'), owners, { localId: owner, projectId })) {
    if (!l.token || probed.has(l.localId)) continue
    try {
      await fetchWorkerStages(l.token)
      probed.add(l.localId) // still works: keeps its photos
    } catch (err) {
      // only a definite answer counts; after a network error the next run asks again
      if (err instanceof LinkApiError && isDeadLinkCode(err.code)) { probed.add(l.localId); forgetLinkToken('worker', l.localId) }
    }
  }
}

/**
 * A draft moved to another link starts clean: the old link's error (often `auth`
 * for a revoked link) must not mark the new link dead (critic r3).
 */
function reOwned(d: Draft, owner: string): Draft {
  // only the error is reset; the state (stale, editing, queued) is kept, «unknown» becomes «queued»
  return { ...d, userId: owner, lastError: null, state: d.state === 'unknown' ? 'queued' : d.state }
}

/** Originals kept when the phone could not compress (photosRaw): compressed again right before sending. */
const compressRaw = (photos: Blob[]) => compressPhotos(photos)

/**
 * Drafts of this link on this phone, plus send/retry controls. `projectId` is
 * the link's object (null until the stages load): only drafts of that object are
 * sent with this token; drafts of another object wait for their own link.
 */
export function useLinkDrafts(
  token: string, owner: string, projectId: string | null, workerName: string | null = null, objectKnown = projectId !== null,
  /**
   * The server said the object is paused / completed (worker-link-stages, migration 014):
   * nothing is sent, no photo is uploaded; drafts wait on the phone (persona audit 5.5).
   */
  blocked: 'paused' | 'completed' | 'read_only' | 'dead' | null = null,
) {
  const s = useSyncExternalStore(subscribe, () => snap, () => snap)
  const transport = useMemo(() => workerLinkTransport(token, undefined, compressRaw), [token])
  useEffect(() => { if (!snap.loaded) void reload() }, [])
  useEffect(() => { requestPersistentStorage() }, [])
  // Adopt only once the server confirmed the object and the worker (not from the phone's memory);
  // what moved goes out right away, not at the first 15 s retry.
  useEffect(() => {
    if (!projectId || !objectKnown || !s.loaded) return
    void adoptDrafts(owner, projectId, workerName).then((moved) => {
      if (moved && !blocked && sendable(snap.drafts, owner, { projectId }).length) void flush(transport, owner, projectId)
    })
  }, [owner, projectId, workerName, objectKnown, s.loaded, blocked, transport])

  const own = useMemo(() => s.drafts.filter((d) => d.userId === owner && d.state !== 'sent'), [s.drafts, owner])
  /** This object's drafts (sent with this token). */
  // Object not known yet (old storage, offline): show every draft of this link, send none (critic r1).
  const mine = useMemo(() => (projectId === null ? own : own.filter((d) => d.projectId === projectId)), [own, projectId])
  /**
   * Photos of this phone for another object: never sent with this token. Own ones, and those of
   * a dead link (no token left) — otherwise they would wait unseen until that object's link opens.
   */
  const otherObject = useMemo(() => {
    if (projectId === null) return []
    const links = storedLinks('worker')
    return s.drafts.filter((d) => d.state !== 'sent' && d.projectId !== projectId && d.userId.startsWith('link:')
      && (d.userId === owner || !links.some((l) => l.localId === d.userId && l.token)))
  }, [s.drafts, owner, projectId])
  // Clock for the paused hold; moved on when a hold runs out (no Date.now() during render).
  const [now, setNow] = useState(() => Date.now())
  const pending = blocked ? 0 : sendable(mine, owner, { projectId, now }).length
  // Earliest end of a paused hold (absolute time), to re-check exactly then.
  const holdEnds = mine.filter((d) => pausedHold(d, now)).map((d) => (d.lastAttemptAt ?? now) + PAUSED_RETRY_MS)
  const holdEnd = holdEnds.length ? Math.min(...holdEnds) : null
  /**
   * Reports of this object left by a dead link of another person (shared phone,
   * or the owner re-issued the link under another name). Never adopted silently;
   * shown here so the worker can take them over or delete them (critic r2).
   */
  const foreign = useMemo(() => {
    if (!projectId || !objectKnown) return []
    const links = storedLinks('worker')
    return s.drafts.filter((d) => d.userId.startsWith('link:') && d.userId !== owner && d.projectId === projectId
      && d.state !== 'sent' && !links.some((l) => l.localId === d.userId && l.token))
      .map((d) => ({ draft: d, workerName: links.find((l) => l.localId === d.userId)?.workerName ?? null }))
  }, [s.drafts, owner, projectId, objectKnown])
  const takeOver = useCallback(async (d: Draft) => { await saveLinkDraft(reOwned(d, owner)) }, [owner])

  const sendNow = useCallback(async (d: Draft): Promise<SendOutcome> => {
    if (blocked) {
      // known pause / completion: keep the draft, do not upload its photos now
      // dead link: nothing goes out with it; the photos wait for a new link of this object
      const error = blocked === 'paused' ? 'project_paused' as const : blocked === 'dead' ? 'auth' as const
        : blocked === 'read_only' ? 'read_only' as const : 'project_completed' as const
      await saveLinkDraft({ ...d, lastError: error })
      return { draftId: d.draftId, result: 'failed', error }
    }
    return sendOne({ draftId: d.draftId, d, t: transport })
  }, [transport, blocked])
  const kick = useCallback(() => {
    if (blocked) return
    if (projectId && sendable(snap.drafts, owner, { projectId }).length) void flush(transport, owner, projectId)
  }, [transport, owner, projectId, blocked])

  // The object is back in work: send what waited, right away — drafts refused as «completed»
  // too (a permanent error otherwise needs a manual tap; critic B r1).
  const wasBlocked = useRef(blocked)
  useEffect(() => {
    const before = wasBlocked.current
    wasBlocked.current = blocked
    // After a reload the stages may answer before the phone's drafts are read: run again once they are.
    if (blocked || !projectId || !objectKnown || !s.loaded) return
    if (before && before !== 'dead') void flush(transport, owner, projectId, true)
    else kick()
  }, [blocked, projectId, objectKnown, s.loaded, kick, transport, owner])

  // Retry while the page is open: on `online`, focus, and 15 s / 30 s / 1 min / 2 min; stop after 30 min.
  const [stopped, setStopped] = useState(false)
  const [cycle, setCycle] = useState(0)
  useEffect(() => {
    if (!pending) return
    const onVisible = () => { if (document.visibilityState === 'visible') kick() }
    window.addEventListener('online', kick)
    window.addEventListener('focus', kick)
    document.addEventListener('visibilitychange', onVisible)
    // oxlint-disable-next-line react/set-state-in-effect
    setStopped(false)
    const started = Date.now()
    let step = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      const delay = nextRetryDelay(step, started, Date.now())
      if (delay === null) { setStopped(true); return }
      timer = setTimeout(() => { step += 1; kick(); schedule() }, delay)
    }
    schedule()
    return () => {
      window.removeEventListener('online', kick)
      window.removeEventListener('focus', kick)
      document.removeEventListener('visibilitychange', onVisible)
      if (timer) clearTimeout(timer)
    }
  }, [pending, kick, cycle])

  // A paused object's drafts wait PAUSED_RETRY_MS between tries; then they count as pending again.
  useEffect(() => {
    if (holdEnd === null) return
    // delay from the real clock: `now` may be old if the page has been open a long time
    const id = setTimeout(() => setNow(Date.now()), Math.max(1000, holdEnd - Date.now()))
    return () => clearTimeout(id)
  }, [holdEnd])

  /** «Отправить снова»: try now, paused drafts included. */
  const retryNow = useCallback(() => {
    setStopped(false)
    setCycle((c) => c + 1)
    if (projectId && !blocked) void flush(transport, owner, projectId, true)
  }, [transport, owner, projectId, blocked])

  return { drafts: mine, otherObject, foreign, takeOver, canSend: projectId !== null && !blocked, inFlight: s.inFlight, outcomes: s.outcomes, loaded: s.loaded, sendNow, retryNow, stopped: stopped && pending > 0 }
}

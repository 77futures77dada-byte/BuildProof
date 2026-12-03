import { describe, expect, it } from 'vitest'
import { flushQueue, manualRetryable, memoryStore, needsWorker, sendable } from './drafts'
import type { Draft } from './drafts'
import { deadLinkReason, draftOwnerFor, forgetLinkToken, isDeadLinkCode, linksToProbe, rememberLinkExpiry, rememberLinkProject, resolveLinkSession, storedLinks } from './linkSession'
import { linkDraftErrorKey, workerLinkTransport } from './linkTransport'
import type { FetchLike } from './linkTransport'

/**
 * A photo saved on the phone while its link was revoked must move to the new
 * link of the same object and go out once (persona audit 5.3, migration 015).
 * The fake server below follows api/worker-link-submit.ts + migration 015:
 * the storage path is built from the link that sends, `client_request_id`
 * dedupes across replacement links of one project, and the same id from
 * another project is a 409 `client_request_id_conflict`.
 */

const OLD = 'O'.repeat(43)
const NEW = 'N'.repeat(43)
const ALIEN = 'A'.repeat(43)
const STAGE = '00000000-0000-4000-8000-0000000000a1'
const DRAFT_ID = '00000000-0000-4000-8000-00000000d001'

interface FakeLink { id: string; projectId: string; dead: boolean }
interface FakeReport { id: string; projectId: string; clientRequestId: string; paths: string[] }

function fakeServer(links: Record<string, FakeLink>) {
  const reports: FakeReport[] = []
  const requests: { url: string; token: string; body: Record<string, unknown> | null }[] = []
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
  const f: FetchLike = async (url, init) => {
    const token = String((init?.headers as Record<string, string>)?.Authorization ?? '').replace('Bearer ', '')
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null
    requests.push({ url, token, body })
    const link = links[token]
    if (!link || link.dead) return reply(401, { error: 'invalid_worker_link' })
    if (url.startsWith('/api/worker-link-stages')) {
      return reply(200, { project_id: link.projectId, worker_name: 'Март', stages: [{ id: STAGE, name: 'Кровля', progress_percent: 40 }] })
    }
    if (url.startsWith('/api/worker-link-submit') && body) {
      const id = String(body.client_request_id)
      const existing = reports.find((r) => r.clientRequestId === id)
      if (existing) {
        if (existing.projectId !== link.projectId) return reply(409, { error: 'client_request_id_conflict' })
        return reply(200, { report_id: existing.id, status: 'pending', duplicate_request: true })
      }
      const photos = body.photos as unknown[]
      const report = { id: `r${reports.length + 1}`, projectId: link.projectId, clientRequestId: id, paths: photos.map((_, i) => `${link.projectId}/worker-links/${link.id}/${i}.jpg`) }
      reports.push(report)
      return reply(200, { report_id: report.id, status: 'pending', duplicate_request: false })
    }
    return reply(404, { error: 'not_found' })
  }
  return { f, reports, requests }
}

function draft(owner: string, p: Partial<Draft> = {}): Draft {
  return {
    draftId: DRAFT_ID, userId: owner, projectId: 'p1', stageId: STAGE, stageName: 'Кровля',
    seenPercent: 40, newPercent: 60, reason: null, photo: null, storagePath: '', state: 'queued', createdAt: 1,
    attempts: 0, lastAttemptAt: null, lastError: null, stalePercent: null,
    photos: [new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' })], takenAt: null, deviceTime: '2026-11-27T10:00:00.000Z', ...p,
  }
}

function mem() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } }
}

/** Two links of one object on one phone: the old one (revoked) owns a photo, the new one just opened. */
function phone() {
  const s = mem()
  const old = resolveLinkSession('worker', `#t=${OLD}`, s, 1)!
  rememberLinkProject('worker', old.localId, 'p1', 'Дом', 'Март', s)
  rememberLinkExpiry('worker', old.localId, '2027-01-01T00:00:00Z', s)
  const fresh = resolveLinkSession('worker', `#t=${NEW}`, s, 2)!
  rememberLinkProject('worker', fresh.localId, 'p1', 'Дом', 'Март', s)
  return { s, old, fresh }
}

describe('dead link reason', () => {
  const now = Date.parse('2026-12-02T10:00:00Z')
  it('an explicit API code wins', () => {
    expect(deadLinkReason('worker_link_expired', null, now)).toBe('expired')
    expect(deadLinkReason('worker_link_revoked', { projectId: null, expiresAt: null }, now)).toBe('revoked')
  })
  it('a link that never opened is «not found»', () => {
    expect(deadLinkReason('invalid_worker_link', { projectId: null, expiresAt: null }, now)).toBe('not_found')
    expect(deadLinkReason('invalid_worker_link', null, now)).toBe('not_found')
  })
  it('past the remembered end = expired, before it = revoked', () => {
    expect(deadLinkReason('invalid_worker_link', { projectId: 'p1', expiresAt: '2026-12-01T00:00:00Z' }, now)).toBe('expired')
    expect(deadLinkReason('invalid_worker_link', { projectId: 'p1', expiresAt: '2027-01-01T00:00:00Z' }, now)).toBe('revoked')
    expect(deadLinkReason(null, { projectId: 'p1', expiresAt: null }, now)).toBe('revoked')
  })
  it('knows which codes mean a dead link', () => {
    expect(isDeadLinkCode('invalid_worker_link')).toBe(true)
    expect(isDeadLinkCode('worker_link_revoked')).toBe(true)
    expect(isDeadLinkCode('network')).toBe(false)
    expect(isDeadLinkCode(null)).toBe(false)
  })
})

describe('queue while the link is revoked', () => {
  it('the photo stays on the phone and is not deleted; the next link sends it', async () => {
    const srv = fakeServer({ [OLD]: { id: 'wl-old', projectId: 'p1', dead: true } })
    const { old } = phone()
    const store = memoryStore([draft(old.localId)])
    const out = await flushQueue(store, workerLinkTransport(OLD, srv.f), old.localId, () => 10, { projectId: 'p1' })
    expect(out).toEqual([{ draftId: DRAFT_ID, result: 'failed', error: 'auth' }])
    const kept = (await store.all())[0]
    expect(kept.lastError).toBe('auth')
    expect(kept.photos).toHaveLength(1)
    expect(srv.reports).toHaveLength(0)
    expect(linkDraftErrorKey('auth')).toBe('linkPage.error.invalidLink')
  })
})

describe('move to the new link of the same object', () => {
  it('an old link still holding a token is probed; once forgotten, its photo moves and goes out under the new link', async () => {
    const srv = fakeServer({ [OLD]: { id: 'wl-old', projectId: 'p1', dead: true }, [NEW]: { id: 'wl-new', projectId: 'p1', dead: false } })
    const { s, old, fresh } = phone()
    // the old link was never reopened after the owner revoked it: it still has its token, so it keeps the photo
    expect(draftOwnerFor(old.localId, 'p1', storedLinks('worker', s), { localId: fresh.localId, projectId: 'p1', workerName: 'Март' })).toBe(old.localId)
    const probe = linksToProbe(storedLinks('worker', s), [old.localId], { localId: fresh.localId, projectId: 'p1' })
    expect(probe.map((l) => l.localId)).toEqual([old.localId])
    forgetLinkToken('worker', old.localId, s) // the probe answered invalid_worker_link
    const owner = draftOwnerFor(old.localId, 'p1', storedLinks('worker', s), { localId: fresh.localId, projectId: 'p1', workerName: 'Март' })
    expect(owner).toBe(fresh.localId)

    const store = memoryStore([{ ...draft(owner), lastError: null }])
    const out = await flushQueue(store, workerLinkTransport(NEW, srv.f), fresh.localId, () => 10, { projectId: 'p1' })
    expect(out).toEqual([{ draftId: DRAFT_ID, result: 'sent' }])
    expect(await store.all()).toEqual([])
    const submit = srv.requests.find((r) => r.url.includes('submit'))!
    expect(submit.token).toBe(NEW)
    expect(submit.body?.client_request_id).toBe(DRAFT_ID)
    // the server stores the photo under the new link's folder
    expect(srv.reports[0].paths[0].startsWith('p1/worker-links/wl-new/')).toBe(true)
  })

  it('a live old link of the same object is not probed twice and an unrelated link never', () => {
    const { s, old, fresh } = phone()
    expect(linksToProbe(storedLinks('worker', s), [], { localId: fresh.localId, projectId: 'p1' })).toEqual([])
    expect(linksToProbe(storedLinks('worker', s), [old.localId], { localId: fresh.localId, projectId: 'p2' })).toEqual([])
    forgetLinkToken('worker', old.localId, s)
    expect(linksToProbe(storedLinks('worker', s), [old.localId], { localId: fresh.localId, projectId: 'p1' })).toEqual([])
  })
})

describe('duplicate: sending again never makes a second report', () => {
  it('the old link created the report but the answer was lost; the new link gets the same report back', async () => {
    const links = { [OLD]: { id: 'wl-old', projectId: 'p1', dead: false }, [NEW]: { id: 'wl-new', projectId: 'p1', dead: false } }
    const srv = fakeServer(links)
    const { old, fresh } = phone()
    // first send reaches the server; the phone treats the answer as lost (state unknown)
    const first = memoryStore([draft(old.localId)])
    await flushQueue(first, workerLinkTransport(OLD, srv.f), old.localId, () => 10, { projectId: 'p1' })
    expect(srv.reports).toHaveLength(1)
    links[OLD].dead = true
    const store = memoryStore([draft(fresh.localId, { state: 'unknown', attempts: 1 })])
    const out = await flushQueue(store, workerLinkTransport(NEW, srv.f), fresh.localId, () => 20, { projectId: 'p1' })
    expect(out[0].result).toBe('sent')
    expect(srv.reports).toHaveLength(1)
    expect(await store.all()).toEqual([])
  })
})

describe('photo of another object', () => {
  it('is never sent with this link (queue filter)', () => {
    const d = draft('link:x', { projectId: 'p2' })
    expect(sendable([d], 'link:x', { projectId: 'p1' })).toEqual([])
  })
  it('a server conflict marks it «from another object»: kept, no retry, delete only', async () => {
    const srv = fakeServer({ [OLD]: { id: 'wl-a', projectId: 'p2', dead: false }, [ALIEN]: { id: 'wl-b', projectId: 'p1', dead: false } })
    await flushQueue(memoryStore([draft('link:a', { projectId: 'p2' })]), workerLinkTransport(OLD, srv.f), 'link:a', () => 1, { projectId: 'p2' })
    const store = memoryStore([draft('link:b')])
    const out = await flushQueue(store, workerLinkTransport(ALIEN, srv.f), 'link:b', () => 2, { projectId: 'p1' })
    expect(out).toEqual([{ draftId: DRAFT_ID, result: 'failed', error: 'other_project' }])
    const kept = (await store.all())[0]
    expect(kept.lastError).toBe('other_project')
    expect(needsWorker(kept)).toBe(true)
    expect(manualRetryable(kept)).toBe(false)
    expect(linkDraftErrorKey('other_project')).toBe('linkPage.error.otherProject')
    expect(srv.reports).toHaveLength(1)
  })
})

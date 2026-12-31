import { describe, expect, it } from 'vitest'
import type { Draft } from './drafts'
import { classifyLinkError, clientSummary, fetchWorkerReports, linkDraftErrorKey, linkLoadErrorKey, LinkApiError, returnNote, submitBodyFor, workerLinkTransport } from './linkTransport'
import type { FetchLike } from './linkTransport'

const TOKEN = 'T'.repeat(43)

function draft(p: Partial<Draft> = {}): Draft {
  return {
    draftId: '00000000-0000-4000-8000-000000000001', userId: 'link', projectId: 'p', stageId: 's1', stageName: 'Кровля',
    seenPercent: 40, newPercent: 50, reason: null, photo: null, storagePath: '', state: 'queued', createdAt: 0,
    attempts: 0, lastAttemptAt: null, lastError: null, stalePercent: null,
    photos: [new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' })], takenAt: null, deviceTime: '2026-11-27T10:00:00.000Z', ...p,
  }
}

function fake(status: number, body: unknown, seen: { url: string; init?: RequestInit }[] = []): FetchLike {
  return async (url, init) => { seen.push({ url, init }); return new Response(JSON.stringify(body), { status }) }
}

describe('error codes → draft errors and texts', () => {
  it('maps contract codes', () => {
    expect(classifyLinkError(new LinkApiError('invalid_worker_link', 401))).toBe('auth')
    expect(classifyLinkError(new LinkApiError('worker_link_rate_limit', 429))).toBe('rate_limit')
    expect(classifyLinkError(new LinkApiError('project_paused', 409))).toBe('project_paused')
    expect(linkDraftErrorKey('project_paused')).toBe('linkPage.error.projectPaused')
    expect(classifyLinkError(new LinkApiError('total_photo_size_exceeded', 413))).toBe('photo_invalid')
    expect(classifyLinkError(new LinkApiError('decrease_reason_required', 400))).toBe('comment_required')
    // QA 2027-01 R1-14: a 5xx is the server, not the phone's network
    expect(classifyLinkError(new LinkApiError('photo_upload_failed', 500))).toBe('server')
    expect(classifyLinkError(new LinkApiError('request_failed', 400))).toBe('other')
  })

  it('R3-13: project limit (409) and the platform 413 have their own reason and text', () => {
    expect(classifyLinkError(new LinkApiError('company_project_limit_exceeded', 409))).toBe('project_limit')
    expect(linkDraftErrorKey('project_limit')).toBe('linkPage.error.projectLimit')
    // Vercel answers 413 with plain text: call() turns it into http_413
    expect(classifyLinkError(new LinkApiError('http_413', 413))).toBe('too_large')
    expect(classifyLinkError(new LinkApiError('FUNCTION_PAYLOAD_TOO_LARGE', 413))).toBe('too_large')
    expect(linkDraftErrorKey('too_large')).toBe('linkPage.error.tooLarge')
    // our own 413 code about photo size keeps its photo text
    expect(classifyLinkError(new LinkApiError('total_photo_size_exceeded', 413))).toBe('photo_invalid')
  })
  it('invalid link → «ask the owner for a new one» text', () => {
    expect(linkDraftErrorKey('auth')).toBe('linkPage.error.invalidLink')
    expect(linkLoadErrorKey('invalid_worker_link')).toBe('linkPage.error.invalidLink')
    expect(linkLoadErrorKey('invalid_client_link')).toBe('linkPage.error.invalidLink')
    expect(linkDraftErrorKey('rate_limit')).toBe('linkPage.error.rateLimit')
    expect(linkDraftErrorKey(null)).toBeNull()
  })
})

describe('submit body and transport', () => {
  it('builds the contract body: client_request_id = draft id, reason code, base64 photos', async () => {
    const b = await submitBodyFor(draft({ seenPercent: 60, newPercent: 50 }), 50, 'rework')
    expect(b).toMatchObject({ stage_id: 's1', claimed_percent: 50, client_request_id: '00000000-0000-4000-8000-000000000001', decrease_reason: 'rework', taken_at: null, device_time: '2026-11-27T10:00:00.000Z' })
    expect(b.photos).toEqual([{ content_type: 'image/jpeg', base64: '/9j/' }])
    expect((await submitBodyFor(draft(), 50, 'Переделка')).decrease_reason).toBeNull()
  })
  it('sends the bearer token and throws the API code', async () => {
    const seen: { url: string; init?: RequestInit }[] = []
    const t = workerLinkTransport(TOKEN, fake(429, { error: 'worker_link_rate_limit' }, seen))
    await expect(t.submitDraft!(draft(), 50, null)).rejects.toMatchObject({ code: 'worker_link_rate_limit', status: 429 })
    expect(seen[0].url).toBe('/api/worker-link-submit')
    expect((seen[0].init!.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`)
  })
  it('currentPercent reads the stage list; network failure → network', async () => {
    const t = workerLinkTransport(TOKEN, fake(200, { project_id: 'p', worker_name: 'W', stages: [{ id: 's1', name: 'A', progress_percent: 70 }] }))
    expect(await t.currentPercent('s1')).toBe(70)
    const down = workerLinkTransport(TOKEN, async () => { throw new TypeError('Failed to fetch') })
    await expect(down.currentPercent('s1')).rejects.toMatchObject({ code: 'network' })
  })
  it('acceptedEarlier: only the same stage, percent and device time prove this very report', async () => {
    const row = { id: 'r', stage_id: 's1', claimed_percent: 50, status: 'accepted', created_at: '', taken_at: null, device_time: '2026-11-27T10:00:00+00:00', uploaded_at: null, photos: [] }
    const ask = (p: object) => workerLinkTransport(TOKEN, fake(200, { reports: [{ ...row, ...p }] })).acceptedEarlier!(draft())
    expect(await ask({})).toBe(true)
    expect(await ask({ device_time: '2026-11-27T10:00:01+00:00' })).toBe(false)
    expect(await ask({ device_time: null })).toBe(false)
    expect(await ask({ stage_id: 's2' })).toBe(false)
    expect(await ask({ claimed_percent: 40 })).toBe(false)
  })
  it('reports: bare photo paths become {path,url:null}', async () => {
    const r = await fetchWorkerReports(TOKEN, 20, fake(200, { reports: [{ id: 'r', stage_id: 's1', claimed_percent: 50, status: 'pending', created_at: '', taken_at: null, device_time: null, uploaded_at: null, photos: ['a/b.jpg'] }] }))
    expect(r[0].photos).toEqual([{ path: 'a/b.jpg', url: null }])
  })
})

describe('persona fixes B: new codes, return reason, client summary', () => {
  it('maps project_completed and photo_object_not_found', () => {
    expect(classifyLinkError(new LinkApiError('project_completed', 409))).toBe('project_completed')
    expect(classifyLinkError(new LinkApiError('photo_object_not_found', 400))).toBe('photo_missing')
    expect(linkDraftErrorKey('project_completed')).toBe('linkPage.error.projectCompleted')
  })
  it('shows the owner reason only for a returned report, never a service marker', () => {
    expect(returnNote({ status: 'rejected', review_note: ' Процент завышен ' })).toBe('Процент завышен')
    expect(returnNote({ status: 'confirmed', review_note: 'confirmed_without_stage_rollback' })).toBeNull()
    expect(returnNote({ status: 'rejected', review_note: 'confirmed_without_stage_rollback' })).toBeNull()
    expect(returnNote({ status: 'rejected', review_note: null })).toBeNull()
  })
  it('summarises the open stages: average % and the last confirmation', () => {
    const s = (p: number, d: string | null) => ({ stage_id: String(p), name: 'x', confirmed_percent: p, updated_at: d, photos: [] })
    expect(clientSummary([])).toBeNull()
    expect(clientSummary([s(100, '2026-11-18T10:00:00Z'), s(40, '2026-11-26T10:00:00+00:00'), s(15, null)]))
      .toEqual({ percent: 52, lastConfirmedAt: '2026-11-26T10:00:00+00:00' })
  })
})

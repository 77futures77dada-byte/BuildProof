// QA 2027-01 round 2, branch qa-fix-worker-send: R1-11 (timeout by body size), R1-14 (honest error
// codes, no fast retry of answers a retry cannot change), R1-36 (UUID without crypto.randomUUID).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { newDraftId, pausedHold, PAUSED_RETRY_MS } from './drafts'
import type { Draft } from './drafts'
import { answerMsFor, classifyLinkError, LinkApiError, linkDraftErrorKey } from './linkTransport'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('R1-36 report id', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('is a v4 UUID even without crypto.randomUUID (iOS < 15.4, plain http)', () => {
    vi.stubGlobal('crypto', { getRandomValues: (b: Uint8Array) => { for (let i = 0; i < b.length; i++) b[i] = (i * 37 + 11) & 255; return b } })
    expect(newDraftId()).toMatch(UUID)
  })
  it('is a v4 UUID without any crypto', () => {
    vi.stubGlobal('crypto', undefined)
    const a = newDraftId()
    expect(a).toMatch(UUID)
    expect(newDraftId()).not.toBe(a)
  })
})

describe('R1-11 answer time by body size', () => {
  it('is 20 s for a small request and grows with the body', () => {
    expect(answerMsFor(0)).toBe(20_000)
    // three photos ≈ 1.5 MB of base64: far more than 20 s on a weak 3G uplink
    expect(answerMsFor(1_500_000)).toBeGreaterThanOrEqual(90_000)
  })
  it('never waits more than 5 minutes', () => {
    expect(answerMsFor(100_000_000)).toBe(300_000)
  })
})

describe('R1-14 error codes', () => {
  it('a 5xx is the server, not the network, and has its own text', () => {
    expect(classifyLinkError(new LinkApiError('request_failed', 502))).toBe('server')
    expect(linkDraftErrorKey('server')).toBe('linkPage.error.server')
  })
  it('a full photo storage has its own text', () => {
    expect(classifyLinkError(new LinkApiError('storage_limit_exceeded', 403))).toBe('storage_full')
    expect(classifyLinkError(new LinkApiError('company_storage_limit_exceeded', 403))).toBe('storage_full')
    expect(linkDraftErrorKey('storage_full')).toBe('linkPage.error.storageFull')
  })
  it('a 429 without a code is the rate limit', () => {
    expect(classifyLinkError(new LinkApiError('http_429', 429))).toBe('rate_limit')
  })
  it('rate limit and full storage wait 10 minutes instead of re-uploading the photos every 15 s', () => {
    const d = { lastError: 'rate_limit', lastAttemptAt: 1_000 } as Draft
    expect(pausedHold(d, 1_000 + 15_000)).toBe(true)
    expect(pausedHold(d, 1_000 + PAUSED_RETRY_MS)).toBe(false)
    expect(pausedHold({ ...d, lastError: 'storage_full' }, 1_000 + 60_000)).toBe(true)
    expect(pausedHold({ ...d, lastError: 'network' }, 1_000 + 15_000)).toBe(false)
  })
})

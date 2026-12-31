import { describe, expect, it } from 'vitest'
import {
  needsWorker, sendable, shotTarget, singleFlight, manualRetryable, explainsOwnRetry,
  decideBeforeSend, effectiveSeenPercent, expireEditing, flushQueue, memoryStore, nextRetryDelay,
  overLimit, pausedHold, resolveStale, DRAFT_LIMIT, EDITING_TTL_MS, PAUSED_RETRY_MS,
} from './drafts'
import type { Draft, DraftError, DraftTransport } from './drafts'

let seq = 0
function draft(p: Partial<Draft> = {}): Draft {
  seq += 1
  const id = p.draftId ?? `d${seq}`
  return {
    draftId: id, userId: 'u1', projectId: 'p1', stageId: 's1', stageName: 'Кровля',
    seenPercent: 40, newPercent: 50, reason: null, photo: new Blob(['x']),
    storagePath: `p1/${p.stageId ?? 's1'}/${id}.jpg`, state: 'queued', createdAt: seq,
    attempts: 0, lastAttemptAt: null, lastError: null, stalePercent: null, ...p,
  }
}

class Fail extends Error {
  code: DraftError
  constructor(code: DraftError) { super(code); this.code = code }
}

function transport(percents: Record<string, number>, failFor: Record<string, DraftError> = {}) {
  const submitted: { stageId: string; percent: number; reason: string | null; paths: string[] }[] = []
  const t: DraftTransport = {
    async currentPercent(stageId) { return percents[stageId] ?? 0 },
    async upload(path) { const code = Object.entries(failFor).find(([k]) => path.includes(k))?.[1]; if (code) throw new Fail(code) },
    async reportIdForPath() { return null },
    async submit(stageId, percent, reason, paths) { submitted.push({ stageId, percent, reason, paths }) },
    classify(err) { return err instanceof Fail ? err.code : 'other' },
  }
  return { t, submitted }
}

describe('decideBeforeSend — decrease rule (residual Б4-М1)', () => {
  it('sends a decrease as is when the stage did not move', () => {
    expect(decideBeforeSend({ seenPercent: 60, newPercent: 50 }, 60)).toEqual({ kind: 'send', percent: 50 })
  })
  it('never changes a decrease automatically when the stage moved up', () => {
    expect(decideBeforeSend({ seenPercent: 60, newPercent: 50 }, 70)).toEqual({ kind: 'stale', percent: 70 })
  })
  it('never turns a decrease into «photo added» even if the stage is already lower', () => {
    expect(decideBeforeSend({ seenPercent: 60, newPercent: 50 }, 40)).toEqual({ kind: 'stale', percent: 40 })
    expect(decideBeforeSend({ seenPercent: 60, newPercent: 50 }, 50)).toEqual({ kind: 'stale', percent: 50 })
  })
  it('increase: stage already at/above the claim → photo with current %', () => {
    expect(decideBeforeSend({ seenPercent: 40, newPercent: 50 }, 50)).toEqual({ kind: 'stageAhead', percent: 50 })
    expect(decideBeforeSend({ seenPercent: 40, newPercent: 50 }, 80)).toEqual({ kind: 'stageAhead', percent: 80 })
  })
  it('increase: stage moved but still below the claim → manual choice', () => {
    expect(decideBeforeSend({ seenPercent: 40, newPercent: 60 }, 50)).toEqual({ kind: 'stale', percent: 50 })
  })
  it('increase over the own earlier claim goes out while that claim waits for the owner (stage not moved)', () => {
    // offline: 60 → 95, then 95 → 100; the first waits for the owner, so the stage is still at 60
    expect(decideBeforeSend({ seenPercent: 95, newPercent: 100, stagePercent: 60 }, 60)).toEqual({ kind: 'send', percent: 100 })
    // somebody moved the stage: the worker decides
    expect(decideBeforeSend({ seenPercent: 95, newPercent: 100, stagePercent: 60 }, 70)).toEqual({ kind: 'stale', percent: 70 })
    // a decrease is never sent on its own, wherever the stage is
    expect(decideBeforeSend({ seenPercent: 95, newPercent: 90, stagePercent: 60 }, 60)).toEqual({ kind: 'stale', percent: 60 })
  })
  it('photo only never goes stale', () => {
    expect(decideBeforeSend({ seenPercent: 40, newPercent: 40 }, 90)).toEqual({ kind: 'send', percent: 90 })
  })
})

describe('flushQueue — independent drafts (residual Б4-М2)', () => {
  it('a stuck draft does not block the others; each keeps its own reason', async () => {
    const a = draft({ draftId: 'stuck', stageId: 's1' })
    const b = draft({ draftId: 'ok', stageId: 's2', seenPercent: 10, newPercent: 20 })
    const c = draft({ draftId: 'dec', stageId: 's3', seenPercent: 60, newPercent: 50, reason: 'Переделка' })
    const store = memoryStore([a, b, c])
    const { t, submitted } = transport({ s1: 40, s2: 10, s3: 60 }, { stuck: 'network' })
    const out = await flushQueue(store, t, 'u1', () => 1000)
    expect(out.map((o) => o.result)).toEqual(['failed', 'sent', 'sent'])
    expect(submitted).toEqual([
      { stageId: 's2', percent: 20, reason: null, paths: ['p1/s2/ok.jpg'] },
      { stageId: 's3', percent: 50, reason: 'Переделка', paths: ['p1/s3/dec.jpg'] },
    ])
    const left = await store.all()
    expect(left).toHaveLength(1)
    expect(left[0]).toMatchObject({ draftId: 'stuck', state: 'queued', lastError: 'network', attempts: 1, lastAttemptAt: 1000 })
  })

  it('a stale draft waits for the worker and the next one still goes', async () => {
    const dec = draft({ draftId: 'dec', seenPercent: 60, newPercent: 50, reason: 'Снос' })
    const next = draft({ draftId: 'n', stageId: 's2', seenPercent: 0, newPercent: 10 })
    const store = memoryStore([dec, next])
    const { t, submitted } = transport({ s1: 70, s2: 0 })
    const out = await flushQueue(store, t, 'u1')
    expect(out[0]).toEqual({ draftId: 'dec', result: 'stale', percent: 70 })
    expect(submitted).toHaveLength(1)
    expect(store.rows.get('dec')).toMatchObject({ state: 'stale', stalePercent: 70, newPercent: 50, reason: 'Снос' })
    // a second flush does not touch the stale draft
    expect(await flushQueue(store, t, 'u1')).toEqual([])
  })

  it('timeout → unknown; next try checks the photo first and reports «дошло раньше»', async () => {
    const d = draft({ draftId: 'x' })
    const store = memoryStore([d])
    const { t } = transport({ s1: 40 }, { x: 'timeout' })
    await flushQueue(store, t, 'u1')
    expect(store.rows.get('x')?.state).toBe('unknown')
    const t2: DraftTransport = { ...t, reportIdForPath: async () => 'r1' }
    expect(await flushQueue(store, t2, 'u1')).toEqual([{ draftId: 'x', result: 'sentEarlier' }])
    expect(store.rows.size).toBe(0)
  })

  it('only own drafts are sent; auth failure stops the loop but keeps drafts', async () => {
    const mine1 = draft({ draftId: 'm1' })
    const mine2 = draft({ draftId: 'm2', stageId: 's2' })
    const other = draft({ draftId: 'o', userId: 'u2' })
    const store = memoryStore([mine1, mine2, other])
    const { t } = transport({ s1: 40, s2: 40 }, { m1: 'auth' })
    const out = await flushQueue(store, t, 'u1')
    expect(out).toEqual([{ draftId: 'm1', result: 'failed', error: 'auth' }])
    expect(store.rows.size).toBe(3)
  })

  it('increase already reached sends the photo with the current %', async () => {
    const store = memoryStore([draft({ draftId: 'a', seenPercent: 40, newPercent: 50 })])
    const { t, submitted } = transport({ s1: 60 })
    expect(await flushQueue(store, t, 'u1')).toEqual([{ draftId: 'a', result: 'stageAhead', percent: 60 }])
    expect(submitted[0]).toMatchObject({ percent: 60, reason: null })
  })
})

describe('helpers', () => {
  it('resolveStale re-bases on the current % and keeps the reason only for a decrease', () => {
    const d = draft({ state: 'stale', seenPercent: 60, newPercent: 50, reason: 'Снос', stalePercent: 70 })
    expect(resolveStale(d, 60, 'Снос')).toMatchObject({ seenPercent: 70, newPercent: 60, reason: 'Снос', state: 'queued', stalePercent: null })
    expect(resolveStale(d, 80, 'Снос')).toMatchObject({ newPercent: 80, reason: null })
  })
  it('«было» counts own unsent drafts', () => {
    const ds = [draft({ newPercent: 50, createdAt: 1 }), draft({ newPercent: 60, createdAt: 2 }), draft({ userId: 'u2', newPercent: 90, createdAt: 3 })]
    expect(effectiveSeenPercent(ds, 'u1', 's1', 40)).toBe(60)
    expect(effectiveSeenPercent([], 'u1', 's1', 40)).toBe(40)
  })
  it('limit applies only offline and counts own unsent', () => {
    const ds = Array.from({ length: DRAFT_LIMIT }, () => draft())
    expect(overLimit(ds, 'u1', false)).toBe(true)
    expect(overLimit(ds, 'u1', true)).toBe(false)
    expect(overLimit(ds, 'u2', false)).toBe(false)
  })
  it('editing older than 24 h becomes queued', () => {
    const old = draft({ state: 'editing', createdAt: 0 })
    const fresh = draft({ state: 'editing', createdAt: EDITING_TTL_MS })
    expect(expireEditing([old, fresh], EDITING_TTL_MS + 1).map((d) => [d.draftId, d.state])).toEqual([[old.draftId, 'queued']])
  })
  it('retry backoff 15/30/60/120 s, stop after 30 min', () => {
    expect([0, 1, 2, 3, 9].map((s) => nextRetryDelay(s, 0, 0))).toEqual([15_000, 30_000, 60_000, 120_000, 120_000])
    expect(nextRetryDelay(0, 0, 30 * 60 * 1000)).toBeNull()
  })
})

describe('stage-5 critic fixes', () => {
  it('double tap: singleFlight sends a draft once while the first send runs', async () => {
    const d = draft({ draftId: 'dbl' })
    const store = memoryStore([d])
    const { t, submitted } = transport({ s1: 40 })
    const { sendDraft } = await import('./drafts')
    const send = singleFlight((x: Draft) => sendDraft(store, t, x, 1))
    const [a, b] = await Promise.all([send(d), send(d)])
    expect(a).toBe(b)
    expect(submitted).toHaveLength(1)
  })

  it('cancelled retake: a new shot never targets an old draft', () => {
    const old = draft({ draftId: 'old', state: 'editing' })
    expect(shotTarget({ kind: 'new' }, [old])).toBeNull()
    expect(shotTarget(null, [old])).toBeNull()
    expect(shotTarget({ kind: 'retake', draftId: 'old' }, [old])).toBe(old)
  })

  it('a draft with an error a retry cannot fix is not retried and waits for the worker', async () => {
    const bad = draft({ draftId: 'bad', lastError: 'forbidden', attempts: 1 })
    const net = draft({ draftId: 'net', stageId: 's2', lastError: 'network', attempts: 1 })
    expect(needsWorker(bad)).toBe(true)
    expect(needsWorker(net)).toBe(false)
    expect(sendable([bad, net], 'u1').map((d) => d.draftId)).toEqual(['net'])
    const store = memoryStore([bad, net])
    const { t, submitted } = transport({ s1: 40, s2: 40 })
    await flushQueue(store, t, 'u1')
    expect(submitted.map((x) => x.stageId)).toEqual(['s2'])
    expect(store.rows.has('bad')).toBe(true)
  })
})

describe('second transport: one-shot submitDraft (worker link)', () => {
  it('sends the whole draft once, skips upload and path lookup, removes it after', async () => {
    const d = draft({ draftId: 'wl1', userId: 'link-a', photo: null, photos: [new Blob(['a']), new Blob(['b'])], attempts: 2, newPercent: 60 })
    const store = memoryStore([d])
    const calls: { id: string; percent: number; reason: string | null }[] = []
    let lookups = 0
    let uploads = 0
    const t: DraftTransport = {
      async currentPercent() { return 40 },
      async upload() { uploads += 1 },
      async reportIdForPath() { lookups += 1; return 'r-old' },
      async submit() { throw new Error('must not be called') },
      classify() { return 'other' },
      async submitDraft(x, percent, reason) { calls.push({ id: x.draftId, percent, reason }) },
    }
    const out = await flushQueue(store, t, 'link-a')
    expect(out).toEqual([{ draftId: 'wl1', result: 'sent' }])
    expect(calls).toEqual([{ id: 'wl1', percent: 60, reason: null }])
    expect(lookups + uploads).toBe(0)
    expect(store.rows.has('wl1')).toBe(false)
  })

  it('keeps the draft and its error when submitDraft fails; decrease keeps its reason code', async () => {
    const d = draft({ draftId: 'wl2', userId: 'link-a', seenPercent: 60, newPercent: 50, reason: 'rework' })
    const store = memoryStore([d])
    const reasons: (string | null)[] = []
    const t: DraftTransport = {
      async currentPercent() { return 60 },
      async upload() {}, async reportIdForPath() { return null }, async submit() {},
      classify(err) { return err instanceof Fail ? err.code : 'other' },
      async submitDraft(_x, _p, reason) { reasons.push(reason); throw new Fail('rate_limit') },
    }
    const out = await flushQueue(store, t, 'link-a')
    expect(reasons).toEqual(['rework'])
    expect(out[0]).toEqual({ draftId: 'wl2', result: 'failed', error: 'rate_limit' })
    expect(store.rows.get('wl2')?.state).toBe('queued')
    expect(needsWorker(store.rows.get('wl2')!)).toBe(false)
  })

  it('a decrease the server already took (its answer was lost) is sent, not stale; without proof it stays', async () => {
    const d = draft({ draftId: 'wl3', userId: 'link-a', seenPercent: 60, newPercent: 50, reason: 'rework', attempts: 1, lastError: 'network' })
    let posts = 0
    const t = (stage: number, taken: boolean): DraftTransport => ({
      async currentPercent() { return stage },
      async upload() {}, async reportIdForPath() { return null }, async submit() {},
      classify() { return 'other' },
      async submitDraft() { posts += 1 },
      async acceptedEarlier() { return taken },
    })
    const lost = memoryStore([d])
    expect(await flushQueue(lost, t(50, true), 'link-a')).toEqual([{ draftId: 'wl3', result: 'sentEarlier' }])
    expect(lost.rows.size).toBe(0)
    // somebody else set 50%: the photo never left the phone
    const other = memoryStore([d])
    expect(await flushQueue(other, t(50, false), 'link-a')).toEqual([{ draftId: 'wl3', result: 'stale', percent: 50 }])
    expect(other.rows.get('wl3')?.state).toBe('stale')
    // the stage is at another percent: the worker decides, as before
    expect(await flushQueue(memoryStore([d]), t(40, true), 'link-a')).toEqual([{ draftId: 'wl3', result: 'stale', percent: 40 }])
    expect(posts).toBe(0)
  })

  it('link-page drafts are told apart from other accounts', async () => {
    const { isLinkDraft } = await import('./drafts')
    expect(isLinkDraft(draft({ userId: 'link:abc' }))).toBe(true)
    expect(isLinkDraft(draft({ userId: 'u2' }))).toBe(false)
  })

  it('a rejected photo waits for the worker', () => {
    expect(needsWorker(draft({ lastError: 'photo_invalid' }))).toBe(true)
  })
})

describe('persona audit 5.5 / 5.6: read-only firm, paused object, one object per link', () => {
  it('read-only is not retried and stops the flush (every draft would be refused)', async () => {
    const a = draft({ draftId: 'ra' })
    const b = draft({ draftId: 'rb', stageId: 's2' })
    const store = memoryStore([a, b])
    const { t, submitted } = transport({ s1: 40, s2: 40 }, { ra: 'read_only' })
    const out = await flushQueue(store, t, 'u1')
    expect(out).toEqual([{ draftId: 'ra', result: 'failed', error: 'read_only' }])
    expect(submitted).toEqual([])
    expect(needsWorker(store.rows.get('ra')!)).toBe(true)
    // after the owner extends access: «Отправить снова» (force) sends it
    expect(sendable([store.rows.get('ra')!], 'u1')).toEqual([])
    expect(sendable([store.rows.get('ra')!], 'u1', { force: true }).map((d) => d.draftId)).toEqual(['ra'])
    const ok = transport({ s1: 40, s2: 40 })
    expect((await flushQueue(store, ok.t, 'u1', Date.now, { force: true })).map((o) => o.result)).toEqual(['sent', 'sent'])
  })
  it('one «paused» answer: the other drafts of that object are not uploaded in the same pass', async () => {
    const a = draft({ draftId: 'pa' })
    const b = draft({ draftId: 'pb', stageId: 's2' })
    const c = draft({ draftId: 'pc', projectId: 'p2', stageId: 's3', storagePath: 'p2/s3/pc.jpg' })
    const store = memoryStore([a, b, c])
    const { t, submitted } = transport({ s1: 40, s2: 40, s3: 40 }, { pa: 'project_paused' })
    const out = await flushQueue(store, t, 'u1')
    expect(out.map((o) => o.draftId)).toEqual(['pa', 'pc'])
    expect(submitted.map((x) => x.stageId)).toEqual(['s3'])
  })
  it('a paused draft waits PAUSED_RETRY_MS, unless the worker presses «Отправить снова»', () => {
    const d = draft({ lastError: 'project_paused', lastAttemptAt: 1000 })
    expect(pausedHold(d, 1000 + PAUSED_RETRY_MS - 1)).toBe(true)
    expect(sendable([d], 'u1', { now: 1000 + 60_000 })).toEqual([])
    expect(sendable([d], 'u1', { now: 1000 + 60_000, force: true })).toHaveLength(1)
    expect(sendable([d], 'u1', { now: 1000 + PAUSED_RETRY_MS })).toHaveLength(1)
  })
  it('with a link object, only the drafts of that object are sendable; unknown object → none', () => {
    const a = draft({ projectId: 'p1' })
    const b = draft({ projectId: 'p2' })
    expect(sendable([a, b], 'u1', { projectId: 'p2' })).toEqual([b])
    expect(sendable([a, b], 'u1', { projectId: null })).toEqual([])
    expect(sendable([a, b], 'u1')).toHaveLength(2)
  })
})

describe('R3-13: project limit and too-large reports are not retried on their own', () => {
  it('project_limit waits for the worker, «Отправить снова» stays; too_large has no retry at all', async () => {
    const limit = draft({ lastError: 'project_limit' })
    const big = draft({ lastError: 'too_large' })
    expect(needsWorker(limit)).toBe(true)
    expect(manualRetryable(limit)).toBe(true)
    expect(needsWorker(big)).toBe(true)
    expect(manualRetryable(big)).toBe(false)
    expect(explainsOwnRetry(draft({ lastError: 'rate_limit' }))).toBe(true)
    expect(explainsOwnRetry(draft({ lastError: 'server' }))).toBe(false)
  })
})

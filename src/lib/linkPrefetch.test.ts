import { afterEach, describe, expect, it, vi } from 'vitest'
import { peekLinkToken, resolveLinkSession } from './linkSession'
import { fetchWorkerStages, prefetchWorkerStages } from './linkTransport'

const TOKEN = 'tokenFromTheLink_0123456789abcdefghijklmnop'

function memory() {
  const data = new Map<string, string>()
  let writes = 0
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { writes += 1; data.set(k, v) },
    removeItem: (k: string) => { data.delete(k) },
    writes: () => writes,
  }
}

afterEach(() => { vi.unstubAllGlobals() })

describe('peekLinkToken (QA R1-37: start /w before the page loads)', () => {
  it('reads the token from the fragment index.html kept, and changes nothing', () => {
    vi.stubGlobal('window', { __bpLinkHash: `#t=${TOKEN}`, location: { hash: '' } })
    const store = memory()
    expect(peekLinkToken('worker', store)).toBe(TOKEN)
    expect(store.writes()).toBe(0)
  })
  it('without a fragment, the same link the page would open', () => {
    const store = memory()
    resolveLinkSession('worker', `#t=${TOKEN}`, store)
    vi.stubGlobal('window', { location: { hash: '' } })
    expect(peekLinkToken('worker', store)).toBe(resolveLinkSession('worker', '', store)?.token)
    expect(peekLinkToken('worker', store)).toBe(TOKEN)
  })
  it('no link on this phone: nothing to start', () => {
    vi.stubGlobal('window', { location: { hash: '' } })
    expect(peekLinkToken('worker', memory())).toBeNull()
  })
})

describe('prefetchWorkerStages', () => {
  it('the page takes the early answer once, for the same token; later loads ask again', async () => {
    const answers = [{ stages: ['early'] }, { stages: ['later'] }]
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(answers.shift()), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    prefetchWorkerStages(TOKEN)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(await fetchWorkerStages(TOKEN)).toEqual({ stages: ['early'] })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(await fetchWorkerStages(TOKEN)).toEqual({ stages: ['later'] })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('another token does not get the early answer', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ stages: [] }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    prefetchWorkerStages(TOKEN)
    await fetchWorkerStages('anotherToken_0123456789abcdefghijklmnopqrs')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

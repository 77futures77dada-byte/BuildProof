import { beforeEach, describe, expect, it, vi } from 'vitest'

type Session = { access_token: string; expires_at?: number }
const auth = vi.hoisted(() => ({
  session: null as Session | null,
  refreshTo: null as Session | null,
  refreshCalls: 0,
}))

vi.mock('./supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: auth.session } }),
      refreshSession: async () => {
        auth.refreshCalls += 1
        if (auth.refreshTo) auth.session = auth.refreshTo
        return { data: { session: auth.refreshTo } }
      },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  },
}))

const { freshAccessToken, withAccessToken } = await import('./authToken')

const NOW = Date.parse('2027-01-10T09:00:00Z')
const inSeconds = (s: number) => Math.floor(NOW / 1000) + s

beforeEach(() => {
  auth.session = null
  auth.refreshTo = null
  auth.refreshCalls = 0
})

describe('freshAccessToken', () => {
  it('returns null when signed out', async () => {
    expect(await freshAccessToken(NOW)).toBeNull()
  })
  it('uses the current token while it has more than a minute left', async () => {
    auth.session = { access_token: 'T1', expires_at: inSeconds(600) }
    expect(await freshAccessToken(NOW)).toBe('T1')
    expect(auth.refreshCalls).toBe(0)
  })
  it('refreshes a token that expires within a minute', async () => {
    auth.session = { access_token: 'T1', expires_at: inSeconds(30) }
    auth.refreshTo = { access_token: 'T2', expires_at: inSeconds(3600) }
    expect(await freshAccessToken(NOW)).toBe('T2')
  })
})

describe('withAccessToken', () => {
  it('sends with the token current at send time, not an earlier one', async () => {
    auth.session = { access_token: 'T1', expires_at: inSeconds(3600) }
    const seen: (string | null)[] = []
    const send = async (t: string | null) => { seen.push(t); return new Response('{}', { status: 200 }) }
    await withAccessToken(send)
    auth.session = { access_token: 'T2', expires_at: inSeconds(7200) } // background refresh happened
    await withAccessToken(send)
    expect(seen).toEqual(['T1', 'T2'])
  })
  it('on 401 refreshes the session and sends once more with the new token', async () => {
    auth.session = { access_token: 'T1', expires_at: inSeconds(3600) }
    auth.refreshTo = { access_token: 'T2', expires_at: inSeconds(7200) }
    const seen: (string | null)[] = []
    const res = await withAccessToken(async (t) => { seen.push(t); return new Response('{}', { status: t === 'T1' ? 401 : 200 }) })
    expect(seen).toEqual(['T1', 'T2'])
    expect(res.status).toBe(200)
  })
  it('gives the 401 back when the refresh fails (signed out), without a second send', async () => {
    auth.session = { access_token: 'T1', expires_at: inSeconds(3600) }
    let sends = 0
    const res = await withAccessToken(async () => { sends += 1; return new Response('{}', { status: 401 }) })
    expect(res.status).toBe(401)
    expect(sends).toBe(1)
  })
})

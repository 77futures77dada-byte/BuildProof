import { supabase } from './supabaseClient'

/**
 * Access tokens for our own fetch() calls (RPC over fetch, /api/*).
 *
 * supabase-js refreshes the session in the background, but a token copied once into a ref
 * or a variable goes stale after an hour (QA 2027-01 R1-7: «Kinnita» in /review sent the
 * token read at mount and failed for good). Read the token per request instead, and retry
 * once with a refreshed session when the server still answers 401.
 */

/** Refresh when the token has less than this left, so it cannot expire in flight. */
const EXPIRY_MARGIN_MS = 60_000

let latest: string | null = null
// Kept current by every sign-in / refresh, for the synchronous keepalive path on pagehide.
if (typeof supabase.auth.onAuthStateChange === 'function') {
  supabase.auth.onAuthStateChange((_event, session) => { latest = session?.access_token ?? null })
}

/** Last known access token, without waiting. Only for `keepalive` sends while the page is closing. */
export function latestAccessToken(): string | null {
  return latest
}

async function refreshed(): Promise<string | null> {
  const { data } = await supabase.auth.refreshSession()
  latest = data.session?.access_token ?? latest
  return data.session?.access_token ?? null
}

/** Current access token, refreshed first when it expires within a minute. Null when signed out. */
export async function freshAccessToken(now = Date.now()): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  const session = data.session
  if (!session) return null
  if (session.expires_at && session.expires_at * 1000 - now < EXPIRY_MARGIN_MS) {
    return (await refreshed()) ?? session.access_token
  }
  latest = session.access_token
  return session.access_token
}

/**
 * Runs `send` with a fresh token; on 401 refreshes the session and sends once more.
 * `send` gets null when nobody is signed in.
 */
export async function withAccessToken(send: (token: string | null) => Promise<Response>): Promise<Response> {
  const res = await send(await freshAccessToken())
  if (res.status !== 401) return res
  const token = await refreshed()
  return token ? send(token) : res
}

/**
 * Whether this browser keeps a BuildProof session, without loading Supabase on the landing
 * (the landing chunk stays free of it). supabase-js stores the session under
 * `sb-<project ref>-auth-token`. An expired access token still counts: the app refreshes it,
 * and a dead session ends on the sign-in screen anyway.
 */
export function hasStoredSession(url: string | undefined = import.meta.env.VITE_SUPABASE_URL, storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  if (!url || !storage) return false
  try {
    const ref = new URL(url).hostname.split('.')[0]
    const raw = storage.getItem(`sb-${ref}-auth-token`)
    if (!raw) return false
    const session = JSON.parse(raw) as { access_token?: unknown; refresh_token?: unknown } | null
    return typeof session?.refresh_token === 'string' || typeof session?.access_token === 'string'
  } catch {
    return false
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

import { useEffect, useSyncExternalStore } from 'react'
import { useAuth } from './useAuth'
import { fetchBillingStatus, fetchCanWrite, fetchStorageUsage } from '../lib/account'
import type { BillingStatus, StorageUsage } from '../lib/account'

/**
 * Firm account state for the signed-in person, fetched once per session and
 * shared by every screen (one request, not one per banner). `canWrite` for all
 * roles; `billing` and `storage` for the owner only. `null` = unknown.
 */
export interface AccountState {
  loaded: boolean
  canWrite: boolean | null
  billing: BillingStatus | null
  storage: StorageUsage | null
}

let state: AccountState = { loaded: false, canWrite: null, billing: null, storage: null }
let forUser: string | null = null
let inflight: Promise<void> | null = null
/** The server answered company_read_only in this session: wins over an older «can write». */
let forcedReadOnly = false
let loadedAt = 0
const STALE_MS = 10 * 60 * 1000
const listeners = new Set<() => void>()
const emit = (next: AccountState) => { state = next; for (const l of listeners) l() }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

function load(userId: string, owner: boolean): Promise<void> {
  forUser = userId
  inflight = Promise.all([
    fetchCanWrite(),
    owner ? fetchBillingStatus() : Promise.resolve(null),
    owner ? fetchStorageUsage() : Promise.resolve(null),
  ]).then(([canWrite, billing, storage]) => {
    if (forUser !== userId) return
    // the owner's billing state is the more precise answer when the RPC knows it
    const write = forcedReadOnly ? false : billing ? billing.status !== 'read_only' : canWrite
    // a fresh «can write» after a read-only answer = the owner paid: lift the flag
    if (forcedReadOnly && (canWrite === true || billing?.status === 'active' || billing?.status === 'trial')) forcedReadOnly = false
    loadedAt = Date.now()
    emit({ loaded: true, canWrite: forcedReadOnly ? false : write, billing, storage })
  }).finally(() => { inflight = null })
  return inflight
}

/** Fetch again (after a status change or an «only read» answer from the server). */
export function refreshAccount(userId: string, owner: boolean): Promise<void> {
  return load(userId, owner)
}

/** Mark the firm read-only right away when the server answered `company_read_only`. */
export function markReadOnly(): void {
  forcedReadOnly = true
  if (state.canWrite !== false) emit({ ...state, loaded: true, canWrite: false })
}

export function useAccount(): AccountState {
  const { profile } = useAuth()
  const snap = useSyncExternalStore(subscribe, () => state, () => state)
  const userId = profile?.id ?? null
  const owner = profile?.role === 'gc'
  useEffect(() => {
    if (!userId || !profile?.company_id) return
    if (forUser === userId && (state.loaded || inflight)) return
    forcedReadOnly = false
    emit({ loaded: false, canWrite: null, billing: null, storage: null })
    void load(userId, owner)
  }, [userId, owner, profile?.company_id])

  // Trial end or payment during a long session: look again on return, at most every 10 min.
  useEffect(() => {
    if (!userId) return
    const again = () => {
      if (document.visibilityState === 'visible' && !inflight && Date.now() - loadedAt > STALE_MS) void load(userId, owner)
    }
    window.addEventListener('focus', again)
    document.addEventListener('visibilitychange', again)
    return () => { window.removeEventListener('focus', again); document.removeEventListener('visibilitychange', again) }
  }, [userId, owner])
  return forUser === userId ? snap : { loaded: false, canWrite: null, billing: null, storage: null }
}

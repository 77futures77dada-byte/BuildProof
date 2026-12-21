import { supabase } from './supabaseClient'
import { freshAccessToken, withAccessToken } from './authToken'

/**
 * Firm account state (migrations 011, 014; docs/contracts/billing.md).
 * - `current_company_can_write()` — any signed-in role: false = trial over, read-only.
 * - `billing_account_status()` — owner only: trial / active / read_only, days left.
 * - `GET /api/company-storage` — owner only: photo bytes and active objects.
 * Every call is best effort: a failure means «unknown», never a fake value.
 */

export type BillingState = 'trial' | 'active' | 'read_only'

export interface BillingStatus {
  status: BillingState
  daysRemaining: number
  trialEndsAt: string | null
  objectLimit: number
}

export interface StorageUsage {
  usedBytes: number
  maxBytes: number
  activeProjects: number
  maxActiveProjects: number
}

export async function fetchCanWrite(): Promise<boolean | null> {
  const { data, error } = await supabase.rpc('current_company_can_write')
  if (error || typeof data !== 'boolean') return null
  return data
}

export async function fetchBillingStatus(): Promise<BillingStatus | null> {
  const { data, error } = await supabase.rpc('billing_account_status')
  if (error || !data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const status = d.status
  if (status !== 'trial' && status !== 'active' && status !== 'read_only') return null
  return {
    status,
    daysRemaining: typeof d.days_remaining === 'number' ? d.days_remaining : 0,
    trialEndsAt: typeof d.trial_ends_at === 'string' ? d.trial_ends_at : null,
    objectLimit: typeof d.object_limit === 'number' ? d.object_limit : 10,
  }
}

export async function fetchStorageUsage(): Promise<StorageUsage | null> {
  if (!(await freshAccessToken())) return null
  try {
    const res = await withAccessToken((token) => fetch('/api/company-storage', { headers: { Authorization: `Bearer ${token ?? ''}` } }))
    if (!res.ok) return null
    const d = (await res.json()) as Record<string, unknown>
    if (typeof d.used_bytes !== 'number') return null
    return {
      usedBytes: d.used_bytes,
      maxBytes: typeof d.max_bytes === 'number' ? d.max_bytes : 50 * 1024 ** 3,
      activeProjects: typeof d.active_projects === 'number' ? d.active_projects : 0,
      maxActiveProjects: typeof d.max_active_projects === 'number' ? d.max_active_projects : 10,
    }
  } catch {
    return null
  }
}

export { ACCOUNT_ERRORS, accountErrorKey, accountErrorOf } from './accountErrors'
export type { AccountError } from './accountErrors'

/** Bytes → «12,3» GB in the page language (1 GB = 1024³ bytes, the same unit as the 50 GB limit). */
export function formatGb(bytes: number, lang: string): string {
  const gb = bytes / 1024 ** 3
  return new Intl.NumberFormat(lang, { maximumFractionDigits: gb < 10 ? 1 : 0 }).format(gb)
}

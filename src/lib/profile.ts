import type { Profile } from '../types'

/**
 * A profile is "configured" only when an administrator has finished setting it
 * up: the row exists, it has a role, and — for a general contractor — it is
 * linked to a company. Until then the user is signed in but can't be routed
 * anywhere useful, so we show the "profile not configured" screen instead.
 */
export function isProfileConfigured(profile: Profile | null): profile is Profile {
  if (!profile) return false
  if (!['gc', 'foreman', 'worker'].includes(profile.role)) return false
  if (profile.role === 'gc' && !profile.company_id) return false
  return true
}

/**
 * Owner decision 5 (QA 2027-01 R1-6): client accounts are retired. A legacy
 * client profile, when the row is still readable, gets the «account closed»
 * screen, never «company not configured» (R3-1).
 */
export function isRetiredClient(profile: Profile | null): boolean {
  return (profile?.role as string | undefined) === 'client'
}

/**
 * Since migration 016 a client cannot read even its own profile row, so the
 * app sees no profile and tries onboarding; registration is closed (023), and
 * the server answers `registration_closed`. Nobody else can get here: every
 * real account is provisioned with a profile.
 */
export function isRegistrationClosed(err: unknown): boolean {
  const e = err as { message?: unknown; code?: unknown; details?: unknown } | null
  return [e?.message, e?.code, e?.details].some((v) => typeof v === 'string' && v.includes('registration_closed'))
}

/**
 * A self sign-up has no profile (or a gc profile without a company): the app
 * creates the company itself (docs/contracts/onboarding.md). Invited people
 * always get a profile row from api/invite.ts, so they never land here.
 */
export function needsCompany(profile: Profile | null): boolean {
  return !profile || (profile.role === 'gc' && !profile.company_id)
}

/** create_company_and_profile(null, null, locale) — idempotent on the server. */
export async function createCompanyForSelf(locale: string): Promise<void> {
  const { supabase } = await import('./supabaseClient')
  const { error } = await supabase.rpc('create_company_and_profile', {
    p_company_name: null,
    p_full_name: null,
    p_locale: locale,
  })
  if (error) throw error
}

/** Optional onboarding step 3б: the name shown in the change history. */
export async function saveFullName(userId: string, fullName: string): Promise<void> {
  const { supabase } = await import('./supabaseClient')
  const { error } = await supabase.from('profiles').update({ full_name: fullName.trim() }).eq('id', userId)
  if (error) throw error
}
